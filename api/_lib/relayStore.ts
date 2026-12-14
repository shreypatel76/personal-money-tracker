/**
 * Zero-Dependency Serverless Relay Store for Vercel Hobby + Upstash/Vercel KV Free Tier.
 *
 * Cost & limit protections:
 * - Uses 1 Redis list per vault (`pf:vault:<vaultId>`) so a pull takes 1 command (`LRANGE`)
 *   and a push takes 1 pipeline (`RPUSH` + `LTRIM` + `EXPIRE`).
 * - Caps payload size (`512 KB`) and envelopes retained per vault (`50`) with a 14-day TTL
 *   so Upstash's 256 MB free tier stays safe across thousands of users.
 * - Detects KV quota/rate-limit errors (`429`, daily request limit) and surfaces structured
 *   fallback codes so clients seamlessly switch to offline `.pfsync` file sync or BYO relay.
 */

export interface RelayEnvelopeRecord {
  version?: string;
  vaultId?: string;
  iv: string;
  salt?: string;
  ciphertext: string;
  cursor: string;
  deviceId: string;
  encoding?: 'json' | 'gzip+json';
  createdAt?: string;
  serverSeq?: number;
}

export interface UpstashConfig {
  url: string;
  token: string;
}

export const MAX_ENVELOPE_BYTES = 512 * 1024; // 512 KB compressed ciphertext cap per push
export const MAX_ENVELOPES_PER_VAULT = 50;
export const VAULT_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 days
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQ_PER_WINDOW = 60;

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

const memoryRateBuckets = new Map<string, { windowStart: number; count: number }>();

export function getUpstashConfig(env: Record<string, string | undefined> = process.env): UpstashConfig | null {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isValidVaultId(vaultId: string): boolean {
  if (typeof vaultId !== 'string') return false;
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(vaultId)) return false;
  return !FORBIDDEN_VAULT_IDS.has(vaultId.toLowerCase());
}

export function isValidSyncAuthHeader(token: string | null): token is string {
  return typeof token === 'string' && /^[a-f0-9]{32,128}$/i.test(token.trim());
}

export async function hashSyncAuthToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token.trim());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function extractClientIp(request: Request): string {
  const vercelIp = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);

  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1].slice(0, 64);
  }
  return 'unknown';
}

