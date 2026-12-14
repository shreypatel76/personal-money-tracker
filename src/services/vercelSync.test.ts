import { describe, it, expect, beforeEach } from 'vitest';
import { handleHealthRequest } from '../../api/health';
import { handleSyncRequest } from '../../api/sync/[vaultId]/[action]';
import { MAX_ENVELOPE_BYTES, resetRateLimitCache } from '../../api/_lib/relayStore';
import {
  deriveRelayAuthToken,
  deriveSyncKey,
  encryptChangeBatch,
  decryptChangeBatch,
  serializeEncryptedSyncFile,
  parseEncryptedSyncFile,
} from './syncCrypto';
import { HttpSyncAdapter } from './syncAdapter';
import {
  getRelayGuardState,
  recordRelayGuardState,
  clearRelayGuardState,
} from './syncEngine';
import type { DecryptedChangeBatch, Transaction } from '../types';

function createMemoryUpstashFetch() {
  const lists = new Map<string, string[]>();
  const counters = new Map<string, number>();
  const strings = new Map<string, string>();
  let commandCalls = 0;

  const execCommand = (cmd: unknown[]) => {
    commandCalls += 1;
    const op = String(cmd[0] || '').toUpperCase();
    const key = String(cmd[1] || '');

    if (op === 'GET') {
      return { result: strings.get(key) ?? null };
    }
    if (op === 'SET') {
      const value = String(cmd[2] || '');
      const hasNx = cmd.slice(3).some((arg) => String(arg).toUpperCase() === 'NX');
      if (hasNx && strings.has(key)) {
        return { result: null };
      }
      strings.set(key, value);
      return { result: 'OK' };
    }
    if (op === 'INCR') {
      const next = (counters.get(key) || 0) + 1;
      counters.set(key, next);
      return { result: next };
    }
    if (op === 'RPUSH') {
      const list = lists.get(key) || [];
      list.push(String(cmd[2] || ''));
      lists.set(key, list);
      return { result: list.length };
    }
    if (op === 'LTRIM') {
      const list = lists.get(key) || [];
      const start = Number(cmd[2]);
      const stop = Number(cmd[3]);
      const len = list.length;
      const normStart = start < 0 ? Math.max(0, len + start) : start;
      const normStop = stop < 0 ? len + stop : Math.min(len - 1, stop);
      const trimmed = normStart <= normStop ? list.slice(normStart, normStop + 1) : [];
      lists.set(key, trimmed);
      return { result: 'OK' };
    }
    if (op === 'LRANGE') {
      return { result: [...(lists.get(key) || [])] };
    }
    if (op === 'EXPIRE') {
      return { result: 1 };
    }
    return { error: `Unsupported command ${op}` };
  };

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = JSON.parse(String(init?.body || '[]'));

    if (url.endsWith('/pipeline')) {
      const results = (body as unknown[][]).map((cmd) => execCommand(cmd));
      return new Response(JSON.stringify(results), { status: 200 });
    }

    const result = execCommand(body as unknown[]);
    return new Response(JSON.stringify(result), { status: 200 });
  }) as typeof fetch;

  return { mockFetch, getCommandCalls: () => commandCalls };
}

