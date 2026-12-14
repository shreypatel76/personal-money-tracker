import {
  buildCorsHeaders,
  checkDistributedRateLimit,
  extractClientIp,
  getUpstashConfig,
  isRateLimited,
  isValidSyncAuthHeader,
  isValidVaultId,
  jsonResponse,
  MAX_ENVELOPE_BYTES,
  pullVaultEnvelopes,
  pushVaultEnvelope,
  RelayQuotaError,
  RelayUnauthorizedError,
  verifyAndBindPushAuth,
  type RelayEnvelopeRecord,
} from '../../_lib/relayStore';
import {
  assertVaultOwnershipAccess,
  AuthServiceError,
  UpstashAuthDriver,
  type AuthStorageDriver,
} from '../../_lib/authStore';

export async function handleSyncRequest(
  request: Request,
  options?: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    authDriver?: AuthStorageDriver;
  }
): Promise<Response> {
  const env = options?.env ?? process.env;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const corsHeaders = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const match = url.pathname.match(/\/api\/sync\/([^/]+)\/(push|pull)\/?$/);
  if (!match) {
    return jsonResponse({ error: 'Sync endpoint not found', code: 'NOT_FOUND' }, 404, corsHeaders);
  }

  const vaultId = decodeURIComponent(match[1] || '');
  const action = match[2];

  if (!isValidVaultId(vaultId)) {
    return jsonResponse(
      { error: 'Invalid vault identifier', code: 'INVALID_VAULT_ID' },
      400,
      corsHeaders
    );
  }

  const ip = extractClientIp(request);

  if (isRateLimited(`${ip}:${vaultId}`)) {
    return jsonResponse(
      {
        error: 'Rate limit exceeded to stay within free-tier quotas. Please wait a minute or use Offline File Sync (.pfsync).',
        code: 'RATE_LIMITED',
        retryAfterSeconds: 60,
        fallbackMode: 'offline_file_or_byo_relay',
      },
      429,
      { ...corsHeaders, 'Retry-After': '60' }
    );
  }

  const kvConfig = getUpstashConfig(env);
  if (!kvConfig) {
    return jsonResponse(
      {
        error:
          'Cloud sync relay database (KV_REST_API_URL / UPSTASH_REDIS_REST_URL) is not configured. The app runs 100% locally for unlimited users — use Offline Encrypted File Sync (.pfsync) or set a custom relay URL.',
        code: 'RELAY_STORAGE_NOT_CONFIGURED',
        retryAfterSeconds: 3600,
        fallbackMode: 'offline_file_or_byo_relay',
      },
      503,
      corsHeaders
    );
  }

  const syncAuthToken = request.headers.get('x-sync-auth');
  if (!isValidSyncAuthHeader(syncAuthToken)) {
    return jsonResponse(
      { error: 'Missing or invalid X-Sync-Auth token.', code: 'UNAUTHORIZED' },
      401,
      corsHeaders
    );
  }

  try {
    if (await checkDistributedRateLimit({ config: kvConfig, bucketKey: `${ip}:${vaultId}`, fetchImpl })) {
      return jsonResponse(
        {
          error: 'Rate limit exceeded to stay within free-tier quotas. Please wait a minute or use Offline File Sync (.pfsync).',
          code: 'RATE_LIMITED',
          retryAfterSeconds: 60,
          fallbackMode: 'offline_file_or_byo_relay',
        },
        429,
        { ...corsHeaders, 'Retry-After': '60' }
      );
    }

    const authDriver = options?.authDriver ?? new UpstashAuthDriver(kvConfig, fetchImpl);
    await assertVaultOwnershipAccess(authDriver, request, vaultId);

    if (action === 'push') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }

      const contentLength = Number(request.headers.get('content-length') || 0);
      if (contentLength > MAX_ENVELOPE_BYTES) {
        return jsonResponse(
          {
            error: `Sync payload exceeds free-tier limit (${Math.round(MAX_ENVELOPE_BYTES / 1024)} KB). Export an encrypted .pfsync file for large transfers.`,
            code: 'PAYLOAD_TOO_LARGE',
            fallbackMode: 'offline_file_or_byo_relay',
          },
          413,
          corsHeaders
        );
      }

      const rawText = await request.text();
      if (new TextEncoder().encode(rawText).byteLength > MAX_ENVELOPE_BYTES) {
        return jsonResponse(
          {
            error: `Sync payload exceeds free-tier limit (${Math.round(MAX_ENVELOPE_BYTES / 1024)} KB). Export an encrypted .pfsync file for large transfers.`,
            code: 'PAYLOAD_TOO_LARGE',
            fallbackMode: 'offline_file_or_byo_relay',
          },
          413,
          corsHeaders
        );
      }

      let envelope: RelayEnvelopeRecord;
      try {
        envelope = JSON.parse(rawText) as RelayEnvelopeRecord;
      } catch {
        return jsonResponse(
          { error: 'Malformed JSON body', code: 'INVALID_JSON' },
          400,
          corsHeaders
        );
      }

      if (
        !envelope ||
        typeof envelope.ciphertext !== 'string' ||
        typeof envelope.iv !== 'string' ||
        typeof envelope.cursor !== 'string' ||
        typeof envelope.deviceId !== 'string' ||
        envelope.ciphertext.length === 0 ||
        envelope.iv.length > 128 ||
        envelope.cursor.length > 128 ||
        envelope.deviceId.length > 128
      ) {
        return jsonResponse(
          { error: 'Invalid encrypted envelope format', code: 'INVALID_ENVELOPE' },
          400,
          corsHeaders
        );
      }

      await verifyAndBindPushAuth({
        config: kvConfig,
        vaultId,
        authToken: syncAuthToken,
        fetchImpl,
      });

      const pushed = await pushVaultEnvelope({
        config: kvConfig,
        vaultId,
        envelope,
        fetchImpl,
      });

      return jsonResponse(
        {
          success: true,
          cursor: pushed.cursor,
          serverSeq: pushed.serverSeq,
        },
        200,
        corsHeaders
      );
    }

    if (action === 'pull') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }

      const since = url.searchParams.get('since') || '';
      const pulled = await pullVaultEnvelopes({
        config: kvConfig,
        vaultId,
        authToken: syncAuthToken,
        since,
        fetchImpl,
      });

      return jsonResponse(
        {
          success: true,
          envelopes: pulled.envelopes,
          latestCursor: pulled.latestCursor,
        },
        200,
        corsHeaders
      );
    }

    return jsonResponse({ error: 'Sync action not found', code: 'NOT_FOUND' }, 404, corsHeaders);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return jsonResponse(
        {
          error: err.message,
          code: err.code,
        },
        err.status,
        corsHeaders
      );
    }

    if (err instanceof RelayUnauthorizedError) {
      return jsonResponse(
        {
          error: err.message,
          code: 'UNAUTHORIZED',
        },
        401,
        corsHeaders
      );
    }

    if (err instanceof RelayQuotaError) {
      return jsonResponse(
        {
          error:
            'Free-tier cloud relay quota temporarily reached. Your local ledger remains 100% functional — use Zero-Server .pfsync File Sync or retry after quota reset.',
          code: 'RELAY_QUOTA_EXCEEDED',
          retryAfterSeconds: 3600,
          fallbackMode: 'offline_file_or_byo_relay',
        },
        429,
        { ...corsHeaders, 'Retry-After': '3600' }
      );
    }

    return jsonResponse(
      {
        error: (err as Error).message || 'Internal relay error',
        code: 'RELAY_INTERNAL_ERROR',
      },
      500,
      corsHeaders
    );
  }
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleSyncRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleSyncRequest(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleSyncRequest(request);
}