export function isRateLimited(bucketKey: string, nowMs = Date.now()): boolean {
  let bucket = memoryRateBuckets.get(bucketKey);
  if (!bucket || nowMs - bucket.windowStart >= RATE_WINDOW_MS) {
    bucket = { windowStart: nowMs, count: 1 };
    memoryRateBuckets.set(bucketKey, bucket);
    if (memoryRateBuckets.size > 4000) {
      for (const [k, b] of memoryRateBuckets) {
        if (nowMs - b.windowStart >= RATE_WINDOW_MS) memoryRateBuckets.delete(k);
      }
    }
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_MAX_REQ_PER_WINDOW;
}

export function resetRateLimitCache(): void {
  memoryRateBuckets.clear();
}

export function formatServerCursor(seq: number): string {
  return `s:${String(seq).padStart(12, '0')}`;
}

export function parseServerCursorSeq(cursor: string): number | null {
  if (typeof cursor === 'string' && /^s:\d+$/.test(cursor)) {
    return parseInt(cursor.slice(2), 10);
  }
  return null;
}

export function buildCorsHeaders(request: Request, env: Record<string, string | undefined> = process.env): Record<string, string> {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  const allowedExtra = new Set(
    (env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Device, X-Sync-Auth, Accept',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  if (origin) {
    let allow = false;
    if (allowedExtra.has(origin)) {
      allow = true;
    } else {
      try {
        const parsed = new URL(origin);
        const h = parsed.hostname.toLowerCase();
        if (
          (host && parsed.host === host) ||
          h === 'localhost' ||
          h === '127.0.0.1' ||
          h === '::1' ||
          h.endsWith('.vercel.app') ||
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
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Vary'] = 'Origin';
    }
  }

  return headers;
}

export function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  headers: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function isQuotaErrorText(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('max daily request') ||
    lower.includes('ratelimit') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('max storage') ||
    lower.includes('oom') ||
    lower.includes('limit exceeded')
  );
}

export async function runRedisCommand(
  config: UpstashConfig,
  command: unknown[],
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  const res = await fetchImpl(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });

  if (res.status === 429) {
    throw new RelayQuotaError('Free-tier database daily request limit reached.');
  }

  const data = (await res.json().catch(() => null)) as { result?: unknown; error?: string } | null;
  if (!res.ok || data?.error) {
    const errMsg = data?.error || `KV request failed (${res.status})`;
    if (isQuotaErrorText(errMsg)) {
      throw new RelayQuotaError(errMsg);
    }
    throw new Error(errMsg);
  }

  return data?.result;
}

export async function runRedisPipeline(
  config: UpstashConfig,
  commands: unknown[][],
  fetchImpl: typeof fetch = fetch
): Promise<Array<{ result?: unknown; error?: string }>> {
  const res = await fetchImpl(`${config.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });

  if (res.status === 429) {
    throw new RelayQuotaError('Free-tier database daily request limit reached.');
  }

  const data = (await res.json().catch(() => null)) as Array<{ result?: unknown; error?: string }> | { error?: string } | null;
  if (!res.ok || !Array.isArray(data)) {
    const errMsg = !Array.isArray(data) && data?.error ? data.error : `KV pipeline failed (${res.status})`;
    if (isQuotaErrorText(errMsg)) {
      throw new RelayQuotaError(errMsg);
    }
    throw new Error(errMsg);
  }

  for (const entry of data) {
    if (entry?.error && isQuotaErrorText(entry.error)) {
      throw new RelayQuotaError(entry.error);
    }
  }

  return data;
}

export class RelayQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RelayQuotaError';
  }
}

export class RelayUnauthorizedError extends Error {
  constructor(message = 'Invalid or missing vault sync authorization token.') {
    super(message);
    this.name = 'RelayUnauthorizedError';
  }
}

export async function checkDistributedRateLimit(params: {
  config: UpstashConfig;
  bucketKey: string;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const { config, bucketKey, fetchImpl = fetch } = params;
  const rlKey = `pf:rl:${bucketKey}`;
  const count = Number((await runRedisCommand(config, ['INCR', rlKey], fetchImpl)) || 0);
  if (count === 1 || count % 50 === 0) {
    await runRedisCommand(config, ['EXPIRE', rlKey, '60'], fetchImpl);
  }
  return count > RATE_MAX_REQ_PER_WINDOW;
}

export async function verifyAndBindPushAuth(params: {
  config: UpstashConfig;
  vaultId: string;
  authToken: string;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const { config, vaultId, authToken, fetchImpl = fetch } = params;
  const authKey = `pf:auth:${vaultId}`;
  const candidateHash = await hashSyncAuthToken(authToken);

  const existingHash = await runRedisCommand(config, ['GET', authKey], fetchImpl);
  if (typeof existingHash === 'string' && existingHash.length > 0) {
    if (!constantTimeEqualHex(existingHash, candidateHash)) {
      throw new RelayUnauthorizedError();
    }
    return;
  }

  const claimRes = await runRedisCommand(
    config,
    ['SET', authKey, candidateHash, 'NX', 'EX', String(VAULT_TTL_SECONDS)],
    fetchImpl
  );
  if (claimRes === 'OK') return;

  const afterRaceHash = await runRedisCommand(config, ['GET', authKey], fetchImpl);
  if (typeof afterRaceHash !== 'string' || !constantTimeEqualHex(afterRaceHash, candidateHash)) {
    throw new RelayUnauthorizedError();
  }
}

export async function pushVaultEnvelope(params: {
  config: UpstashConfig;
  vaultId: string;
  envelope: RelayEnvelopeRecord;
  fetchImpl?: typeof fetch;
}): Promise<{ cursor: string; serverSeq: number }> {
  const { config, vaultId, envelope, fetchImpl = fetch } = params;
  const listKey = `pf:vault:${vaultId}`;
  const seqKey = `pf:seq:${vaultId}`;
  const authKey = `pf:auth:${vaultId}`;

  const seqResult = await runRedisCommand(config, ['INCR', seqKey], fetchImpl);
  const serverSeq = Number(seqResult) || Date.now();
  const storedRecord: RelayEnvelopeRecord = {
    ...envelope,
    vaultId,
    serverSeq,
  };

  await runRedisPipeline(
    config,
    [
      ['RPUSH', listKey, JSON.stringify(storedRecord)],
      ['LTRIM', listKey, String(-MAX_ENVELOPES_PER_VAULT), '-1'],
      ['EXPIRE', listKey, String(VAULT_TTL_SECONDS)],
      ['EXPIRE', seqKey, String(VAULT_TTL_SECONDS)],
      ['EXPIRE', authKey, String(VAULT_TTL_SECONDS)],
    ],
    fetchImpl
  );

  return { cursor: formatServerCursor(serverSeq), serverSeq };
}

export async function pullVaultEnvelopes(params: {
  config: UpstashConfig;
  vaultId: string;
  authToken?: string;
  since?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ envelopes: RelayEnvelopeRecord[]; latestCursor: string }> {
  const { config, vaultId, authToken, since = '', fetchImpl = fetch } = params;
  const listKey = `pf:vault:${vaultId}`;
  const authKey = `pf:auth:${vaultId}`;

  // Fetch bound auth hash + bounded vault envelope list in a single atomic pipeline round-trip
  const pipelineRes = await runRedisPipeline(
    config,
    [
      ['GET', authKey],
      ['LRANGE', listKey, '0', '-1'],
    ],
    fetchImpl
  );

  const boundHash = pipelineRes[0]?.result;
  if (typeof boundHash === 'string' && boundHash.length > 0) {
    if (!authToken) throw new RelayUnauthorizedError();
    const candidateHash = await hashSyncAuthToken(authToken);
    if (!constantTimeEqualHex(boundHash, candidateHash)) {
      throw new RelayUnauthorizedError();
    }
  }

  const rawList = pipelineRes[1]?.result;
  const items = Array.isArray(rawList) ? rawList : [];
  if (!boundHash && items.length > 0) {
    throw new RelayUnauthorizedError();
  }

  const parsed: RelayEnvelopeRecord[] = [];
  for (const raw of items) {
    try {
      const item = (typeof raw === 'string' ? JSON.parse(raw) : raw) as RelayEnvelopeRecord;
      if (item && typeof item.ciphertext === 'string' && typeof item.iv === 'string') {
        parsed.push(item);
      }
    } catch {
      // Skip malformed entry
    }
  }

  // Deduplicate identical (cursor, deviceId) entries while preserving chronological serverSeq order
  const seen = new Set<string>();
  const deduped: RelayEnvelopeRecord[] = [];
  for (const env of parsed) {
    const key = `${env.cursor}:${env.deviceId}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(env);
    }
  }

  const sinceSeq = parseServerCursorSeq(since);
  let filtered: RelayEnvelopeRecord[];
  if (!since) {
    filtered = deduped;
  } else if (sinceSeq !== null) {
    filtered = deduped.filter((e) => (e.serverSeq ?? 0) > sinceSeq);
  } else {
    filtered = deduped.filter((e) => e.cursor > since);
  }

  const lastSeq = filtered.length > 0 ? filtered[filtered.length - 1].serverSeq ?? null : null;
  const latestCursor = lastSeq !== null ? formatServerCursor(lastSeq) : since;

  return { envelopes: filtered, latestCursor };
}
