/**
 * Personal Finance - Zero-Knowledge Cloudflare Worker Sync Relay
 *
 * This worker acts as a blind mailbox for encrypted AES-256-GCM payloads.
 * The server stores only opaque blobs keyed by a random vaultId and enforces
 * zero-knowledge X-Sync-Auth token hashes + allowlisted CORS origins.
 */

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

function buildWorkerCorsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const host = request.headers.get('Host');
  const allowedExtra = new Set(
    String(env?.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Client-Device, X-Sync-Auth, Accept',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  if (origin) {
    let allow = allowedExtra.has(origin);
    if (!allow) {
      try {
        const parsed = new URL(origin);
        const h = parsed.hostname.toLowerCase();
        if (
          (host && parsed.host === host) ||
          h === 'localhost' ||
          h === '127.0.0.1' ||
          h === '::1' ||
          h.endsWith('.vercel.app') ||
          h.endsWith('.pages.dev') ||
          /^192\.168\.\d+\.\d+$/.test(h) ||
          /^10\.\d+\.\d+\.\d+$/.test(h) ||
          /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(h)
        ) {
          allow = true;
        }
      } catch {
        allow = false;
      }
    }
    if (allow) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Vary'] = 'Origin';
    }
  }
  return headers;
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text.trim());
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a, b) {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const corsHeaders = buildWorkerCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // Match route: /api/sync/:vaultId/push or /api/sync/:vaultId/pull
    const match = url.pathname.match(/^\/api\/sync\/([^/]+)\/(push|pull)$/);
    if (!match) {
      return new Response(JSON.stringify({ error: 'Endpoint not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const vaultId = decodeURIComponent(match[1] || '');
    const action = match[2];

    if (!isValidVaultId(vaultId)) {
      return new Response(JSON.stringify({ error: 'Invalid vault identifier', code: 'INVALID_VAULT_ID' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const syncAuth = request.headers.get('X-Sync-Auth') || '';
    if (!/^[a-f0-9]{32,128}$/i.test(syncAuth.trim())) {
      return new Response(JSON.stringify({ error: 'Missing or invalid X-Sync-Auth token.', code: 'UNAUTHORIZED' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const candidateAuthHash = await sha256Hex(syncAuth);
    const authKey = `vault:${vaultId}:auth`;

    try {
      if (action === 'push' && request.method === 'POST') {
        // Enforce rate limiting per vault
        const rateLimitKey = `ratelimit:${vaultId}`;
        const currentCount = Number((await env.SYNC_KV.get(rateLimitKey)) || 0);
        if (currentCount > 60) {
          return new Response(
            JSON.stringify({ error: 'Rate limit exceeded: 60 pushes per minute per vault' }),
            { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        await env.SYNC_KV.put(rateLimitKey, (currentCount + 1).toString(), { expirationTtl: 60 });

        const rawBody = await request.text();
        if (new TextEncoder().encode(rawBody).byteLength > 512 * 1024) {
          return new Response(JSON.stringify({ error: 'Payload too large (max 512 KB)' }), {
            status: 413,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const boundAuthHash = await env.SYNC_KV.get(authKey);
        if (boundAuthHash && !constantTimeEqual(boundAuthHash, candidateAuthHash)) {
          return new Response(JSON.stringify({ error: 'Unauthorized vault write', code: 'UNAUTHORIZED' }), {
            status: 401,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        if (!boundAuthHash) {
          await env.SYNC_KV.put(authKey, candidateAuthHash, { expirationTtl: 14 * 24 * 60 * 60 });
        }

        const envelope = JSON.parse(rawBody);
        if (!envelope || !envelope.ciphertext || !envelope.iv || !envelope.cursor) {
          return new Response(JSON.stringify({ error: 'Invalid encrypted envelope format' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const envelopeKey = `vault:${vaultId}:envelope:${envelope.cursor}_${envelope.deviceId}`;
        const indexKey = `vault:${vaultId}:index`;

        await env.SYNC_KV.put(envelopeKey, JSON.stringify(envelope), { expirationTtl: 14 * 24 * 60 * 60 });

        const indexJson = (await env.SYNC_KV.get(indexKey)) || '[]';
        const index = JSON.parse(indexJson);
        if (!index.includes(envelopeKey)) {
          index.push(envelopeKey);
          if (index.length > 50) index.shift();
          await env.SYNC_KV.put(indexKey, JSON.stringify(index), { expirationTtl: 14 * 24 * 60 * 60 });
        }

        return new Response(
          JSON.stringify({ success: true, cursor: envelope.cursor }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (action === 'pull' && request.method === 'GET') {
        const since = url.searchParams.get('since') || '';
        const boundAuthHash = await env.SYNC_KV.get(authKey);
        const indexKey = `vault:${vaultId}:index`;
        const indexJson = (await env.SYNC_KV.get(indexKey)) || '[]';
        const index = JSON.parse(indexJson);

        if ((boundAuthHash && !constantTimeEqual(boundAuthHash, candidateAuthHash)) || (!boundAuthHash && index.length > 0)) {
          return new Response(JSON.stringify({ error: 'Unauthorized vault read', code: 'UNAUTHORIZED' }), {
            status: 401,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const envelopes = [];
        for (const envelopeKey of index) {
          const raw = await env.SYNC_KV.get(envelopeKey);
          if (raw) {
            const envData = JSON.parse(raw);
            if (!since || envData.cursor > since) {
              envelopes.push(envData);
            }
          }
        }

        const latestCursor = envelopes.length > 0 ? envelopes[envelopes.length - 1].cursor : since;

        return new Response(
          JSON.stringify({ success: true, envelopes, latestCursor }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err.message || 'Internal relay error' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  },
};
