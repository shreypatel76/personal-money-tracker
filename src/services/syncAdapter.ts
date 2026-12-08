/**
 * Sync Adapter Interface & Implementations
 * Handles network transmission of opaque encrypted blobs.
 * The transport layer has zero access to encryption keys or plaintext data.
 * Parses free-tier quota & rate-limit signals cleanly for graceful client fallback.
 */

import type { EncryptedSyncEnvelope } from '../types';

export type RelayErrorCode =
  | 'RELAY_QUOTA_EXCEEDED'
  | 'RELAY_STORAGE_NOT_CONFIGURED'
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR';

export interface SyncPushResult {
  success: boolean;
  cursor: string;
  error?: string;
  code?: RelayErrorCode;
  retryAfterSeconds?: number;
  status?: number;
}

export interface SyncPullResult {
  success: boolean;
  envelopes: EncryptedSyncEnvelope[];
  latestCursor: string;
  error?: string;
  code?: RelayErrorCode;
  retryAfterSeconds?: number;
  status?: number;
}

export interface SyncAdapter {
  push(vaultId: string, envelope: EncryptedSyncEnvelope): Promise<SyncPushResult>;
  pull(vaultId: string, sinceCursor?: string): Promise<SyncPullResult>;
}

function parseErrorPayload(
  status: number,
  rawText: string,
  retryHeader: string | null,
  statusText: string
): {
  message: string;
  code: RelayErrorCode;
  retryAfterSeconds?: number;
} {
  let parsed: { error?: string; code?: string; retryAfterSeconds?: number } | null = null;
  try {
    parsed = JSON.parse(rawText) as { error?: string; code?: string; retryAfterSeconds?: number };
  } catch {
    parsed = null;
  }

  const parsedRetry = parsed?.retryAfterSeconds;
  const headerRetry = retryHeader && /^\d+$/.test(retryHeader.trim()) ? Number(retryHeader.trim()) : undefined;
  const retryAfterSeconds = parsedRetry || headerRetry;

  let code: RelayErrorCode = 'SERVER_ERROR';
  if (parsed?.code === 'RELAY_QUOTA_EXCEEDED') {
    code = 'RELAY_QUOTA_EXCEEDED';
  } else if (parsed?.code === 'RELAY_STORAGE_NOT_CONFIGURED') {
    code = 'RELAY_STORAGE_NOT_CONFIGURED';
  } else if (parsed?.code === 'RATE_LIMITED' || status === 429) {
    code = 'RATE_LIMITED';
  } else if (parsed?.code === 'PAYLOAD_TOO_LARGE' || status === 413) {
    code = 'PAYLOAD_TOO_LARGE';
  }

  const message = parsed?.error || rawText || `Server error ${status}: ${statusText}`;
  return { message, code, retryAfterSeconds };
}

/**
 * Standard HTTP Sync Adapter connecting to Vercel Serverless + KV or Cloudflare Worker.
 */
export class HttpSyncAdapter implements SyncAdapter {
  constructor(private baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async push(vaultId: string, envelope: EncryptedSyncEnvelope): Promise<SyncPushResult> {
    try {
      const res = await fetch(`${this.baseUrl}/api/sync/${encodeURIComponent(vaultId)}/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Device': envelope.deviceId,
        },
        body: JSON.stringify(envelope),
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => res.statusText);
        const info = parseErrorPayload(res.status, errorText, res.headers.get('Retry-After'), res.statusText);
        return {
          success: false,
          cursor: envelope.cursor,
          error: info.message,
          code: info.code,
          retryAfterSeconds: info.retryAfterSeconds,
          status: res.status,
        };
      }

      const data = await res.json();
      return { success: true, cursor: data.cursor || envelope.cursor };
    } catch (err) {
      return {
        success: false,
        cursor: envelope.cursor,
        error: (err as Error).message,
        code: 'NETWORK_ERROR',
      };
    }
  }

  async pull(vaultId: string, sinceCursor?: string): Promise<SyncPullResult> {
    try {
      const query = sinceCursor ? `?since=${encodeURIComponent(sinceCursor)}` : '';
      const res = await fetch(`${this.baseUrl}/api/sync/${encodeURIComponent(vaultId)}/pull${query}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => res.statusText);
        const info = parseErrorPayload(res.status, errorText, res.headers.get('Retry-After'), res.statusText);
        return {
          success: false,
          envelopes: [],
          latestCursor: sinceCursor || '',
          error: info.message,
          code: info.code,
          retryAfterSeconds: info.retryAfterSeconds,
          status: res.status,
        };
      }

      const data = await res.json();
      return {
        success: true,
        envelopes: data.envelopes || [],
        latestCursor: data.latestCursor || sinceCursor || '',
      };
    } catch (err) {
      return {
        success: false,
        envelopes: [],
        latestCursor: sinceCursor || '',
        error: (err as Error).message,
        code: 'NETWORK_ERROR',
      };
    }
  }
}

/**
 * In-Memory Sync Adapter for hermetic unit testing and simulated multi-device offline sync.
 */
export class MemorySyncAdapter implements SyncAdapter {
  private vaults = new Map<string, EncryptedSyncEnvelope[]>();

  async push(vaultId: string, envelope: EncryptedSyncEnvelope): Promise<SyncPushResult> {
    if (!this.vaults.has(vaultId)) {
      this.vaults.set(vaultId, []);
    }
    const list = this.vaults.get(vaultId)!;

    // Idempotency check: don't store duplicate envelopes with same cursor and deviceId
    const exists = list.some((e) => e.cursor === envelope.cursor && e.deviceId === envelope.deviceId);
    if (!exists) {
      list.push(envelope);
    }

    return { success: true, cursor: envelope.cursor };
  }

  async pull(vaultId: string, sinceCursor?: string): Promise<SyncPullResult> {
    const list = this.vaults.get(vaultId) || [];
    if (!sinceCursor) {
      const latest = list.length > 0 ? list[list.length - 1].cursor : '';
      return { success: true, envelopes: [...list], latestCursor: latest };
    }

    const filtered = list.filter((e) => e.cursor > sinceCursor);
    const latest = filtered.length > 0 ? filtered[filtered.length - 1].cursor : sinceCursor;
    return { success: true, envelopes: filtered, latestCursor: latest };
  }

  clear(): void {
    this.vaults.clear();
  }
}