describe('Vercel Serverless Relay & Health Endpoints', () => {
  const validVaultId = 'vault_1234567890';
  const kvEnv = {
    KV_REST_API_URL: 'https://fake-upstash.example.com',
    KV_REST_API_TOKEN: 'fake-token',
  };

  beforeEach(() => {
    resetRateLimitCache();
  });

  it('reports zero-server mode when KV env vars are omitted and kv-relay mode when configured', async () => {
    const resLocal = await handleHealthRequest(new Request('https://app.vercel.app/api/health'), {});
    expect(resLocal.status).toBe(200);
    const localBody = await resLocal.json();
    expect(localBody.ok).toBe(true);
    expect(localBody.mode).toBe('local-first-zero-server');
    expect(localBody.syncRelayConfigured).toBe(false);

    const resKv = await handleHealthRequest(new Request('https://app.vercel.app/api/health'), kvEnv);
    expect(resKv.status).toBe(200);
    const kvBody = await resKv.json();
    expect(kvBody.mode).toBe('local-first-with-kv-relay');
    expect(kvBody.syncRelayConfigured).toBe(true);
  });

  it('returns 503 RELAY_STORAGE_NOT_CONFIGURED cleanly when KV is not configured', async () => {
    const req = new Request(`https://app.vercel.app/api/sync/${validVaultId}/pull`, {
      method: 'GET',
      headers: { Origin: 'https://my-finance.vercel.app' },
    });
    const res = await handleSyncRequest(req, { env: {} });
    expect(res.status).toBe(503);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://my-finance.vercel.app');
    const body = await res.json();
    expect(body.code).toBe('RELAY_STORAGE_NOT_CONFIGURED');
    expect(body.fallbackMode).toBe('offline_file_or_byo_relay');
  });

  it('pushes and pulls encrypted envelopes via single-list Upstash commands with monotonic serverSeq and X-Sync-Auth', async () => {
    const { mockFetch, getCommandCalls } = createMemoryUpstashFetch();
    const authToken = await deriveRelayAuthToken(validVaultId, 'vault-secret-for-unit-test');
    const wrongToken = await deriveRelayAuthToken(validVaultId, 'wrong-attacker-secret');

    const pushEnvelope = {
      version: '1.0',
      vaultId: validVaultId,
      iv: '0123456789abcdef01234567',
      salt: 'abcdef0123456789abcdef0123456789',
      ciphertext: 'deadbeef',
      cursor: '2026-12-08T10:00:00.000Z',
      deviceId: 'device-a',
      encoding: 'gzip+json' as const,
      createdAt: '2026-12-08T10:00:00.000Z',
    };

    // Missing X-Sync-Auth must fail with 401
    const unauthPushRes = await handleSyncRequest(
      new Request(`https://app.vercel.app/api/sync/${validVaultId}/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pushEnvelope),
      }),
      { env: kvEnv, fetchImpl: mockFetch }
    );
    expect(unauthPushRes.status).toBe(401);

    const pushRes = await handleSyncRequest(
      new Request(`https://app.vercel.app/api/sync/${validVaultId}/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sync-Auth': authToken },
        body: JSON.stringify(pushEnvelope),
      }),
      { env: kvEnv, fetchImpl: mockFetch }
    );
    expect(pushRes.status).toBe(200);
    const pushData = await pushRes.json();
    expect(pushData.success).toBe(true);
    expect(pushData.cursor).toBe('s:000000000001');

    // Wrong X-Sync-Auth on subsequent push or pull must fail with 401
    const hijackedPushRes = await handleSyncRequest(
      new Request(`https://app.vercel.app/api/sync/${validVaultId}/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sync-Auth': wrongToken },
        body: JSON.stringify(pushEnvelope),
      }),
      { env: kvEnv, fetchImpl: mockFetch }
    );
    expect(hijackedPushRes.status).toBe(401);

    const wrongPullRes = await handleSyncRequest(
      new Request(`https://app.vercel.app/api/sync/${validVaultId}/pull`, {
        method: 'GET',
        headers: { 'X-Sync-Auth': wrongToken },
      }),
      { env: kvEnv, fetchImpl: mockFetch }
    );
    expect(wrongPullRes.status).toBe(401);

    const callsBeforePull = getCommandCalls();
    const pullRes = await handleSyncRequest(
      new Request(`https://app.vercel.app/api/sync/${validVaultId}/pull`, {
        method: 'GET',
        headers: { 'X-Sync-Auth': authToken },
      }),
      { env: kvEnv, fetchImpl: mockFetch }
    );
    expect(pullRes.status).toBe(200);
    const pullData = await pullRes.json();
    expect(pullData.envelopes).toHaveLength(1);
    expect(pullData.latestCursor).toBe('s:000000000001');
    // Pull uses bounded single-vault pipeline (rate-limit + auth + LRANGE)
    expect(getCommandCalls() - callsBeforePull).toBeLessThanOrEqual(4);

    // Incremental pull with latestCursor returns 0 duplicates
    const pullNextRes = await handleSyncRequest(
      new Request(
        `https://app.vercel.app/api/sync/${validVaultId}/pull?since=${encodeURIComponent(pullData.latestCursor)}`,
        { method: 'GET', headers: { 'X-Sync-Auth': authToken } }
      ),
      { env: kvEnv, fetchImpl: mockFetch }
    );
    const pullNextData = await pullNextRes.json();
    expect(pullNextData.envelopes).toHaveLength(0);
    expect(pullNextData.latestCursor).toBe('s:000000000001');
  });

  it('rejects prototype-polluting vaultIds (__proto__, constructor, prototype) with 400 INVALID_VAULT_ID', async () => {
    const authToken = await deriveRelayAuthToken('constructor', 'test-secret');
    for (const badId of ['__proto__', 'constructor', 'prototype', 'toString']) {
      const res = await handleSyncRequest(
        new Request(`https://app.vercel.app/api/sync/${badId}/pull`, {
          method: 'GET',
          headers: { 'X-Sync-Auth': authToken },
        }),
        { env: kvEnv }
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.code).toBe('INVALID_VAULT_ID');
    }
  });

  it('rejects oversized envelopes (413) and surfaces KV quota exhaustion (429 RELAY_QUOTA_EXCEEDED)', async () => {
    const authToken = await deriveRelayAuthToken(validVaultId, 'vault-secret-for-unit-test');
    const oversizedBody = JSON.stringify({
      iv: '0123',
      cursor: '2026-12-08T10:00:00.000Z',
      deviceId: 'device-a',
      ciphertext: 'a'.repeat(MAX_ENVELOPE_BYTES + 100),
    });

    const largeRes = await handleSyncRequest(
      new Request(`https://app.vercel.app/api/sync/${validVaultId}/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sync-Auth': authToken },
        body: oversizedBody,
      }),
      { env: kvEnv, fetchImpl: createMemoryUpstashFetch().mockFetch }
    );
    expect(largeRes.status).toBe(413);
    const largeData = await largeRes.json();
    expect(largeData.code).toBe('PAYLOAD_TOO_LARGE');

    const quotaFetch = (async () =>
      new Response(JSON.stringify({ error: 'ERR max daily request limit exceeded' }), {
        status: 429,
      })) as typeof fetch;

    const quotaRes = await handleSyncRequest(
      new Request(`https://app.vercel.app/api/sync/${validVaultId}/pull`, {
        method: 'GET',
        headers: { 'X-Sync-Auth': authToken },
      }),
      { env: kvEnv, fetchImpl: quotaFetch }
    );
    expect(quotaRes.status).toBe(429);
    const quotaData = await quotaRes.json();
    expect(quotaData.code).toBe('RELAY_QUOTA_EXCEEDED');
    expect(quotaData.fallbackMode).toBe('offline_file_or_byo_relay');
  });
});

