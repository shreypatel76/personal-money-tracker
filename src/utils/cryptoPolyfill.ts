/**
 * Cryptographic Polyfill & Non-Secure Context Fallback
 *
 * When the app is loaded over plain HTTP on a local Wi-Fi IP (e.g. http://192.168.1.x:3000),
 * browsers disable window.crypto.subtle and crypto.randomUUID because the origin is not HTTPS or localhost.
 *
 * This module provides:
 * 1. An RFC-4122 v4 crypto.randomUUID polyfill powered by crypto.getRandomValues.
 * 2. Bit-exact pure TypeScript implementations of SHA-256, PBKDF2-HMAC-SHA256, and AES-256-GCM
 *    that interoperate identically with WebCrypto crypto.subtle.
 */

export function ensureCryptoRandomUUID(): void {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID !== 'function' && typeof crypto.getRandomValues === 'function') {
    try {
      (crypto as unknown as { randomUUID: () => string }).randomUUID = () => {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
        bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant RFC 4122
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      };
    } catch {
      // Ignore if crypto object is frozen
    }
  }
}

// Execute immediately on module load
ensureCryptoRandomUUID();

export function hasSubtleCrypto(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined';
}

// ═══════════════════════════════════════════════════════════════════════════
// Pure TypeScript SHA-256 & HMAC-SHA256 & PBKDF2 (FIPS 180-4 / RFC 2898)
// ═══════════════════════════════════════════════════════════════════════════

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(data: Uint8Array): Uint8Array {
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

  const len = data.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data, 0);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false); outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false); outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false); outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false); outView.setUint32(28, h7, false);
  return out;
}

function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const k = key.length > 64 ? sha256(key) : key;
  const oPad = new Uint8Array(64 + 32);
  const iPad = new Uint8Array(64 + message.length);
  oPad.fill(0x5c, 0, 64);
  iPad.fill(0x36, 0, 64);
  for (let i = 0; i < k.length; i++) {
    oPad[i] ^= k[i];
    iPad[i] ^= k[i];
  }
  iPad.set(message, 64);
  oPad.set(sha256(iPad), 64);
  return sha256(oPad);
}

export function pbkdf2HmacSha256(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  dkLen: number
): Uint8Array {
  const blocks = Math.ceil(dkLen / 32);
  const derived = new Uint8Array(blocks * 32);
  const blockInput = new Uint8Array(salt.length + 4);
  blockInput.set(salt, 0);

  for (let i = 1; i <= blocks; i++) {
    blockInput[salt.length] = (i >>> 24) & 0xff;
    blockInput[salt.length + 1] = (i >>> 16) & 0xff;
    blockInput[salt.length + 2] = (i >>> 8) & 0xff;
    blockInput[salt.length + 3] = i & 0xff;

    let u = hmacSha256(password, blockInput);
    const t = new Uint8Array(u);
    for (let j = 1; j < iterations; j++) {
      u = hmacSha256(password, u);
      for (let k = 0; k < 32; k++) {
        t[k] ^= u[k];
      }
    }
    derived.set(t, (i - 1) * 32);
  }

  return derived.slice(0, dkLen);
}

// ═══════════════════════════════════════════════════════════════════════════
// Pure TypeScript AES-256-GCM (FIPS 197 + NIST SP 800-38D)
// ═══════════════════════════════════════════════════════════════════════════

const SBOX = new Uint8Array([
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]);

const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40];

function aes256ExpandKey(key: Uint8Array): Uint8Array {
  const rk = new Uint8Array(240); // 15 round keys * 16 bytes
  rk.set(key, 0);
  let bytesGen = 32;
  let rconIdx = 0;

  while (bytesGen < 240) {
    let t0 = rk[bytesGen - 4];
    let t1 = rk[bytesGen - 3];
    let t2 = rk[bytesGen - 2];
    let t3 = rk[bytesGen - 1];

    if (bytesGen % 32 === 0) {
      const tmp = SBOX[t0];
      t0 = SBOX[t1] ^ RCON[rconIdx++];
      t1 = SBOX[t2];
      t2 = SBOX[t3];
      t3 = tmp;
    } else if (bytesGen % 32 === 16) {
      t0 = SBOX[t0];
      t1 = SBOX[t1];
      t2 = SBOX[t2];
      t3 = SBOX[t3];
    }

    rk[bytesGen] = rk[bytesGen - 32] ^ t0;
    rk[bytesGen + 1] = rk[bytesGen - 31] ^ t1;
    rk[bytesGen + 2] = rk[bytesGen - 30] ^ t2;
    rk[bytesGen + 3] = rk[bytesGen - 29] ^ t3;
    bytesGen += 4;
  }
  return rk;
}

function xtime(a: number): number {
  return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff;
}

