import { defineConfig, type Plugin, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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

interface RelayStoreData {
  vaults: Record<string, RelayEnvelope[]>;
  auth: Record<string, string>;
}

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

function isValidVaultId(vaultId: string): boolean {
  return (
    typeof vaultId === 'string' &&
    /^[a-zA-Z0-9_-]{8,128}$/.test(vaultId) &&
    !FORBIDDEN_VAULT_IDS.has(vaultId.toLowerCase())
  );
}

function hashAuthToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function loadRelayStore(): RelayStoreData {
  const vaults: Record<string, RelayEnvelope[]> = Object.create(null);
  const auth: Record<string, string> = Object.create(null);
  try {
    if (fs.existsSync(RELAY_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RELAY_STORE_FILE, 'utf8')) as Record<string, any>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const srcVaults = parsed.vaults && typeof parsed.vaults === 'object' ? parsed.vaults : parsed;
        for (const [k, v] of Object.entries(srcVaults)) {
          if (isValidVaultId(k) && Array.isArray(v)) {
            vaults[k] = v as RelayEnvelope[];
          }
        }
        if (parsed.auth && typeof parsed.auth === 'object') {
          for (const [k, v] of Object.entries(parsed.auth)) {
            if (isValidVaultId(k) && typeof v === 'string') {
              auth[k] = v;
            }
          }
        }
      }
    }
  } catch {
    // Ignore corrupt temp file
  }
  return { vaults, auth };
}

