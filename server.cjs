const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || (process.argv.includes('--lan') ? '0.0.0.0' : '127.0.0.1');
const DIST_DIR = path.join(__dirname, 'dist');
const RELAY_STORE_FILE = path.join(os.tmpdir(), 'pf-local-e2ee-relay.json');
const MAX_VAULTS = 500;
const MAX_ENVELOPES_PER_VAULT = 200;
const MAX_PUSH_BYTES = 2 * 1024 * 1024;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQ = 120;

const FORBIDDEN_VAULT_IDS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'tostring',
  'valueof',
  'hasownproperty',
  'isprototypeof',
  'propertyisenumerable',
  'tolocalestring',
]);

function isValidVaultId(vaultId) {
  return (
    typeof vaultId === 'string' &&
    /^[a-zA-Z0-9_-]{8,128}$/.test(vaultId) &&
    !FORBIDDEN_VAULT_IDS.has(vaultId.toLowerCase())
  );
}

function hashAuthToken(token) {
  return crypto.createHash('sha256').update(String(token).trim()).digest('hex');
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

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
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' https://accounts.google.com; style-src 'self' 'unsafe-inline' https://accounts.google.com; img-src 'self' data: blob: https://lh3.googleusercontent.com; font-src 'self' data:; connect-src 'self' http: https:; frame-src 'self' https://accounts.google.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  };
  const allowedOrigin = isAllowedCorsOrigin(req.headers.origin, req.headers.host);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Credentials'] = 'true';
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
  const emptyStore = () => ({ vaults: Object.create(null), auth: Object.create(null) });
  try {
    if (fs.existsSync(RELAY_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RELAY_STORE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const vaults = Object.create(null);
        const auth = Object.create(null);
        const sourceVaults =
          parsed.vaults && typeof parsed.vaults === 'object' ? parsed.vaults : parsed;
        for (const [k, v] of Object.entries(sourceVaults)) {
          if (isValidVaultId(k) && Array.isArray(v)) {
            vaults[k] = v;
          }
        }
        if (parsed.auth && typeof parsed.auth === 'object') {
          for (const [k, v] of Object.entries(parsed.auth)) {
            if (isValidVaultId(k) && typeof v === 'string') {
              auth[k] = v;
            }
          }
        }
        cachedRelayStore = { vaults, auth };
        return cachedRelayStore;
      }
    }
  } catch {
    // Ignore corrupt temp file
  }
  cachedRelayStore = emptyStore();
  return cachedRelayStore;
}