function aes256EncryptBlock(rk: Uint8Array, input: Uint8Array): Uint8Array {
  const s = new Uint8Array(input);
  for (let i = 0; i < 16; i++) s[i] ^= rk[i];

  for (let round = 1; round <= 14; round++) {
    // SubBytes + ShiftRows
    const t = new Uint8Array(16);
    t[0] = SBOX[s[0]];   t[4] = SBOX[s[4]];   t[8]  = SBOX[s[8]];   t[12] = SBOX[s[12]];
    t[1] = SBOX[s[5]];   t[5] = SBOX[s[9]];   t[9]  = SBOX[s[13]];  t[13] = SBOX[s[1]];
    t[2] = SBOX[s[10]];  t[6] = SBOX[s[14]];  t[10] = SBOX[s[2]];   t[14] = SBOX[s[6]];
    t[3] = SBOX[s[15]];  t[7] = SBOX[s[3]];   t[11] = SBOX[s[7]];   t[15] = SBOX[s[11]];

    if (round < 14) {
      // MixColumns
      for (let c = 0; c < 4; c++) {
        const idx = c * 4;
        const a0 = t[idx], a1 = t[idx + 1], a2 = t[idx + 2], a3 = t[idx + 3];
        const xorAll = a0 ^ a1 ^ a2 ^ a3;
        s[idx]     = a0 ^ xorAll ^ xtime(a0 ^ a1);
        s[idx + 1] = a1 ^ xorAll ^ xtime(a1 ^ a2);
        s[idx + 2] = a2 ^ xorAll ^ xtime(a2 ^ a3);
        s[idx + 3] = a3 ^ xorAll ^ xtime(a3 ^ a0);
      }
    } else {
      s.set(t);
    }

    const rkOff = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[rkOff + i];
  }
  return s;
}

function gfMult128(X: Uint8Array, Y: Uint8Array): Uint8Array {
  const Z = new Uint8Array(16);
  const V = new Uint8Array(Y);

  for (let i = 0; i < 128; i++) {
    if ((X[i >> 3] & (0x80 >> (i & 7))) !== 0) {
      for (let k = 0; k < 16; k++) Z[k] ^= V[k];
    }
    const lsb = V[15] & 1;
    for (let k = 15; k > 0; k--) {
      V[k] = (V[k] >>> 1) | ((V[k - 1] & 1) << 7);
    }
    V[0] >>>= 1;
    if (lsb === 1) V[0] ^= 0xe1;
  }
  return Z;
}

function ghash(H: Uint8Array, data: Uint8Array): Uint8Array {
  let y: Uint8Array = new Uint8Array(16);
  const padLen = Math.ceil(data.length / 16) * 16;
  for (let offset = 0; offset < padLen; offset += 16) {
    for (let k = 0; k < 16; k++) {
      y[k] ^= offset + k < data.length ? data[offset + k] : 0;
    }
    y = gfMult128(y, H);
  }
  // Length block: 64-bit len(AAD)=0 || 64-bit len(C) in bits
  const lenBlock = new Uint8Array(16);
  const view = new DataView(lenBlock.buffer);
  const bitLen = data.length * 8;
  view.setUint32(8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(12, bitLen >>> 0, false);
  for (let k = 0; k < 16; k++) y[k] ^= lenBlock[k];
  return gfMult128(y, H);
}

function gctr(rk: Uint8Array, icb: Uint8Array, input: Uint8Array): Uint8Array {
  if (input.length === 0) return new Uint8Array(0);
  const cb = new Uint8Array(icb);
  const out = new Uint8Array(input.length);
  const view = new DataView(cb.buffer);

  for (let offset = 0; offset < input.length; offset += 16) {
    const keystream = aes256EncryptBlock(rk, cb);
    const blockSize = Math.min(16, input.length - offset);
    for (let k = 0; k < blockSize; k++) {
      out[offset + k] = input[offset + k] ^ keystream[k];
    }
    // Increment rightmost 32 bits
    view.setUint32(12, (view.getUint32(12, false) + 1) >>> 0, false);
  }
  return out;
}

export function aes256GcmEncrypt(keyBytes: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Uint8Array {
  const rk = aes256ExpandKey(keyBytes);
  const H = aes256EncryptBlock(rk, new Uint8Array(16));

  const j0 = new Uint8Array(16);
  j0.set(iv, 0);
  j0[15] = 1;

  const icb = new Uint8Array(j0);
  icb[15] = 2; // inc_32(J0)

  const ciphertext = gctr(rk, icb, plaintext);
  const s = ghash(H, ciphertext);
  const tag = gctr(rk, j0, s);

  const combined = new Uint8Array(ciphertext.length + 16);
  combined.set(ciphertext, 0);
  combined.set(tag, ciphertext.length);
  return combined;
}

export function aes256GcmDecrypt(keyBytes: Uint8Array, iv: Uint8Array, combined: Uint8Array): Uint8Array {
  if (combined.length < 16) {
    throw new Error('Ciphertext too short for AES-GCM authentication tag');
  }
  const rk = aes256ExpandKey(keyBytes);
  const H = aes256EncryptBlock(rk, new Uint8Array(16));

  const ciphertext = combined.slice(0, combined.length - 16);
  const providedTag = combined.slice(combined.length - 16);

  const j0 = new Uint8Array(16);
  j0.set(iv, 0);
  j0[15] = 1;

  const s = ghash(H, ciphertext);
  const expectedTag = gctr(rk, j0, s);

  let diff = 0;
  for (let i = 0; i < 16; i++) {
    diff |= providedTag[i] ^ expectedTag[i];
  }
  if (diff !== 0) {
    throw new Error('AES-GCM authentication failed: invalid key or corrupted ciphertext');
  }

  const icb = new Uint8Array(j0);
  icb[15] = 2;
  return gctr(rk, icb, ciphertext);
}