describe('Gzip Encrypted Sync Compression & Zero-Server .pfsync Format', () => {
  it('compresses large batches with gzip+json before AES-256-GCM encryption and round-trips cleanly', async () => {
    const key = await deriveSyncKey('vercel-scale-secret-key', '0123456789abcdef0123456789abcdef');
    const txs: Transaction[] = Array.from({ length: 40 }, (_, i) => ({
      id: `tx-${i}`,
      userId: 'u-1',
      type: 'expense',
      amountPaise: 12500 + i * 100,
      date: '2026-12-08',
      walletId: 'w-1',
      categoryName: 'FOOD',
      subCategoryName: 'Groceries',
      paymentMethod: 'UPI',
      description: `Repeated grocery store purchase item #${i}`,
      isDeleted: false,
      createdAt: '2026-12-08T10:00:00.000Z',
      updatedAt: '2026-12-08T10:00:00.000Z',
    }));

    const batch: DecryptedChangeBatch = {
      version: '1.0',
      cursor: '2026-12-08T10:05:00.000Z',
      deviceId: 'device-1',
      deviceName: 'MacBook',
      timestamp: '2026-12-08T10:05:00.000Z',
      tables: { transactions: txs },
    };

    const envelope = await encryptChangeBatch(
      batch,
      key,
      '0123456789abcdef0123456789abcdef',
      'vault_abc12345',
      'device-1'
    );
    expect(envelope.encoding).toBe('gzip+json');

    // Gzip + hex ciphertext should be substantially smaller than raw JSON hex (2x raw bytes)
    const rawJsonByteLen = new TextEncoder().encode(JSON.stringify(batch)).byteLength;
    expect(envelope.ciphertext.length / 2).toBeLessThan(rawJsonByteLen * 0.4);

    const decrypted = await decryptChangeBatch(envelope, key);
    expect(decrypted.tables.transactions).toHaveLength(40);
    expect(decrypted.tables.transactions?.[15].description).toBe('Repeated grocery store purchase item #15');

    // Verify zero-server .pfsync container round-trip
    const fileText = serializeEncryptedSyncFile(envelope);
    const parsedEnvelope = parseEncryptedSyncFile(fileText);
    const decryptedFromFile = await decryptChangeBatch(parsedEnvelope, key);
    expect(decryptedFromFile.tables.transactions).toHaveLength(40);
  });

  it('rejects malformed .pfsync transfer files', () => {
    expect(() => parseEncryptedSyncFile('{bad json')).toThrow();
    expect(() => parseEncryptedSyncFile('{"format":"PFSYNC_V1","envelope":{}}')).toThrow();
  });
});

