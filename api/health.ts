import {
  buildCorsHeaders,
  getUpstashConfig,
  jsonResponse,
  MAX_ENVELOPE_BYTES,
  MAX_ENVELOPES_PER_VAULT,
  VAULT_TTL_SECONDS,
} from './_lib/relayStore';

export async function handleHealthRequest(
  request: Request,
  env: Record<string, string | undefined> = process.env
): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const kvConfigured = Boolean(getUpstashConfig(env));

  return jsonResponse(
    {
      ok: true,
      platform: 'vercel',
      mode: kvConfigured ? 'local-first-with-kv-relay' : 'local-first-zero-server',
      syncRelayConfigured: kvConfigured,
      freeTierPolicy: {
        maxEnvelopeBytes: MAX_ENVELOPE_BYTES,
        maxEnvelopesPerVault: MAX_ENVELOPES_PER_VAULT,
        vaultTtlDays: Math.round(VAULT_TTL_SECONDS / 86400),
      },
      timestamp: new Date().toISOString(),
    },
    200,
    corsHeaders
  );
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleHealthRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleHealthRequest(request);
}
