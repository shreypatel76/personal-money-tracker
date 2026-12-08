import { defineConfig, type Plugin, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

interface LanInterfaceInfo {
  ip: string;
  name: string;
  score: number;
}

function getRankedLanIPs(): LanInterfaceInfo[] {
  const interfaces = os.networkInterfaces();
  const candidates: LanInterfaceInfo[] = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;

      let score = 0;
      const lowerName = name.toLowerCase();
      if (/(wi-?fi|wlan|wireless|airport|en0)/i.test(lowerName)) score += 100;
      else if (/(ethernet|en\d+|eth\d+)/i.test(lowerName)) score += 80;

      if (/(vethernet|wsl|vmware|virtualbox|vbox|hyper-v|docker|br-|tun|tap|tailscale|zerotier|hamachi|wireguard|nordlynx)/i.test(lowerName)) {
        score -= 150;
      }

      if (addr.address.startsWith('192.168.')) score += 40;
      else if (addr.address.startsWith('10.')) score += 20;
      else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(addr.address)) score += 5;

      candidates.push({ ip: addr.address, name, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  return candidates.filter((c) => {
    if (seen.has(c.ip)) return false;
    seen.add(c.ip);
    return true;
  });
}

// Persistent local blind relay store (stores ONLY ciphertext envelopes, zero plaintext)
const RELAY_STORE_FILE = path.join(os.tmpdir(), 'pf-local-e2ee-relay.json');

interface RelayEnvelope {
  vaultId: string;
  cursor: string;
  deviceId: string;
  serverSeq?: number;
  [key: string]: unknown;
}

function formatServerCursor(seq: number): string {
  return `s:${String(seq).padStart(12, '0')}`;
}

function parseServerCursorSeq(cursor: string): number | null {
  if (/^s:\d+$/.test(cursor)) {
    return parseInt(cursor.slice(2), 10);
  }
  return null;
}

function getNextVaultSeq(list: RelayEnvelope[]): number {
  let maxSeq = 0;
  for (const item of list) {
    if (typeof item.serverSeq === 'number' && item.serverSeq > maxSeq) {
      maxSeq = item.serverSeq;
    }
  }
  return maxSeq + 1;
}

function loadRelayStore(): Record<string, RelayEnvelope[]> {
  try {
    if (fs.existsSync(RELAY_STORE_FILE)) {
      return JSON.parse(fs.readFileSync(RELAY_STORE_FILE, 'utf8'));
    }
  } catch {
    // Ignore corrupt temp file
  }
  return {};
}

function saveRelayStore(store: Record<string, RelayEnvelope[]>): void {
  try {
    fs.writeFileSync(RELAY_STORE_FILE, JSON.stringify(store), 'utf8');
  } catch {
    // Best-effort persistence
  }
}

function attachPairingAndRelayMiddleware(middlewares: Connect.Server, isHttps: boolean): void {
  middlewares.use((req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
    const reqUrl = req.url || '';

    // 1. Network / LAN IP discovery for QR code generation
    if (reqUrl.startsWith('/__pf_network_info')) {
      const ranked = getRankedLanIPs();
      const port = req.socket?.localPort || 3000;
      const protocol = isHttps ? 'https' : 'http';
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          ips: ranked.map((r) => r.ip),
          details: ranked,
          port,
          protocol,
        })
      );
      return;
    }

    // 2. Built-in Zero-Knowledge Blind Sync Relay for local Wi-Fi sync (/api/sync/:vaultId/push|pull)
    const cleanPath = reqUrl.split('?')[0];
    const match = cleanPath.match(/^\/api\/sync\/([a-zA-Z0-9_-]{8,128})\/(push|pull)$/);
    if (!match) {
      next();
      return;
    }

    const reqOrigin = req.headers.origin;
    if (reqOrigin) {
      try {
        const parsedOrigin = new URL(reqOrigin);
        const h = parsedOrigin.hostname.toLowerCase();
        const isLanOrLocal =
          parsedOrigin.host === req.headers.host ||
          h === 'localhost' ||
          h === '127.0.0.1' ||
          h === '::1' ||
          /^192\.168\.\d+\.\d+$/.test(h) ||
          /^10\.\d+\.\d+\.\d+$/.test(h) ||
          /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(h);
        if (isLanOrLocal) {
          res.setHeader('Access-Control-Allow-Origin', reqOrigin);
          res.setHeader('Vary', 'Origin');
        }
      } catch {}
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Client-Device, Accept');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const [, vaultId, action] = match;

    if (action === 'push' && req.method === 'POST') {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      let aborted = false;
      req.on('data', (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > 10 * 1024 * 1024) {
          aborted = true;
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json');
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
          const envelope = JSON.parse(body) as RelayEnvelope;
          if (
            !envelope ||
            typeof envelope.ciphertext !== 'string' ||
            typeof envelope.iv !== 'string' ||
            typeof envelope.cursor !== 'string' ||
            envelope.ciphertext.length === 0 ||
            envelope.iv.length > 128 ||
            envelope.cursor.length > 128
          ) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid encrypted envelope format' }));
            return;
          }

          const store = loadRelayStore();
          if (!store[vaultId]) store[vaultId] = [];
          const list = store[vaultId];
          const exists = list.some(
            (e) => e.cursor === envelope.cursor && e.deviceId === envelope.deviceId
          );
          if (!exists) {
            const seq = getNextVaultSeq(list);
            list.push({ ...envelope, serverSeq: seq });
            if (list.length > 200) list.shift();
            saveRelayStore(store);
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, cursor: envelope.cursor }));
        } catch (err) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: (err as Error).message }));
        }
      });
      return;
    }

    if (action === 'pull' && req.method === 'GET') {
      const parsed = new URL(reqUrl, 'http://localhost');
      const since = parsed.searchParams.get('since') || '';
      const store = loadRelayStore();
      const list = store[vaultId] || [];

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
      const envelopes = !since
        ? [...list]
        : sinceSeq !== null
        ? list.filter((e) => (e.serverSeq ?? 0) > sinceSeq)
        : list.filter((e) => e.cursor > since);

      const latestSeq = envelopes.length > 0 ? envelopes[envelopes.length - 1].serverSeq ?? null : null;
      const latestCursor = latestSeq !== null ? formatServerCursor(latestSeq) : since;

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ success: true, envelopes, latestCursor }));
      return;
    }

    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
  });
}

function personalFinanceLocalNetworkPlugin(): Plugin {
  return {
    name: 'pf-local-network-and-relay',
    configureServer(server) {
      const isHttps = Boolean(server.config.server.https);
      attachPairingAndRelayMiddleware(server.middlewares, isHttps);
    },
    configurePreviewServer(server) {
      const isHttps = Boolean(server.config.preview.https);
      attachPairingAndRelayMiddleware(server.middlewares, isHttps);
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), personalFinanceLocalNetworkPlugin()],
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('recharts') || id.includes('d3-') || id.includes('victory-vendor')) {
            return 'vendor-charts';
          }
          if (id.includes('dexie')) {
            return 'vendor-dexie';
          }
          if (id.includes('lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('date-fns')) {
            return 'vendor-date';
          }
          if (id.includes('react-dom') || id.includes(`${path.sep}react${path.sep}`) || id.includes('/react/')) {
            return 'vendor-react';
          }
        },
      },
    },
  },
  server: {
    port: 3000,
    host: true,
  },
  preview: {
    port: 3000,
    host: true,
  },
});
