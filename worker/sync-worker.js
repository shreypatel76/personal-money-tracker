/**
 * Personal Finance - Zero-Knowledge Cloudflare Worker Sync Relay
 * 
 * This worker acts as a blind mailbox for encrypted AES-256-GCM payloads.
 * The server stores only opaque blobs keyed by a random vaultId.
 * The encryption key NEVER leaves client devices and is NEVER sent to this worker.
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Standard CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Client-Device, Accept',
      'Access-Control-Max-Age': '86400',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // Match route: /api/sync/:vaultId/push or /api/sync/:vaultId/pull
    const match = url.pathname.match(/^\/api\/sync\/([a-zA-Z0-9_-]+)\/(push|pull)$/);
    if (!match) {
      return new Response(JSON.stringify({ error: 'Endpoint not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const [, vaultId, action] = match;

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

        const envelope = await request.json();

        // Validate envelope shape
        if (!envelope || !envelope.ciphertext || !envelope.iv || !envelope.cursor) {
          return new Response(JSON.stringify({ error: 'Invalid encrypted envelope format' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const envelopeKey = `vault:${vaultId}:envelope:${envelope.cursor}_${envelope.deviceId}`;
        const indexKey = `vault:${vaultId}:index`;

        // Store encrypted envelope
        await env.SYNC_KV.put(envelopeKey, JSON.stringify(envelope));

        // Update vault cursor index
        const indexJson = (await env.SYNC_KV.get(indexKey)) || '[]';
        const index = JSON.parse(indexJson);
        if (!index.includes(envelopeKey)) {
          index.push(envelopeKey);
          // Keep up to 200 recent change batches per vault
          if (index.length > 200) index.shift();
          await env.SYNC_KV.put(indexKey, JSON.stringify(index));
        }

        return new Response(
          JSON.stringify({ success: true, cursor: envelope.cursor }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (action === 'pull' && request.method === 'GET') {
        const since = url.searchParams.get('since') || '';
        const indexKey = `vault:${vaultId}:index`;
        const indexJson = (await env.SYNC_KV.get(indexKey)) || '[]';
        const index = JSON.parse(indexJson);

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
