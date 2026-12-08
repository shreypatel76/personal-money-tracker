const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.join(__dirname, 'dist');
const RELAY_STORE_FILE = path.join(os.tmpdir(), 'pf-local-e2ee-relay.json');
const MAX_VAULTS = 500;
const MAX_ENVELOPES_PER_VAULT = 200;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQ = 120;

const ALLOWED_EXTRA_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

const rateBuckets = new Map();
let cachedRelayStore = null;
let writeQueuePromise = Promise.resolve();

function isAllowedCorsOrigin(origin, hostHeader) {
  if (!origin) return null;
  if (ALLOWED_EXTRA_ORIGINS.has(origin)) return origin;

  try {
    const parsed = new URL(origin);
    const hostname = parsed.hostname.toLowerCase();
    if (hostHeader && parsed.host === hostHeader) return origin;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return origin;
    if (hostname.endsWith('.local')) return origin;
    if (/^192\.168\.\d+\.\d+$/.test(hostname)) return origin;
    if (/^10\.\d+\.\d+\.\d+$/.test(hostname)) return origin;
    if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(hostname)) return origin;
  } catch {
    return null;
  }
  return null;
}

function getSecurityHeaders(req) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'no-referrer',
  };
  const allowedOrigin = isAllowedCorsOrigin(req.headers.origin, req.headers.host);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function isRateLimited(ip) {
  const key = ip || 'unknown';
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.windowStart >= RATE_LIMIT_WINDOW_MS) {
    bucket = { windowStart: now, count: 1 };
    rateBuckets.set(key, bucket);
    if (rateBuckets.size > 2000) {
      for (const [k, b] of rateBuckets) {
        if (now - b.windowStart >= RATE_LIMIT_WINDOW_MS) rateBuckets.delete(k);
      }
    }
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX_REQ;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function getRankedLanIPs() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;

      let score = 0;
      const lowerName = name.toLowerCase();
      if (/(wi-?fi|wlan|wireless|airport|en0)/i.test(lowerName)) score += 100;
      else if (/(ethernet|en\d+|eth\d+)/i.test(lowerName)) score += 80;

      if (
        /(vethernet|wsl|vmware|virtualbox|vbox|hyper-v|docker|br-|tun|tap|tailscale|zerotier|hamachi|wireguard|nordlynx)/i.test(
          lowerName
        )
      ) {
        score -= 150;
      }

      if (addr.address.startsWith('192.168.')) score += 40;
      else if (addr.address.startsWith('10.')) score += 20;
      else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(addr.address)) score += 5;

      candidates.push({ ip: addr.address, name, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const seen = new Set();
  return candidates.filter((c) => {
    if (seen.has(c.ip)) return false;
    seen.add(c.ip);
    return true;
  });
}

function loadRelayStore() {
  if (cachedRelayStore) return cachedRelayStore;
  try {
    if (fs.existsSync(RELAY_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RELAY_STORE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        cachedRelayStore = parsed;
        return cachedRelayStore;
      }
    }
  } catch {
    // Ignore corrupt temp file
  }
  cachedRelayStore = {};
  return cachedRelayStore;
}

function saveRelayStore(store) {
  cachedRelayStore = store;
  const serialized = JSON.stringify(store);
  writeQueuePromise = writeQueuePromise
    .then(() => fs.promises.writeFile(RELAY_STORE_FILE, serialized, 'utf8'))
    .catch(() => {
      // Best-effort non-blocking persistence
    });
}

function formatServerCursor(seq) {
  return `s:${String(seq).padStart(12, '0')}`;
}

function parseServerCursorSeq(cursor) {
  if (typeof cursor === 'string' && /^s:\d+$/.test(cursor)) {
    return parseInt(cursor.slice(2), 10);
  }
  return null;
}

function getNextVaultSeq(list) {
  let maxSeq = 0;
  for (const item of list) {
    if (typeof item.serverSeq === 'number' && item.serverSeq > maxSeq) {
      maxSeq = item.serverSeq;
    }
  }
  return maxSeq + 1;
}

function handlePairingAndRelay(req, res) {
  const reqUrl = req.url || '';
  const secHeaders = getSecurityHeaders(req);

  // 1. Network / LAN IP discovery for QR code generation
  if (reqUrl.startsWith('/__pf_network_info')) {
    const ranked = getRankedLanIPs();
    const port = (req.socket && req.socket.localPort) || PORT;
    res.writeHead(200, {
      ...secHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(
      JSON.stringify({
        ips: ranked.map((r) => r.ip),
        details: ranked,
        port,
        protocol: 'http',
      })
    );
    return true;
  }

  // 2. Built-in Zero-Knowledge Blind Sync Relay (/api/sync/:vaultId/push|pull)
  const cleanPath = reqUrl.split('?')[0];
  const match = cleanPath.match(/^\/api\/sync\/([a-zA-Z0-9_-]{8,128})\/(push|pull)$/);
  if (!match) {
    return false;
  }

  const corsHeaders = {
    ...secHeaders,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Client-Device, Accept',
  };

  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders);
    res.end();
    return true;
  }

  if (isRateLimited(req.socket?.remoteAddress)) {
    res.writeHead(429, { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': '60' });
    res.end(JSON.stringify({ error: 'Rate limit exceeded. Try again shortly.' }));
    return true;
  }

  const [, vaultId, action] = match;

  if (action === 'push' && req.method === 'POST') {
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > 10 * 1024 * 1024) {
        aborted = true;
        res.writeHead(413, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      try {
        const body = Buffer.concat(chunks).toString('utf8');
        const envelope = JSON.parse(body);
        if (
          !envelope ||
          typeof envelope.ciphertext !== 'string' ||
          typeof envelope.iv !== 'string' ||
          typeof envelope.cursor !== 'string' ||
          envelope.ciphertext.length === 0 ||
          envelope.iv.length > 128 ||
          envelope.cursor.length > 128
        ) {
          res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid encrypted envelope format' }));
          return;
        }

        const store = loadRelayStore();
        const vaultKeys = Object.keys(store);
        if (!Array.isArray(store[vaultId])) {
          if (vaultKeys.length >= MAX_VAULTS) {
            delete store[vaultKeys[0]];
          }
          store[vaultId] = [];
        }
        const list = store[vaultId];

        const existing = list.find(
          (e) => e.cursor === envelope.cursor && e.deviceId === envelope.deviceId
        );
        if (!existing) {
          const seq = getNextVaultSeq(list);
          list.push({ ...envelope, serverSeq: seq });
          if (list.length > MAX_ENVELOPES_PER_VAULT) list.shift();
          saveRelayStore(store);
        }

        res.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, cursor: envelope.cursor }));
      } catch (err) {
        res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return true;
  }

  if (action === 'pull' && req.method === 'GET') {
    const parsed = new URL(reqUrl, 'http://localhost');
    const since = parsed.searchParams.get('since') || '';
    const store = loadRelayStore();
    const list = Array.isArray(store[vaultId]) ? store[vaultId] : [];

    // Backfill missing serverSeq on any legacy stored envelopes
    let modified = false;
    let nextSeq = getNextVaultSeq(list);
    for (const item of list) {
      if (typeof item.serverSeq !== 'number') {
        item.serverSeq = nextSeq++;
        modified = true;
      }
    }
    if (modified) saveRelayStore(store);

    const sinceSeq = parseServerCursorSeq(since);
    let envelopes;
    if (!since) {
      envelopes = [...list];
    } else if (sinceSeq !== null) {
      envelopes = list.filter((e) => e.serverSeq > sinceSeq);
    } else {
      envelopes = list.filter((e) => e.cursor > since);
    }

    const latestSeq = envelopes.length > 0 ? envelopes[envelopes.length - 1].serverSeq : null;
    const latestCursor = latestSeq !== null ? formatServerCursor(latestSeq) : since;

    res.writeHead(200, {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify({ success: true, envelopes, latestCursor }));
    return true;
  }

  res.writeHead(405, { ...corsHeaders, 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Method not allowed' }));
  return true;
}

const server = http.createServer((req, res) => {
  if (handlePairingAndRelay(req, res)) {
    return;
  }

  let decodedPath = '/';
  try {
    decodedPath = decodeURI((req.url || '/').split('?')[0]);
  } catch {
    decodedPath = '/';
  }

  let safePath = path.normalize(decodedPath).replace(/^(\.\.[\/\\])+/, '');
  if (safePath === '/' || safePath === '\\') {
    safePath = '/index.html';
  }

  let filePath = path.join(DIST_DIR, safePath);

  fs.stat(filePath, (err, stats) => {
    if (err || stats.isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const baseName = path.basename(filePath);
    const isImmutableAsset = filePath.includes(`${path.sep}assets${path.sep}`);
    const cacheControl =
      ext === '.html' || baseName === 'sw.js' || baseName === 'manifest.json' || !isImmutableAsset
        ? 'no-cache'
        : 'public, max-age=31536000';

    fs.readFile(filePath, (readErr, content) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Error loading application');
        return;
      }

      res.writeHead(200, {
        ...getSecurityHeaders(req),
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
      });
      res.end(content);
    });
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Personal Finance] Production server running on http://localhost:${PORT}`);
});

process.on('uncaughtException', (err) => {
  console.error('[Personal Finance Server Error]', err);
});