function saveRelayStore(store: RelayStoreData): void {
  try {
    fs.writeFileSync(
      RELAY_STORE_FILE,
      JSON.stringify({ vaults: store.vaults, auth: store.auth }),
      'utf8'
    );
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

    // 2. Built-in Auth & Zero-Knowledge Blind Sync Relay for local & LAN development (/api/auth/* & /api/sync/*)
    const cleanPath = reqUrl.split('?')[0];
    const isAuthRoute = cleanPath.startsWith('/api/auth/');
    const match = cleanPath.match(/^\/api\/sync\/([^/]+)\/(push|pull)$/);
    if (!isAuthRoute && !match) {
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
          res.setHeader('Access-Control-Allow-Credentials', 'true');
          res.setHeader('Vary', 'Origin');
        }
      } catch {}
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Client-Device, X-Sync-Auth, Accept');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const localAuthFile = path.join(os.tmpdir(), 'pf-local-auth.json');
    const getLocalAuthDriver = () => {
      const readMap = (): Record<string, { val: string; expMs: number | null }> => {
        try {
          if (fs.existsSync(localAuthFile)) {
            return JSON.parse(fs.readFileSync(localAuthFile, 'utf8'));
          }
        } catch {}
        return {};
      };
      const writeMap = (m: Record<string, { val: string; expMs: number | null }>) => {
        try {
          fs.writeFileSync(localAuthFile, JSON.stringify(m), 'utf8');
        } catch {}
      };
      return {
        async get(key: string) {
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
        async set(key: string, val: string, ttlSec?: number) {
          const m = readMap();
          m[key] = { val, expMs: ttlSec && ttlSec > 0 ? Date.now() + ttlSec * 1000 : null };
          writeMap(m);
        },
        async del(key: string) {
          const m = readMap();
          delete m[key];
          writeMap(m);
        },
      };
    };

    const toWebRequest = (rawBody?: Buffer) => {
      const fullUrl = `${isHttps ? 'https' : 'http'}://${req.headers.host || 'localhost:3000'}${reqUrl}`;
      const webHeaders = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') webHeaders.set(k, v);
      }
      return new Request(fullUrl, {
        method: req.method || 'GET',
        headers: webHeaders,
        body: req.method === 'POST' || req.method === 'PATCH' ? rawBody : undefined,
      });
    };

    if (isAuthRoute) {
      const bodyChunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => bodyChunks.push(chunk));
      req.on('end', async () => {
        try {
          const authModPath = './api/auth/' + '[action]';
          const { handleAuthRequest } = (await import(/* @vite-ignore */ authModPath)) as {
            handleAuthRequest: (r: Request, opts?: { driver?: ReturnType<typeof getLocalAuthDriver> }) => Promise<Response>;
          };
          const webRes = await handleAuthRequest(toWebRequest(Buffer.concat(bodyChunks)), {
            driver: getLocalAuthDriver(),
          });
          res.statusCode = webRes.status;
          webRes.headers.forEach((val, key) => res.setHeader(key, val));
          res.end(Buffer.from(await webRes.arrayBuffer()));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: (err as Error).message }));
        }
      });
      return;
    }

    if (!match) {
      next();
      return;
    }

    const [, rawVaultId, action] = match;
    let vaultId = '';
    try {
      vaultId = decodeURIComponent(rawVaultId);
    } catch {
      vaultId = '';
    }

    if (!isValidVaultId(vaultId)) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Invalid vault identifier', code: 'INVALID_VAULT_ID' }));
      return;
    }

    const rawSyncAuth = typeof req.headers['x-sync-auth'] === 'string' ? req.headers['x-sync-auth'].trim() : '';
    if (!/^[a-f0-9]{32,128}$/i.test(rawSyncAuth)) {
      res.statusCode = 401;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Missing or invalid X-Sync-Auth token.', code: 'UNAUTHORIZED' }));
      return;
    }
    const syncAuthHash = hashAuthToken(rawSyncAuth);

    const verifyVaultOwner = async () => {
      const authStorePath = './api/_lib/' + 'authStore';
      const { assertVaultOwnershipAccess } = (await import(/* @vite-ignore */ authStorePath)) as {
        assertVaultOwnershipAccess: (
          driver: ReturnType<typeof getLocalAuthDriver>,
          request: Request,
          vaultId: string
        ) => Promise<void>;
      };
      await assertVaultOwnershipAccess(getLocalAuthDriver(), toWebRequest(), vaultId);
    };

    const writeAuthError = (err: unknown) => {
      const e = err as { status?: number; code?: string; message?: string };
      const status = typeof e?.status === 'number' ? e.status : 401;
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: e?.message || 'Vault ownership authorization failed.',
          code: e?.code || 'UNAUTHORIZED',
        })
      );
    };

    if (action === 'push' && req.method === 'POST') {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      let aborted = false;
      req.on('data', (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > 2 * 1024 * 1024) {
          aborted = true;
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Payload too large' }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', async () => {
        if (aborted) return;
        try {
          try {
            await verifyVaultOwner();
          } catch (authErr) {
            writeAuthError(authErr);
            return;
          }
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
          const boundAuth = Object.prototype.hasOwnProperty.call(store.auth, vaultId) ? store.auth[vaultId] : null;
          if (boundAuth && !timingSafeHexEqual(boundAuth, syncAuthHash)) {
            res.statusCode = 401;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid vault authorization token.', code: 'UNAUTHORIZED' }));
            return;
          }
          if (!boundAuth) store.auth[vaultId] = syncAuthHash;

          if (!Object.prototype.hasOwnProperty.call(store.vaults, vaultId) || !Array.isArray(store.vaults[vaultId])) {
            store.vaults[vaultId] = [];
          }
          const list = store.vaults[vaultId];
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
      (async () => {
        try {
          await verifyVaultOwner();
        } catch (authErr) {
          writeAuthError(authErr);
          return;
        }
        const parsed = new URL(reqUrl, 'http://localhost');
        const since = parsed.searchParams.get('since') || '';
        const store = loadRelayStore();
        const boundAuth = Object.prototype.hasOwnProperty.call(store.auth, vaultId) ? store.auth[vaultId] : null;
        const list =
          Object.prototype.hasOwnProperty.call(store.vaults, vaultId) && Array.isArray(store.vaults[vaultId])
            ? store.vaults[vaultId]
            : [];
        if ((boundAuth && !timingSafeHexEqual(boundAuth, syncAuthHash)) || (!boundAuth && list.length > 0)) {
          res.statusCode = 401;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Invalid vault authorization token.', code: 'UNAUTHORIZED' }));
          return;
        }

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
      })().catch((err) => {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: (err as Error).message }));
      });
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