function saveRelayStore(store) {
  cachedRelayStore = store;
  const serialized = JSON.stringify({ vaults: store.vaults, auth: store.auth });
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

  // 2. Built-in Auth & Zero-Knowledge Blind Sync Relay (/api/auth/* & /api/sync/:vaultId/push|pull)
  const cleanPath = reqUrl.split('?')[0];
  const localAuthFile = path.join(os.tmpdir(), 'pf-local-auth.json');
  const getLocalAuthDriver = () => {
    const readMap = () => {
      try {
        if (fs.existsSync(localAuthFile)) return JSON.parse(fs.readFileSync(localAuthFile, 'utf8'));
      } catch {}
      return {};
    };
    const writeMap = (m) => {
      try {
        fs.writeFileSync(localAuthFile, JSON.stringify(m), 'utf8');
      } catch {}
    };
    return {
      async get(key) {
        const m = readMap();
        const entry = m[key];
        if (!entry) return null;
        if (entry.expMs !== null && Date.now() > entry.expMs) {
          delete m[key];
          writeMap(m);
          return null;
        }
        return entry.val;
      },
      async set(key, val, ttlSec) {
        const m = readMap();
        m[key] = { val, expMs: ttlSec && ttlSec > 0 ? Date.now() + ttlSec * 1000 : null };
        writeMap(m);
      },
      async del(key) {
        const m = readMap();
        delete m[key];
        writeMap(m);
      },
    };
  };
  const sha256HexGlobal = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
  const parseSessionTokenGlobal = () => {
    const auth = String(req.headers.authorization || '');
    if (auth.toLowerCase().startsWith('bearer ')) {
      const tok = auth.slice(7).trim();
      if (/^[a-f0-9]{32,128}$/i.test(tok)) return tok;
    }
    const cookie = String(req.headers.cookie || '');
    for (const part of cookie.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      if (part.slice(0, idx).trim() === 'pf_session') {
        const v = part.slice(idx + 1).trim();
        if (/^[a-f0-9]{32,128}$/i.test(v)) return v;
      }
    }
    return null;
  };
  const assertCjsVaultOwner = async (vaultId) => {
    const driver = getLocalAuthDriver();
    const ownerUserId = await driver.get(`pf:auth:vault:${vaultId}`);
    if (!ownerUserId) return null;
    const tok = parseSessionTokenGlobal();
    if (!tok) {
      return { status: 401, code: 'UNAUTHORIZED', error: 'Authentication session required for this account vault.' };
    }
    const rawSess = await driver.get(`pf:auth:session:${sha256HexGlobal(tok)}`);
    if (!rawSess) {
      return { status: 401, code: 'UNAUTHORIZED', error: 'Authentication session expired.' };
    }
    const sess = JSON.parse(rawSess);
    if (!sess || Date.now() > sess.expiresAtMs) {
      await driver.del(`pf:auth:session:${sha256HexGlobal(tok)}`);
      return { status: 401, code: 'UNAUTHORIZED', error: 'Authentication session expired.' };
    }
    const rawUser = await driver.get(`pf:auth:user:${sha256HexGlobal(String(sess.email || '').trim().toLowerCase())}`);
    const user = rawUser ? JSON.parse(rawUser) : null;
    if (!user || user.userId !== sess.userId || user.sessionEpoch !== sess.sessionEpoch) {
      return { status: 401, code: 'UNAUTHORIZED', error: 'Authentication session revoked.' };
    }
    if (user.userId !== ownerUserId) {
      return { status: 403, code: 'FORBIDDEN_VAULT_ACCESS', error: 'Access denied: this financial vault belongs to another account.' };
    }
    return null;
  };

  if (cleanPath !== '/api/auth/email-otp' && cleanPath.startsWith('/api/auth/')) {
    const corsHeaders = {
      ...secHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Device, X-Sync-Auth, Accept',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return true;
    }

    const actionName = cleanPath.replace(/^\/api\/auth\//, '').replace(/\/$/, '').toLowerCase();
    const bodyChunks = [];
    req.on('data', (c) => bodyChunks.push(c));
    req.on('end', async () => {
      try {
        const driver = getLocalAuthDriver();
        const bodyText = Buffer.concat(bodyChunks).toString('utf8');
        const body = bodyText ? JSON.parse(bodyText) : {};
        const parseCookie = () => {
          const cookie = String(req.headers.cookie || '');
          for (const part of cookie.split(';')) {
            const idx = part.indexOf('=');
            if (idx === -1) continue;
            if (part.slice(0, idx).trim() === 'pf_session') {
              const v = part.slice(idx + 1).trim();
              if (/^[a-f0-9]{32,128}$/i.test(v)) return v;
            }
          }
          return null;
        };
        const getToken = () => {
          const auth = String(req.headers.authorization || '');
          if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
          return parseCookie();
        };
        const hashPwd = (pwd, saltHex) =>
          new Promise((resolve, reject) =>
            crypto.pbkdf2(pwd, Buffer.from(saltHex, 'hex'), 210000, 32, 'sha256', (e, dk) =>
              e ? reject(e) : resolve(dk.toString('hex'))
            )
          );
        const sha256Hex = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
        const normEmail = (v) => String(v || '').trim().toLowerCase();
        const sanitize = (u) => ({
          userId: u.userId,
          email: u.email,
          username: u.username,
          displayName: u.displayName,
          emailVerified: u.emailVerified,
          vaultId: u.vaultId,
          vaultSalt: u.vaultSalt,
          passwordWrappedVaultKey: u.passwordWrappedVaultKey,
          recoveryWrappedVaultKey: u.recoveryWrappedVaultKey,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
        });
        const sendJson = (code, obj, extraHeaders = {}) => {
          res.writeHead(code, { ...corsHeaders, ...extraHeaders });
          res.end(JSON.stringify(obj));
        };

        if (actionName === 'register' && req.method === 'POST') {
          const email = normEmail(body.email);
          const pwd = String(body.password || '');
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return sendJson(400, { error: 'Please enter a valid email address.', code: 'INVALID_EMAIL' });
          if (pwd.length < 8 || !/[a-zA-Z]/.test(pwd) || !/[\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(pwd)) {
            return sendJson(400, { error: 'Password must be at least 8 characters and include letters and at least one number or special character.', code: 'WEAK_PASSWORD' });
          }
          const eHash = sha256Hex(email);
          if (await driver.get(`pf:auth:user:${eHash}`)) {
            return sendJson(409, { error: 'An account with this email already exists. Please log in instead.', code: 'EMAIL_ALREADY_REGISTERED' });
          }
          const userId = crypto.randomUUID();
          const vaultId = `usr_${crypto.randomBytes(16).toString('hex')}`;
          const passwordSalt = crypto.randomBytes(16).toString('hex');
          const vaultSalt = /^[a-f0-9]{16,64}$/i.test(String(body.vaultSalt || '')) ? String(body.vaultSalt).toLowerCase() : crypto.randomBytes(16).toString('hex');
          const passwordHash = await hashPwd(pwd, passwordSalt);
          const now = new Date().toISOString();
          const username = String(body.username || email.split('@')[0].replace(/[^a-z0-9_]/gi, '_')).trim().toLowerCase().slice(0, 32) || 'user';
          const user = {
            userId, email, username,
            displayName: String(body.displayName || email.split('@')[0]).trim().slice(0, 64) || username,
            passwordHash, passwordSalt, emailVerified: false, vaultId, vaultSalt,
            passwordWrappedVaultKey: typeof body.passwordWrappedVaultKey === 'string' ? body.passwordWrappedVaultKey : undefined,
            recoveryWrappedVaultKey: typeof body.recoveryWrappedVaultKey === 'string' ? body.recoveryWrappedVaultKey : undefined,
            sessionEpoch: 1, createdAt: now, updatedAt: now,
          };
          await driver.set(`pf:auth:user:${eHash}`, JSON.stringify(user));
          await driver.set(`pf:auth:vault:${vaultId}`, userId);
          const token = crypto.randomBytes(32).toString('hex');
          await driver.set(`pf:auth:session:${sha256Hex(token)}`, JSON.stringify({ userId, email, vaultId, sessionEpoch: 1, expiresAtMs: Date.now() + 14 * 86400 * 1000 }), 14 * 86400);
          return sendJson(201, { ok: true, user: sanitize(user), sessionToken: token }, { 'Set-Cookie': `pf_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 86400}` });
        }

        if (actionName === 'login' && req.method === 'POST') {
          const email = normEmail(body.email);
          const pwd = String(body.password || '');
          const rawU = await driver.get(`pf:auth:user:${sha256Hex(email)}`);
          if (!rawU) return sendJson(401, { error: 'Incorrect email or password.', code: 'INVALID_CREDENTIALS' });
          const user = JSON.parse(rawU);
          const cand = await hashPwd(pwd, user.passwordSalt);
          if (!timingSafeHexEqual(cand, user.passwordHash)) return sendJson(401, { error: 'Incorrect email or password.', code: 'INVALID_CREDENTIALS' });
          await driver.set(`pf:auth:vault:${user.vaultId}`, user.userId);
          const token = crypto.randomBytes(32).toString('hex');
          await driver.set(`pf:auth:session:${sha256Hex(token)}`, JSON.stringify({ userId: user.userId, email, vaultId: user.vaultId, sessionEpoch: user.sessionEpoch, expiresAtMs: Date.now() + 14 * 86400 * 1000 }), 14 * 86400);
          return sendJson(200, { ok: true, user: sanitize(user), sessionToken: token }, { 'Set-Cookie': `pf_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 86400}` });
        }

        if (actionName === 'logout' && req.method === 'POST') {
          const tok = getToken();
          if (tok) await driver.del(`pf:auth:session:${sha256Hex(tok)}`);
          return sendJson(200, { ok: true }, { 'Set-Cookie': 'pf_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
        }

        if (actionName === 'me' && req.method === 'GET') {
          const tok = getToken();
          if (!tok) return sendJson(200, { authenticated: false, user: null });
          const rawS = await driver.get(`pf:auth:session:${sha256Hex(tok)}`);
          if (!rawS) return sendJson(200, { authenticated: false, user: null });
          const sess = JSON.parse(rawS);
          const rawU = await driver.get(`pf:auth:user:${sha256Hex(sess.email)}`);
          if (!rawU) return sendJson(200, { authenticated: false, user: null });
          const user = JSON.parse(rawU);
          if (user.userId !== sess.userId || user.sessionEpoch !== sess.sessionEpoch) return sendJson(200, { authenticated: false, user: null });
          return sendJson(200, { authenticated: true, sessionToken: tok, user: sanitize(user) });
        }

        if (actionName === 'vault-keys' && (req.method === 'PATCH' || req.method === 'POST')) {
          const tok = getToken();
          const rawS = tok ? await driver.get(`pf:auth:session:${sha256Hex(tok)}`) : null;
          if (!rawS) return sendJson(401, { error: 'Active authenticated session required.', code: 'UNAUTHORIZED' });
          const sess = JSON.parse(rawS);
          const eHash = sha256Hex(sess.email);
          const user = JSON.parse(await driver.get(`pf:auth:user:${eHash}`));
          const updated = {
            ...user,
            displayName: typeof body.displayName === 'string' && body.displayName.trim() ? body.displayName.trim().slice(0, 64) : user.displayName,
            passwordWrappedVaultKey: typeof body.passwordWrappedVaultKey === 'string' ? body.passwordWrappedVaultKey : user.passwordWrappedVaultKey,
            recoveryWrappedVaultKey: typeof body.recoveryWrappedVaultKey === 'string' ? body.recoveryWrappedVaultKey : user.recoveryWrappedVaultKey,
            updatedAt: new Date().toISOString(),
          };
          await driver.set(`pf:auth:user:${eHash}`, JSON.stringify(updated));
          return sendJson(200, { ok: true, user: sanitize(updated) });
        }

        if (actionName === 'password-reset' && req.method === 'POST') {
          const sub = String(body.action || '').toLowerCase();
          const resendKey = (process.env.RESEND_API_KEY || '').trim();
          const email = normEmail(body.email);
          if (sub === 'request') {
            if (!resendKey) return sendJson(200, { ok: false, configured: false, sent: false, code: 'EMAIL_PROVIDER_NOT_CONFIGURED', message: 'Password reset email delivery requires RESEND_API_KEY in .env or Vercel Environment Variables.' });
            const eHash = sha256Hex(email);
            const rawU = await driver.get(`pf:auth:user:${eHash}`);
            const user = rawU ? JSON.parse(rawU) : null;
            if (user) {
              const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
              const nonce = crypto.randomBytes(12).toString('hex');
              await driver.set(`pf:auth:reset:${eHash}`, JSON.stringify({ email, nonce, codeHash: sha256Hex(`${email}:${otp}:${nonce}`), attempts: 0, expiresAtMs: Date.now() + 600000 }), 600);
              await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: (process.env.EMAIL_FROM || 'Personal Finance <onboarding@resend.dev>').trim(), to: [email], subject: 'Personal Finance — Password Reset Code', text: `Your reset code is: ${otp}` }),
                signal: AbortSignal.timeout(7000),
              });
            }
            return sendJson(200, { ok: true, configured: true, sent: true, recoveryWrappedVaultKey: user?.recoveryWrappedVaultKey, vaultSalt: user?.vaultSalt, message: 'If an account matches this email, a 6-digit password reset code has been sent.' });
          }
          if (sub === 'confirm') {
            const eHash = sha256Hex(email);
            const rawCh = await driver.get(`pf:auth:reset:${eHash}`);
            if (!rawCh) return sendJson(400, { error: 'Reset code expired or not found.', code: 'OTP_EXPIRED' });
            const ch = JSON.parse(rawCh);
            if (!timingSafeHexEqual(sha256Hex(`${email}:${String(body.code || '').trim()}:${ch.nonce}`), ch.codeHash)) {
              return sendJson(401, { error: 'Incorrect 6-digit reset code.', code: 'INVALID_OTP' });
            }
            const user = JSON.parse(await driver.get(`pf:auth:user:${eHash}`));
            const newSalt = crypto.randomBytes(16).toString('hex');
            const newHash = await hashPwd(String(body.newPassword || ''), newSalt);
            const updated = {
              ...user, passwordHash: newHash, passwordSalt: newSalt, emailVerified: true,
              sessionEpoch: user.sessionEpoch + 1,
              passwordWrappedVaultKey: typeof body.passwordWrappedVaultKey === 'string' ? body.passwordWrappedVaultKey : user.passwordWrappedVaultKey,
              updatedAt: new Date().toISOString(),
            };
            await driver.del(`pf:auth:reset:${eHash}`);
            await driver.set(`pf:auth:user:${eHash}`, JSON.stringify(updated));
            const token = crypto.randomBytes(32).toString('hex');
            await driver.set(`pf:auth:session:${sha256Hex(token)}`, JSON.stringify({ userId: updated.userId, email, vaultId: updated.vaultId, sessionEpoch: updated.sessionEpoch, expiresAtMs: Date.now() + 14 * 86400 * 1000 }), 14 * 86400);
            return sendJson(200, { ok: true, user: sanitize(updated), sessionToken: token }, { 'Set-Cookie': `pf_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 86400}` });
          }
          return sendJson(400, { error: 'Invalid password-reset action' });
        }
      } catch (err) {
        return res.writeHead(400, corsHeaders), res.end(JSON.stringify({ error: err.message }));
      }
      return true;
    });
    return true;
  }
  if (cleanPath === '/api/auth/email-otp') {
    const corsHeaders = {
      ...secHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return true;
    }
    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (req.method === 'GET') {
      res.writeHead(200, corsHeaders);
      res.end(JSON.stringify({ ok: true, configured: Boolean(resendApiKey), provider: resendApiKey ? 'resend' : 'none' }));
      return true;
    }
    const otpChunks = [];
    req.on('data', (chunk) => otpChunks.push(chunk));
    req.on('end', async () => {
      try {
        const parsedBody = otpChunks.length ? JSON.parse(Buffer.concat(otpChunks).toString('utf8')) : {};
        if (!resendApiKey) {
          res.writeHead(200, corsHeaders);
          res.end(
            JSON.stringify({
              ok: false,
              configured: false,
              sent: false,
              code: 'EMAIL_PROVIDER_NOT_CONFIGURED',
              message:
                'Email verification codes are not enabled on this local server (RESEND_API_KEY is not set). Your Gmail cloud vault link is saved locally.',
            })
          );
          return;
        }
        const action = String(parsedBody.action || '').trim().toLowerCase();
        const email = String(parsedBody.email || '').trim().toLowerCase();
        const secretSeed = (process.env.OTP_SIGNING_SECRET || `pf-otp-resend-derived-v1:${resendApiKey}`).trim();
        const signingKey = crypto.createHash('sha256').update(secretSeed).digest('hex');
        if (action === 'send') {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            res.writeHead(400, corsHeaders);
            res.end(JSON.stringify({ ok: false, error: 'Valid email address is required.' }));
            return;
          }
          const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
          const nonce = crypto.randomBytes(12).toString('hex');
          const exp = Date.now() + 10 * 60 * 1000;
          const codeHash = crypto.createHash('sha256').update(`${email}:${otp}:${nonce}`).digest('hex');
          const payloadB64 = Buffer.from(JSON.stringify({ email, exp, nonce, codeHash })).toString('base64url');
          const sig = crypto.createHmac('sha256', signingKey).update(payloadB64).digest('hex');
          const fromAddress = (process.env.EMAIL_FROM || 'Personal Finance <onboarding@resend.dev>').trim();
          const emailRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from: fromAddress,
              to: [email],
              subject: 'Personal Finance — Your Gmail Verification Code',
              text: `Your Personal Finance verification code is: ${otp}\n\nThis code expires in 10 minutes.`,
            }),
            signal: AbortSignal.timeout(7000),
          });
          if (!emailRes.ok) {
            const errTxt = await emailRes.text().catch(() => emailRes.statusText);
            res.writeHead(502, corsHeaders);
            res.end(JSON.stringify({ ok: false, configured: true, sent: false, code: 'EMAIL_SEND_FAILED', message: errTxt }));
            return;
          }
          res.writeHead(200, corsHeaders);
          res.end(JSON.stringify({ ok: true, configured: true, sent: true, challengeToken: `${payloadB64}.${sig}`, expiresInSeconds: 600 }));
          return;
        }
        if (action === 'verify') {
          const [payloadB64, sigHex] = String(parsedBody.challengeToken || '').split('.');
          const code = String(parsedBody.code || '').trim();
          if (!payloadB64 || !sigHex || !/^\d{6}$/.test(code)) {
            res.writeHead(400, corsHeaders);
            res.end(JSON.stringify({ ok: false, verified: false, error: 'Invalid verification code format.' }));
            return;
          }
          const expectedSig = crypto.createHmac('sha256', signingKey).update(payloadB64).digest('hex');
          if (!timingSafeHexEqual(sigHex, expectedSig)) {
            res.writeHead(401, corsHeaders);
            res.end(JSON.stringify({ ok: false, verified: false, error: 'Invalid verification token.' }));
            return;
          }
          const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
          if (payload.email !== email || Date.now() > payload.exp) {
            res.writeHead(400, corsHeaders);
            res.end(JSON.stringify({ ok: false, verified: false, error: 'Verification code expired or email mismatch.' }));
            return;
          }
          const candHash = crypto.createHash('sha256').update(`${email}:${code}:${payload.nonce}`).digest('hex');
          if (!timingSafeHexEqual(candHash, payload.codeHash)) {
            res.writeHead(401, corsHeaders);
            res.end(JSON.stringify({ ok: false, verified: false, error: 'Incorrect 6-digit code.' }));
            return;
          }
          res.writeHead(200, corsHeaders);
          res.end(JSON.stringify({ ok: true, verified: true, email }));
          return;
        }
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ error: 'Unknown OTP action' }));
      } catch (err) {
        res.writeHead(400, corsHeaders);
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return true;
  }

  const match = cleanPath.match(/^\/api\/sync\/([^/]+)\/(push|pull)$/);
  if (!match) {
    return false;
  }

  const corsHeaders = {
    ...secHeaders,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Device, X-Sync-Auth, Accept',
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

  const [, rawVaultId, action] = match;
  let vaultId = '';
  try {
    vaultId = decodeURIComponent(rawVaultId);
  } catch {
    vaultId = '';
  }

  if (!isValidVaultId(vaultId)) {
    res.writeHead(400, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid vault identifier', code: 'INVALID_VAULT_ID' }));
    return true;
  }

  const rawSyncAuth = typeof req.headers['x-sync-auth'] === 'string' ? req.headers['x-sync-auth'].trim() : '';
  if (!/^[a-f0-9]{32,128}$/i.test(rawSyncAuth)) {
    res.writeHead(401, { ...corsHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing or invalid X-Sync-Auth token.', code: 'UNAUTHORIZED' }));
    return true;
  }
  const syncAuthHash = hashAuthToken(rawSyncAuth);

  if (action === 'push' && req.method === 'POST') {
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_PUSH_BYTES) {
        aborted = true;
        res.writeHead(413, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', async () => {
      if (aborted) return;
      try {
        const ownerErr = await assertCjsVaultOwner(vaultId);
        if (ownerErr) {
          res.writeHead(ownerErr.status, { ...corsHeaders, 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: ownerErr.error, code: ownerErr.code }));
          return;
        }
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
        const existingAuth = Object.prototype.hasOwnProperty.call(store.auth, vaultId)
          ? store.auth[vaultId]
          : null;
        if (existingAuth && !timingSafeHexEqual(existingAuth, syncAuthHash)) {
          res.writeHead(401, { ...corsHeaders, 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid vault authorization token.', code: 'UNAUTHORIZED' }));
          return;
        }
        if (!existingAuth) {
          store.auth[vaultId] = syncAuthHash;
        }

        const vaultKeys = Object.keys(store.vaults);
        if (!Object.prototype.hasOwnProperty.call(store.vaults, vaultId) || !Array.isArray(store.vaults[vaultId])) {
          if (vaultKeys.length >= MAX_VAULTS) {
            const oldestKey = vaultKeys[0];
            delete store.vaults[oldestKey];
            delete store.auth[oldestKey];
          }
          store.vaults[vaultId] = [];
        }
        const list = store.vaults[vaultId];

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
    (async () => {
      const ownerErr = await assertCjsVaultOwner(vaultId);
      if (ownerErr) {
        res.writeHead(ownerErr.status, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: ownerErr.error, code: ownerErr.code }));
        return;
      }
      const parsed = new URL(reqUrl, 'http://localhost');
      const since = parsed.searchParams.get('since') || '';
      const store = loadRelayStore();
      const existingAuth = Object.prototype.hasOwnProperty.call(store.auth, vaultId)
        ? store.auth[vaultId]
        : null;
      const list =
        Object.prototype.hasOwnProperty.call(store.vaults, vaultId) && Array.isArray(store.vaults[vaultId])
          ? store.vaults[vaultId]
          : [];
      if ((existingAuth && !timingSafeHexEqual(existingAuth, syncAuthHash)) || (!existingAuth && list.length > 0)) {
        res.writeHead(401, { ...corsHeaders, 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid vault authorization token.', code: 'UNAUTHORIZED' }));
        return;
      }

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
    })().catch((err) => {
      res.writeHead(500, { ...corsHeaders, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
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

server.listen(PORT, HOST, () => {
  console.log(`[Personal Finance] Production server running on http://${HOST}:${PORT}`);
});

process.on('uncaughtException', (err) => {
  console.error('[Personal Finance Server Error]', err);
});
