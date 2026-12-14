/**
 * Web Crypto Service for secure local password hashing and AES-GCM data backup encryption.
 * Runs completely client-side/offline with pure-TS fallback for non-HTTPS LAN origins.
 */

import {
  hasSubtleCrypto,
  pbkdf2HmacSha256,
  aes256GcmEncrypt,
  aes256GcmDecrypt,
} from '../utils/cryptoPolyfill';

// Generate random cryptographic salt
export function generateSalt(length = 16): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Convert hex string to Uint8Array
function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes;
}

// Convert ArrayBuffer to hex string
function bytesToHex(buffer: ArrayBuffer | Uint8Array): string {
  const arr = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hash password with PBKDF2 (SHA-256, 100,000 iterations)
 */
export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = hexToBytes(saltHex);

  if (!hasSubtleCrypto()) {
    const derived = pbkdf2HmacSha256(enc.encode(password), salt, 100000, 32);
    return bytesToHex(derived);
  }

  const passwordKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    passwordKey,
    256
  );

  return bytesToHex(derivedBits);
}

export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

/**
 * Verify a password attempt against stored hash and salt
 */
export async function verifyPassword(
  attempt: string,
  storedHash: string,
  saltHex: string
): Promise<boolean> {
  if (!storedHash || !saltHex) return false;
  const computedHash = await hashPassword(attempt, saltHex);
  return constantTimeEqual(computedHash, storedHash);
}

/**
 * Encrypt a string (like full JSON database export) with a user passphrase using AES-GCM
 */
export async function encryptData(plainText: string, passphrase: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  let cipherHex: string;

  if (!hasSubtleCrypto()) {
    const rawKey = pbkdf2HmacSha256(enc.encode(passphrase), salt, 100000, 32);
    const encryptedBytes = aes256GcmEncrypt(rawKey, iv, enc.encode(plainText));
    cipherHex = bytesToHex(encryptedBytes);
  } else {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt as unknown as BufferSource,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );

    const encryptedContent = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      enc.encode(plainText)
    );
    cipherHex = bytesToHex(encryptedContent);
  }

  // Bundle salt, iv, and ciphertext as envelope
  const payload = {
    version: '1.0',
    algorithm: 'AES-GCM-256',
    salt: bytesToHex(salt),
    iv: bytesToHex(iv),
    ciphertext: cipherHex,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Decrypt an AES-GCM encrypted backup string using the user passphrase
 */
export async function decryptData(encryptedEnvelopeJson: string, passphrase: string): Promise<string> {
  const payload = JSON.parse(encryptedEnvelopeJson);
  if (!payload.salt || !payload.iv || !payload.ciphertext) {
    throw new Error('Invalid encrypted backup file format.');
  }

  const salt = hexToBytes(payload.salt);
  const iv = hexToBytes(payload.iv);
  const ciphertext = hexToBytes(payload.ciphertext);
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  if (!hasSubtleCrypto()) {
    const rawKey = pbkdf2HmacSha256(enc.encode(passphrase), salt, 100000, 32);
    const decryptedBytes = aes256GcmDecrypt(rawKey, iv, ciphertext);
    return dec.decode(decryptedBytes);
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  const decryptedBytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    ciphertext as unknown as BufferSource
  );

  return dec.decode(decryptedBytes);
}
