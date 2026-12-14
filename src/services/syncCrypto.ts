/**
 * WebCrypto AES-256-GCM Sync Encryption Service
 * End-to-end zero-knowledge encryption: keys are derived purely on-device
 * and are NEVER transmitted to or stored on any server.
 * Compresses payloads with gzip (when supported) to cut cloud bandwidth & stay within free-tier caps.
 * Automatically falls back to pure-TS PBKDF2/AES-GCM on non-HTTPS LAN origins.
 */

import type { DecryptedChangeBatch, EncryptedSyncEnvelope } from '../types';
import {
  hasSubtleCrypto,
  sha256,
  pbkdf2HmacSha256,
  aes256GcmEncrypt,
  aes256GcmDecrypt,
} from '../utils/cryptoPolyfill';

export type SyncCryptoKey = CryptoKey | Uint8Array;

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes;
}

function bytesToHex(buffer: ArrayBuffer | Uint8Array): string {
  const arr = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function readAllStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function transformStreamBytes(
  transform: CompressionStream | DecompressionStream,
  input: Uint8Array
): Promise<Uint8Array> {
  const writer = transform.writable.getWriter();
  const writeAndClose = (async () => {
    try {
      await writer.write(input as unknown as BufferSource);
      await writer.close();
    } catch (err) {
      await writer.abort(err).catch(() => {});
      throw err;
    }
  })();
  // Always drain readable concurrently with writable so Chromium CompressionStream never backpressure-deadlocks.
  const [output] = await Promise.all([readAllStreamBytes(transform.readable), writeAndClose]);
  return output;
}

async function tryGzipCompress(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || bytes.byteLength < 256) {
    return null;
  }
  try {
    const compressed = await transformStreamBytes(new CompressionStream('gzip'), bytes);
    return compressed.byteLength < bytes.byteLength ? compressed : null;
  } catch {
    return null;
  }
}

async function gzipDecompress(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support gzip sync decompression. Please update your browser.');
  }
  return transformStreamBytes(new DecompressionStream('gzip'), bytes);
}

/**
 * Derives an AES-GCM-256 key from a pairing secret and salt using PBKDF2 (100,000 iterations).
 */
export async function deriveSyncKey(secret: string, saltHex: string): Promise<SyncCryptoKey> {
  const enc = new TextEncoder();
  const salt = hexToBytes(saltHex);

  if (!hasSubtleCrypto()) {
    return pbkdf2HmacSha256(enc.encode(secret), salt, 100000, 32);
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Generates a SHA-256 fingerprint of the pairing secret to verify matching keys locally.
 */
export async function hashSyncSecret(secret: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(secret);
  if (!hasSubtleCrypto()) {
    return bytesToHex(sha256(data));
  }
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(hashBuffer);
}

/**
 * Derives a relay access token from the shared vault secret and vaultId without revealing
 * the encryption key or secret to the relay server.
 */
export async function deriveRelayAuthToken(vaultId: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`pf-relay-auth-v1:${vaultId}:${secret}`);
  if (!hasSubtleCrypto()) {
    return bytesToHex(sha256(data));
  }
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(hashBuffer);
}

/**
 * Encrypts a change batch with AES-256-GCM (using gzip pre-compression when beneficial).
 */
export async function encryptChangeBatch(
  batch: DecryptedChangeBatch,
  key: SyncCryptoKey,
  saltHex: string,
  vaultId: string,
  deviceId: string
): Promise<EncryptedSyncEnvelope> {
  const enc = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const rawPlaintext = enc.encode(JSON.stringify(batch));
  const compressed = await tryGzipCompress(rawPlaintext);
  const plaintext = compressed || rawPlaintext;
  const encoding: 'json' | 'gzip+json' = compressed ? 'gzip+json' : 'json';

  let ciphertextHex: string;
  if (key instanceof Uint8Array) {
    const encrypted = aes256GcmEncrypt(key, iv, plaintext);
    ciphertextHex = bytesToHex(encrypted);
  } else {
    const ciphertextBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      plaintext as unknown as BufferSource
    );
    ciphertextHex = bytesToHex(ciphertextBuffer);
  }

  return {
    version: '1.0',
    vaultId,
    iv: bytesToHex(iv),
    salt: saltHex,
    ciphertext: ciphertextHex,
    cursor: batch.cursor,
    deviceId,
    encoding,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Decrypts an AES-256-GCM sync envelope (transparently decompressing gzip+json batches).
 */
export async function decryptChangeBatch(
  envelope: EncryptedSyncEnvelope,
  key: SyncCryptoKey
): Promise<DecryptedChangeBatch> {
  const dec = new TextDecoder();
  const iv = hexToBytes(envelope.iv);
  const ciphertext = hexToBytes(envelope.ciphertext);

  let decryptedBytes: Uint8Array;
  if (key instanceof Uint8Array) {
    decryptedBytes = aes256GcmDecrypt(key, iv, ciphertext);
  } else {
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ciphertext as unknown as BufferSource
    );
    decryptedBytes = new Uint8Array(decryptedBuffer);
  }

  const isGzip =
    envelope.encoding === 'gzip+json' ||
    (decryptedBytes.byteLength >= 2 && decryptedBytes[0] === 0x1f && decryptedBytes[1] === 0x8b);

  const jsonBytes = isGzip ? await gzipDecompress(decryptedBytes) : decryptedBytes;
  const jsonStr = dec.decode(jsonBytes);
  return JSON.parse(jsonStr) as DecryptedChangeBatch;
}

export interface EncryptedSyncFileContainer {
  format: 'PFSYNC_V1';
  exportedAt: string;
  envelope: EncryptedSyncEnvelope;
}

/**
 * Serializes an encrypted envelope into a zero-server `.pfsync` transfer file.
 */
export function serializeEncryptedSyncFile(envelope: EncryptedSyncEnvelope): string {
  const container: EncryptedSyncFileContainer = {
    format: 'PFSYNC_V1',
    exportedAt: new Date().toISOString(),
    envelope,
  };
  return JSON.stringify(container, null, 2);
}

/**
 * Parses and validates a zero-server `.pfsync` transfer file.
 */
export function parseEncryptedSyncFile(rawText: string): EncryptedSyncEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid .pfsync file: malformed JSON.');
  }

  const container = parsed as Partial<EncryptedSyncFileContainer>;
  const env = (container?.format === 'PFSYNC_V1' ? container.envelope : parsed) as Partial<EncryptedSyncEnvelope> | undefined;

  if (
    !env ||
    typeof env.vaultId !== 'string' ||
    typeof env.iv !== 'string' ||
    typeof env.salt !== 'string' ||
    typeof env.ciphertext !== 'string' ||
    typeof env.cursor !== 'string'
  ) {
    throw new Error('Invalid .pfsync file: missing encrypted envelope fields.');
  }

  return env as EncryptedSyncEnvelope;
}