describe('HttpSyncAdapter Quota Parsing & Circuit Breaker', () => {
  it('parses structured 429/503 quota errors cleanly', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: 'Daily limit reached',
          code: 'RELAY_QUOTA_EXCEEDED',
          retryAfterSeconds: 1800,
        }),
        { status: 429, headers: { 'Retry-After': '1800' } }
      )) as typeof fetch;

    try {
      const adapter = new HttpSyncAdapter('https://example.vercel.app');
      const pullRes = await adapter.pull('vault_12345678');
      expect(pullRes.success).toBe(false);
      expect(pullRes.code).toBe('RELAY_QUOTA_EXCEEDED');
      expect(pullRes.retryAfterSeconds).toBe(1800);
      expect(pullRes.status).toBe(429);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('attaches X-Sync-Auth header cleanly on HttpSyncAdapter push and pull requests', async () => {
    const capturedHeaders: Array<HeadersInit | undefined> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders.push(init?.headers);
      return new Response(JSON.stringify({ success: true, envelopes: [], latestCursor: 'c1', cursor: 'c1' }), {
        status: 200,
      });
    }) as typeof fetch;

    try {
      const token = await deriveRelayAuthToken('vault_12345678', 'secret-token-value');
      const adapter = new HttpSyncAdapter('https://example.vercel.app', token);
      await adapter.push('vault_12345678', {
        version: '1.0',
        vaultId: 'vault_12345678',
        iv: 'abcd',
        salt: '0123',
        ciphertext: 'ef01',
        cursor: 'c1',
        deviceId: 'dev-1',
        createdAt: '2026-12-08T10:00:00.000Z',
      });
      await adapter.pull('vault_12345678');

      expect(capturedHeaders).toHaveLength(2);
      expect((capturedHeaders[0] as Record<string, string>)['X-Sync-Auth']).toBe(token);
      expect((capturedHeaders[1] as Record<string, string>)['X-Sync-Auth']).toBe(token);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('records and clears relay cooldown guard safely when localStorage is available', () => {
    // Provide a lightweight in-memory localStorage mock if node test lacks one
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });

    try {
      const origin = 'https://test-app.vercel.app';
      const guard = recordRelayGuardState({
        origin,
        code: 'RELAY_QUOTA_EXCEEDED',
        retryAfterSeconds: 600,
        message: 'Quota paused',
      });
      expect(guard?.reason).toBe('quota');
      expect(getRelayGuardState(origin)?.message).toBe('Quota paused');

      clearRelayGuardState(origin);
      expect(getRelayGuardState(origin)).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
