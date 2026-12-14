/**
 * Vault & QR Pairing Manager
 * Manages zero-knowledge vault creation, LAN IP auto-discovery,
 * compact QR payload encoding via URL fragments (#), offline PF1 tokens,
 * 12-word recovery mnemonics, and device authorization.
 */

import { db } from '../db';
import { getDeviceId, getDeviceName } from './device';
import { deriveSyncKey, hashSyncSecret } from './syncCrypto';
import { aes256GcmDecrypt, aes256GcmEncrypt } from '../utils/cryptoPolyfill';
import type { SyncVault, PairedDevice } from '../types';

const PLACEHOLDER_CLOUD_RELAY = 'https://personal-finance-sync.workers.dev';
const CUSTOM_RELAY_STORAGE_KEY = 'pf-custom-relay-url';
const CUSTOM_HOST_ORIGIN_KEY = 'pf-custom-pairing-origin';
const VAULT_SECRET_LEGACY_PREFIX = 'pf-vault-secret-';
const VAULT_SECRET_ENC_PREFIX = 'pf-vault-secret-enc-';
const VAULT_SECRET_PIN_ENC_PREFIX = 'pf-vault-secret-pin-enc-';
const VAULT_SECRET_SESSION_PREFIX = 'pf-vault-session-secret-';

// In-memory unlocked vault secret cache (cleared immediately on Lock / Logout)
const sessionVaultSecretCache = new Map<string, string>();

export function getSessionVaultSecret(userId: string): string | null {
  const inMem = sessionVaultSecretCache.get(userId);
  if (inMem) return inMem;

  if (typeof sessionStorage !== 'undefined') {
    try {
      const fromSess = sessionStorage.getItem(`${VAULT_SECRET_SESSION_PREFIX}${userId}`);
      if (fromSess) {
        sessionVaultSecretCache.set(userId, fromSess);
        return fromSess;
      }
    } catch {
      // sessionStorage unavailable
    }
  }

  return null;
}

export function setSessionVaultSecret(userId: string, secret: string): void {
  sessionVaultSecretCache.set(userId, secret);
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(`${VAULT_SECRET_SESSION_PREFIX}${userId}`, secret);
    } catch {
      // ignore storage quota
    }
  }
}

export function clearSessionVaultSecret(userId?: string): void {
  if (userId) {
    sessionVaultSecretCache.delete(userId);
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(`${VAULT_SECRET_SESSION_PREFIX}${userId}`);
      } catch {}
    }
    return;
  }

  sessionVaultSecretCache.clear();
  if (typeof sessionStorage !== 'undefined') {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(VAULT_SECRET_SESSION_PREFIX)) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => sessionStorage.removeItem(k));
    } catch {}
  }
}

export function clearEncryptedVaultSecret(userId: string): void {
  clearSessionVaultSecret(userId);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(`${VAULT_SECRET_ENC_PREFIX}${userId}`);
      localStorage.removeItem(`${VAULT_SECRET_PIN_ENC_PREFIX}${userId}`);
      localStorage.removeItem(`${VAULT_SECRET_LEGACY_PREFIX}${userId}`);
    } catch {}
  }
}

/**
 * Encrypts the sync vault secret at rest in localStorage using the user's passphrase
 * and removes any legacy plaintext copy.
 */
export async function persistEncryptedVaultSecret(
  userId: string,
  secret: string,
  passphrase: string,
  quickPin?: string | null
): Promise<void> {
  setSessionVaultSecret(userId, secret);
  if (typeof localStorage === 'undefined' || !passphrase || passphrase.trim().length < 4) return;

  try {
    const wrapped = await wrapPairingSecret(secret, passphrase.trim(), `local:${userId}`);
    localStorage.setItem(`${VAULT_SECRET_ENC_PREFIX}${userId}`, wrapped);
    localStorage.removeItem(`${VAULT_SECRET_LEGACY_PREFIX}${userId}`);

    if (quickPin && quickPin.trim().length >= 4) {
      const pinWrapped = await wrapPairingSecret(secret, quickPin.trim(), `pin:${userId}`);
      localStorage.setItem(`${VAULT_SECRET_PIN_ENC_PREFIX}${userId}`, pinWrapped);
    }
  } catch {
    // Best-effort encryption at rest
  }
}

export async function persistQuickPinEncryptedSecret(userId: string, pin: string | null): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!pin) {
      localStorage.removeItem(`${VAULT_SECRET_PIN_ENC_PREFIX}${userId}`);
      return;
    }
    const secret = getSessionVaultSecret(userId);
    if (!secret || pin.trim().length < 4) return;
    const pinWrapped = await wrapPairingSecret(secret, pin.trim(), `pin:${userId}`);
    localStorage.setItem(`${VAULT_SECRET_PIN_ENC_PREFIX}${userId}`, pinWrapped);
  } catch {}
}

/**
 * Unwraps the encrypted sync vault secret upon login/unlock, or automatically
 * migrates any legacy plaintext secret into passphrase-wrapped storage.
 */
export async function unlockEncryptedVaultSecret(userId: string, credential: string): Promise<string | null> {
  const existing = getSessionVaultSecret(userId);
  if (typeof localStorage === 'undefined' || !credential || credential.trim().length < 4) {
    return existing;
  }

  try {
    const enc = localStorage.getItem(`${VAULT_SECRET_ENC_PREFIX}${userId}`);
    if (enc) {
      try {
        const unwrapped = await unwrapPairingSecret(enc, credential.trim(), `local:${userId}`);
        setSessionVaultSecret(userId, unwrapped);
        return unwrapped;
      } catch {
        // Fall through to check Quick PIN wrapper
      }
    }

    const pinEnc = localStorage.getItem(`${VAULT_SECRET_PIN_ENC_PREFIX}${userId}`);
    if (pinEnc) {
      try {
        const unwrapped = await unwrapPairingSecret(pinEnc, credential.trim(), `pin:${userId}`);
        setSessionVaultSecret(userId, unwrapped);
        return unwrapped;
      } catch {
        // Fall through
      }
    }

    const legacy = localStorage.getItem(`${VAULT_SECRET_LEGACY_PREFIX}${userId}`);
    if (legacy) {
      await persistEncryptedVaultSecret(userId, legacy, credential.trim());
      return legacy;
    }

    if (existing && !enc) {
      await persistEncryptedVaultSecret(userId, existing, credential.trim());
    }
  } catch {}

  return existing;
}

export { PLACEHOLDER_CLOUD_RELAY };

const WORDLIST = [
  'alpha', 'anchor', 'apple', 'apron', 'arctic', 'arrow', 'atlas', 'autumn',
  'bacon', 'badge', 'banner', 'beacon', 'breeze', 'bridge', 'bronze', 'buffer',
  'cable', 'camera', 'candle', 'canyon', 'canvas', 'carpet', 'castle', 'cherry',
  'circle', 'cliff', 'cloud', 'clover', 'cobalt', 'copper', 'coral', 'crater',
  'crystal', 'delta', 'denim', 'desert', 'diamond', 'dolphin', 'dragon', 'drift',
  'eagle', 'earth', 'echo', 'ember', 'engine', 'falcon', 'feather', 'fender',
  'flame', 'forest', 'fossil', 'galaxy', 'garden', 'glacier', 'glider', 'golden',
  'granite', 'harbor', 'haven', 'hawk', 'helmet', 'horizon', 'island', 'jasper',
  'jungle', 'kayak', 'lagoon', 'lantern', 'laser', 'legacy', 'legend', 'lemon',
  'light', 'lion', 'lizard', 'lotus', 'lunar', 'magnet', 'mango', 'maple',
  'marble', 'meadow', 'meteor', 'mineral', 'mirror', 'monarch', 'mountain', 'nebula',
  'ninja', 'oasis', 'ocean', 'olive', 'onyx', 'opal', 'orbit', 'orchid',
  'oxygen', 'palace', 'panther', 'pebble', 'phoenix', 'planet', 'plasma', 'polar',
  'portal', 'prism', 'pyramid', 'quartz', 'radar', 'rainbow', 'ranger', 'raven',
  'rebel', 'ridge', 'river', 'rocket', 'ruby', 'safari', 'sailor', 'sapphire',
  'saturn', 'shadow', 'shield', 'signal', 'silver', 'solar', 'spark', 'summit'
];

export function isLoopbackHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '0.0.0.0';
}

export function isPrivateLanHostname(hostname: string): boolean {
  if (/^192\.168\.\d+\.\d+$/.test(hostname)) return true;
  if (/^10\.\d+\.\d+\.\d+$/.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(hostname)) return true;
  return false;
}

export function getSavedCustomOrigin(): string {
  try {
    return localStorage.getItem(CUSTOM_HOST_ORIGIN_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedCustomOrigin(origin: string): void {
  try {
    if (origin.trim()) {
      localStorage.setItem(CUSTOM_HOST_ORIGIN_KEY, origin.trim().replace(/\/+$/, ''));
    } else {
      localStorage.removeItem(CUSTOM_HOST_ORIGIN_KEY);
    }
  } catch {}
}

export function isDisallowedRelayHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (lower === '0.0.0.0' || lower === '::') return true;
  if (/^169\.254\.\d+\.\d+$/.test(lower)) return true; // Cloud/AWS/GCP metadata & link-local IPv4
  if (lower.startsWith('fe80:')) return true; // Link-local IPv6
  return false;
}

export function validateRelayUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  isLocalOrPrivate?: boolean;
  reason?: string;
} {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { valid: false, reason: 'Relay URL is empty.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid relay URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: `Unsupported protocol "${parsed.protocol}" for sync relay.` };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Relay URL cannot contain embedded credentials.' };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (isDisallowedRelayHostname(hostname)) {
    return { valid: false, reason: `Relay target "${hostname}" is blocked for security.` };
  }
  const isLocalOrPrivate =
    isLoopbackHostname(hostname) ||
    isPrivateLanHostname(hostname) ||
    hostname.endsWith('.local');

  if (parsed.protocol === 'http:' && !isLocalOrPrivate) {
    return {
      valid: false,
      reason: 'External sync relay URLs must use HTTPS (HTTP is allowed only on local LAN/localhost).',
    };
  }
  return {
    valid: true,
    normalizedUrl: `${parsed.origin}${parsed.pathname === '/' ? '' : parsed.pathname}`.replace(/\/+$/, ''),
    isLocalOrPrivate,
  };
}

export function getSavedCustomRelayUrl(): string {
  try {
    const raw = localStorage.getItem(CUSTOM_RELAY_STORAGE_KEY) || '';
    if (!raw) return '';
    const check = validateRelayUrl(raw);
    return check.valid && check.normalizedUrl ? check.normalizedUrl : '';
  } catch {
    return '';
  }
}

export function setSavedCustomRelayUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(CUSTOM_RELAY_STORAGE_KEY);
      return;
    }
    const check = validateRelayUrl(trimmed);
    if (!check.valid || !check.normalizedUrl) {
      throw new Error(check.reason || 'Invalid sync relay URL.');
    }
    localStorage.setItem(CUSTOM_RELAY_STORAGE_KEY, check.normalizedUrl);
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Relay') || err.message.includes('URL') || err.message.includes('HTTPS') || err.message.includes('protocol'))) {
      throw err;
    }
  }
}

export interface NetworkDiscoveryResult {
  ips: string[];
  details: { ip: string; name: string }[];
  port: number;
  protocol: 'http' | 'https';
  recommendedOrigins: string[];
  isLocalhost: boolean;
}

/**
 * Discovers real LAN IPv4 addresses when running on Vite dev/preview server
 * so QR codes generated on localhost:3000 point to the laptop's reachable Wi-Fi IP.
 */
export async function discoverNetworkOrigins(): Promise<NetworkDiscoveryResult> {
  const winLoc = typeof window !== 'undefined' ? window.location : null;
  const hostname = winLoc?.hostname || 'localhost';
  const currentPort = winLoc?.port ? Number(winLoc.port) : winLoc?.protocol === 'https:' ? 443 : 80;
  const isLocal = isLoopbackHostname(hostname);

  const emptyFallback: NetworkDiscoveryResult = {
    ips: isLocal ? [] : [hostname],
    details: [],
    port: currentPort || 3000,
    protocol: winLoc?.protocol === 'https:' ? 'https' : 'http',
    recommendedOrigins: isLocal || !winLoc ? [] : [winLoc.origin],
    isLocalhost: isLocal,
  };

  if (typeof fetch === 'undefined') return emptyFallback;

  // On public cloud deployments (e.g. Vercel HTTPS), skip local Wi-Fi probe to avoid 404 edge requests
  if (!isLocal && !isPrivateLanHostname(hostname)) {
    return emptyFallback;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch('/__pf_network_info', { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);

    if (!res.ok) return emptyFallback;
    const data = (await res.json()) as {
      ips?: string[];
      details?: { ip: string; name: string }[];
      port?: number;
      protocol?: 'http' | 'https';
    };

    const ips = Array.isArray(data.ips) ? data.ips : [];
    const port = data.port || currentPort || 3000;
    const protocol = data.protocol || (winLoc?.protocol === 'https:' ? 'https' : 'http');
    const portSuffix = (protocol === 'http' && port === 80) || (protocol === 'https' && port === 443) ? '' : `:${port}`;
    const recommendedOrigins = ips.map((ip) => `${protocol}://${ip}${portSuffix}`);

    return {
      ips,
      details: data.details || ips.map((ip) => ({ ip, name: 'Network' })),
      port,
      protocol,
      recommendedOrigins,
      isLocalhost: isLocal,
    };
  } catch {
    return emptyFallback;
  }
}

/**
 * Resolves the effective sync relay URL.
 * Prefers user-configured external relay; otherwise uses same-origin built-in relay
 * when on localhost/LAN/Cloudflare Pages Functions.
 */
export function resolveEffectiveRelayUrl(storedUrl?: string): string {
  const custom = getSavedCustomRelayUrl();
  if (custom) return custom;

  const envRelay =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SYNC_RELAY_URL;
  if (envRelay && envRelay.trim()) {
    return envRelay.trim().replace(/\/+$/, '');
  }

  if (storedUrl && storedUrl !== PLACEHOLDER_CLOUD_RELAY) {
    // If storedUrl pointed to localhost, replace dynamically with current origin if running on phone via LAN IP
    if (typeof window !== 'undefined') {
      try {
        const parsedStored = new URL(storedUrl);
        if (isLoopbackHostname(parsedStored.hostname) && !isLoopbackHostname(window.location.hostname)) {
          return window.location.origin;
        }
      } catch {}
    }
    return storedUrl;
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return PLACEHOLDER_CLOUD_RELAY;
}

/**
 * Generates a cryptographically random 6-digit One-Time Pairing PIN.
 * Never deterministic and never reused across pairing sessions.
 */
export function generateOneTimePairingPin(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

/**
 * Wraps the vault master secret using AES-256-GCM keyed from an ephemeral One-Time PIN.
 * Ensures scanning a QR code or intercepting a PF2 token alone reveals nothing.
 */
export async function wrapPairingSecret(
  secret: string,
  pairingPasswordOrPin: string,
  vaultId: string
): Promise<string> {
  const cleanCode = pairingPasswordOrPin.trim();
  if (cleanCode.length < 4) {
    throw new Error('Pairing password or PIN must be at least 4 characters.');
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(8));
  const saltHex = bytesToHex(saltBytes);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveSyncKey(`PF2-PAIR:${vaultId}:${cleanCode}`, saltHex);
  const plaintext = new TextEncoder().encode(secret);

  let encrypted: Uint8Array;
  if (key instanceof Uint8Array) {
    encrypted = aes256GcmEncrypt(key, iv, plaintext);
  } else {
    const buf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      plaintext
    );
    encrypted = new Uint8Array(buf);
  }

  const packed = new Uint8Array(saltBytes.length + iv.length + encrypted.length);
  packed.set(saltBytes, 0);
  packed.set(iv, saltBytes.length);
  packed.set(encrypted, saltBytes.length + iv.length);
  return bytesToBase64Url(packed);
}

/**
 * Unwraps an AES-256-GCM protected pairing secret using the user-entered One-Time PIN.
 */
export async function unwrapPairingSecret(
  wrappedBase64Url: string,
  pairingPasswordOrPin: string,
  vaultId: string
): Promise<string> {
  const cleanCode = pairingPasswordOrPin.trim();
  if (cleanCode.length < 4) {
    throw new Error('Please enter the Pairing Password / PIN from your primary device (minimum 4 characters).');
  }

  let packed: Uint8Array;
  try {
    packed = base64UrlToBytes(wrappedBase64Url);
  } catch {
    throw new Error('Corrupted pairing payload.');
  }

  if (packed.length <= 20 + 16) {
    throw new Error('Invalid protected pairing payload.');
  }

  const saltBytes = packed.slice(0, 8);
  const iv = packed.slice(8, 20);
  const combined = packed.slice(20);
  const key = await deriveSyncKey(`PF2-PAIR:${vaultId}:${cleanCode}`, bytesToHex(saltBytes));

  try {
    let decryptedBytes: Uint8Array;
    if (key instanceof Uint8Array) {
      decryptedBytes = aes256GcmDecrypt(key, iv, combined);
    } else {
      const buf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as unknown as BufferSource },
        key,
        combined as unknown as BufferSource
      );
      decryptedBytes = new Uint8Array(buf);
    }
    return new TextDecoder().decode(decryptedBytes);
  } catch {
    throw new Error('Incorrect One-Time Pairing PIN. Verify the code shown on your primary device.');
  }
}

/**
 * Generates a 12-word human-readable recovery mnemonic phrase from the vault secret.
 */
export function secretToMnemonic(secret: string): string {
  const bytes = base64UrlToBytes(secret);
  const words: string[] = [];
  for (let i = 0; i < 12; i++) {
    const idx = ((bytes[i * 2] || 0) * 256 + (bytes[i * 2 + 1] || 0)) % WORDLIST.length;
    words.push(WORDLIST[idx]);
  }
  return words.join(' ');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/-/g, '');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function uuidToCompact(uuid: string): string {
  const clean = uuid.replace(/-/g, '');
  if (clean.length !== 32) return uuid;
  return bytesToBase64Url(hexToBytes(clean));
}

function compactToUuid(compact: string): string {
  if (compact.includes('-') && compact.length === 36) return compact;
  try {
    const hex = bytesToHex(base64UrlToBytes(compact));
    if (hex.length !== 32) return compact;
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch {
    return compact;
  }
}

/**
 * Gets or initializes the user's sync vault.
 */
export async function getOrCreateUserVault(
  userId: string,
  remoteUrl?: string
): Promise<{ vault: SyncVault; secret: string }> {
  let vault = await db.syncVaults.where('userId').equals(userId).first();
  let secret = getSessionVaultSecret(userId);

  if (vault && secret) {
    const resolvedUrl = resolveEffectiveRelayUrl(remoteUrl || vault.remoteUrl);
    if (resolvedUrl !== vault.remoteUrl) {
      vault = { ...vault, remoteUrl: resolvedUrl };
      await db.syncVaults.put(vault);
    }
    return { vault, secret };
  }

  const vaultId = crypto.randomUUID();
  const secretBytes = crypto.getRandomValues(new Uint8Array(32));
  secret = bytesToBase64Url(secretBytes);
  setSessionVaultSecret(userId, secret);

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = bytesToHex(saltBytes);

  const syncKeyHash = await hashSyncSecret(secret);
  const currentDevice: PairedDevice = {
    deviceId: getDeviceId(),
    name: `${getDeviceName()} (Primary)`,
    pairedAt: new Date().toISOString(),
    isCurrent: true,
  };

  vault = {
    vaultId,
    userId,
    syncKeyHash,
    salt,
    remoteUrl: resolveEffectiveRelayUrl(remoteUrl),
    createdAt: new Date().toISOString(),
    pairedDevices: [currentDevice],
  };

  await db.syncVaults.put(vault);
  return { vault, secret };
}

/**
 * Generates an end-to-end encrypted QR pairing URL (`#p=2`) whose vault key
 * is AES-256-GCM wrapped under an ephemeral 6-digit One-Time Pairing PIN.
 * Neither the PIN nor the unencrypted master secret is embedded in the QR payload.
 */
export async function generateProtectedPairingUrl(params: {
  vault: SyncVault;
  secret: string;
  userName: string;
  oneTimePin: string;
  originOverride?: string;
}): Promise<string> {
  const { vault, secret, userName, oneTimePin, originOverride } = params;
  const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const origin = (originOverride || getSavedCustomOrigin() || fallbackOrigin).replace(/\/+$/, '');

  const wrappedSecret = await wrapPairingSecret(secret, oneTimePin, vault.vaultId);

  const searchParams = new URLSearchParams();
  const expMinutes = Math.floor((Date.now() + 10 * 60 * 1000) / 60000).toString(36);

  searchParams.set('p', '2');
  searchParams.set('v', uuidToCompact(vault.vaultId));
  searchParams.set('wk', wrappedSecret);
  searchParams.set('s', bytesToBase64Url(hexToBytes(vault.salt)));
  searchParams.set('e', expMinutes);

  const cleanUser = userName.trim().slice(0, 24);
  if (cleanUser) {
    searchParams.set('u', cleanUser);
  }

  const effectiveRelay = resolveEffectiveRelayUrl(vault.remoteUrl);
  const normalizedRelay = effectiveRelay.replace(/\/+$/, '');
  if (
    normalizedRelay &&
    normalizedRelay !== PLACEHOLDER_CLOUD_RELAY &&
    normalizedRelay !== origin &&
    !normalizedRelay.includes('localhost') &&
    !normalizedRelay.includes('127.0.0.1')
  ) {
    searchParams.set('r', normalizedRelay);
  }

  return `${origin}/#${searchParams.toString()}`;
}

/**
 * Generates an offline-portable PIN-protected Manual Pairing Code (PF2:...).
 */
export async function generateProtectedManualCode(params: {
  vault: SyncVault;
  secret: string;
  userName: string;
  oneTimePin: string;
  originOverride?: string;
}): Promise<string> {
  const url = await generateProtectedPairingUrl(params);
  const hashPart = url.split('#')[1] || '';
  const relayOrigin = (
    params.originOverride ||
    getSavedCustomOrigin() ||
    resolveEffectiveRelayUrl(params.vault.remoteUrl)
  ).replace(/\/+$/, '');
  const sp = new URLSearchParams(hashPart);
  if (relayOrigin && !sp.has('r')) {
    sp.set('r', relayOrigin);
  }
  const encoded = bytesToBase64Url(new TextEncoder().encode(sp.toString()));
  return `PF2:${encoded}`;
}

export interface ParsedPairingPayload {
  vaultId: string;
  secret: string;
  wrappedSecret?: string;
  requiresPin: boolean;
  isLegacyInsecure?: boolean;
  salt: string;
  remoteUrl: string;
  userName: string;
  isExpired?: boolean;
  isExternalRelay?: boolean;
  rejectedRelayUrl?: string;
}

/**
 * Parses encrypted pairing URL fragments (#p=2&...) OR PF2:... manual tokens.
 * Rejects/flags legacy unencrypted links without ever computing or exposing secret PINs.
 */
export function parsePairingFragment(input: string): ParsedPairingPayload | null {
  if (!input || !input.trim()) return null;

  const trimmed = input.trim();

  try {
    // Case 1: Encrypted Manual Token "PF2:<base64url>" or legacy "PF1:<base64url>"
    if (trimmed.startsWith('PF2:') || trimmed.startsWith('PF1:')) {
      const decoded = new TextDecoder().decode(base64UrlToBytes(trimmed.slice(4)));
      return parseQueryStringPayload(decoded);
    }

    // Case 2: Full URL pasted (e.g. "http://192.168.1.5:3000/#p=2&...")
    if (/^https?:\/\//i.test(trimmed)) {
      const hashIdx = trimmed.indexOf('#');
      if (hashIdx === -1) return null;
      let pastedOrigin: string | undefined;
      try {
        const parsedUrl = new URL(trimmed);
        if (!isLoopbackHostname(parsedUrl.hostname)) {
          pastedOrigin = parsedUrl.origin;
        }
      } catch {
        // ignore URL parse error
      }
      return parsePairingFragmentWithOrigin(trimmed.slice(hashIdx), pastedOrigin);
    }

    return parsePairingFragmentWithOrigin(trimmed);
  } catch {
    return null;
  }
}

function parsePairingFragmentWithOrigin(
  fragment: string,
  defaultOrigin?: string
): ParsedPairingPayload | null {
  if (fragment.startsWith('#p=')) {
    return parseQueryStringPayload(fragment.slice(1), defaultOrigin);
  }
  if (fragment.startsWith('#pair?')) {
    return parseQueryStringPayload(fragment.slice('#pair?'.length), defaultOrigin);
  }
  if (fragment.startsWith('p=')) {
    return parseQueryStringPayload(fragment, defaultOrigin);
  }
  return null;
}

function parseQueryStringPayload(query: string, defaultOrigin?: string): ParsedPairingPayload | null {
  const params = new URLSearchParams(query);
  const protocolVersion = params.get('p');
  const rawVault = params.get('v');
  const wrappedSecret = params.get('wk') || undefined;
  const legacyPlainSecret = params.get('k') || '';
  const rawSalt = params.get('s');

  if (!rawVault || !rawSalt || (!wrappedSecret && !legacyPlainSecret)) return null;

  const vaultId = compactToUuid(rawVault);
  const salt = rawSalt.length === 32 && /^[0-9a-f]+$/i.test(rawSalt)
    ? rawSalt
    : bytesToHex(base64UrlToBytes(rawSalt));

  const fallbackOrigin =
    defaultOrigin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : PLACEHOLDER_CLOUD_RELAY);

  const rawRelayParam = params.get('r');
  let remoteUrl = fallbackOrigin;
  let rejectedRelayUrl: string | undefined;
  let isExternalRelay = false;

  if (rawRelayParam && rawRelayParam.trim()) {
    const relayCheck = validateRelayUrl(rawRelayParam);
    if (relayCheck.valid && relayCheck.normalizedUrl) {
      remoteUrl = relayCheck.normalizedUrl;
    } else {
      rejectedRelayUrl = rawRelayParam.trim();
    }
  }

  try {
    const currentOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    const parsedRemote = new URL(remoteUrl);
    const sameAsCurrentOrigin = Boolean(currentOrigin && parsedRemote.origin === currentOrigin);
    if (!sameAsCurrentOrigin && !isLoopbackHostname(parsedRemote.hostname) && !isPrivateLanHostname(parsedRemote.hostname)) {
      isExternalRelay = true;
    }
  } catch {
    // ignore URL comparison errors
  }

  const userName = params.get('u') || 'Personal Finance User';

  // Check expiration (supports compact base36 minutes `e` and legacy ms timestamp `exp`)
  let isExpired = false;
  const compactExp = params.get('e');
  const legacyExp = params.get('exp');
  if (compactExp) {
    const expMs = parseInt(compactExp, 36) * 60000;
    isExpired = Date.now() > expMs;
  } else if (legacyExp) {
    isExpired = Date.now() > Number(legacyExp);
  }

  if (protocolVersion === '2' && wrappedSecret) {
    return {
      vaultId,
      secret: '',
      wrappedSecret,
      requiresPin: true,
      isLegacyInsecure: false,
      salt,
      remoteUrl,
      userName,
      isExpired,
      isExternalRelay,
      rejectedRelayUrl,
    };
  }

  return {
    vaultId,
    secret: legacyPlainSecret,
    requiresPin: false,
    isLegacyInsecure: true,
    salt,
    remoteUrl,
    userName,
    isExpired,
    isExternalRelay,
    rejectedRelayUrl,
  };
}

/**
 * Imports a paired vault payload onto the scanning device and registers it.
 */
export async function importPairedVault(
  userId: string,
  payload: ParsedPairingPayload,
  unwrappedSecretOverride?: string
): Promise<SyncVault> {
  const effectiveSecret = unwrappedSecretOverride || payload.secret;
  if (!effectiveSecret) {
    throw new Error('Decrypted vault secret is required before importing.');
  }

  setSessionVaultSecret(userId, effectiveSecret);

  const syncKeyHash = await hashSyncSecret(effectiveSecret);
  const currentDevice: PairedDevice = {
    deviceId: getDeviceId(),
    name: `${getDeviceName()} (Paired)`,
    pairedAt: new Date().toISOString(),
    isCurrent: true,
  };

  const resolvedRelay = resolveEffectiveRelayUrl(payload.remoteUrl);

  const existingSameVault = await db.syncVaults.get(payload.vaultId);
  const existingDevices =
    existingSameVault?.userId === userId && existingSameVault.pairedDevices
      ? existingSameVault.pairedDevices.filter((d) => d.deviceId !== currentDevice.deviceId)
      : [];

  // Ensure each user has strictly one active sync vault so getOrCreateUserVault resolves it reliably
  await db.syncVaults.where('userId').equals(userId).delete();

  const vault: SyncVault = {
    vaultId: payload.vaultId,
    userId,
    syncKeyHash,
    salt: payload.salt,
    remoteUrl: resolvedRelay,
    createdAt: new Date().toISOString(),
    pairedDevices: [currentDevice, ...existingDevices],
  };

  await db.syncVaults.put(vault);
  return vault;
}

/**
 * Revokes a paired device.
 */
export async function revokePairedDevice(vaultId: string, targetDeviceId: string): Promise<void> {
  const vault = await db.syncVaults.get(vaultId);
  if (!vault || !vault.pairedDevices) return;

  vault.pairedDevices = vault.pairedDevices.filter((d) => d.deviceId !== targetDeviceId);
  const revoked = new Set(vault.revokedDeviceIds || []);
  revoked.add(targetDeviceId);
  vault.revokedDeviceIds = Array.from(revoked);
  await db.syncVaults.put(vault);
}

/**
 * Re-keys the vault with a fresh random secret.
 */
export async function rekeyVault(vaultId: string, userId: string): Promise<string> {
  const vault = await db.syncVaults.get(vaultId);
  if (!vault) throw new Error('Vault not found');

  const newSecretBytes = crypto.getRandomValues(new Uint8Array(32));
  const newSecret = bytesToBase64Url(newSecretBytes);
  clearEncryptedVaultSecret(userId);
  setSessionVaultSecret(userId, newSecret);

  const newSaltBytes = crypto.getRandomValues(new Uint8Array(16));
  const newSalt = bytesToHex(newSaltBytes);

  vault.syncKeyHash = await hashSyncSecret(newSecret);
  vault.salt = newSalt;
  vault.lastSyncCursor = undefined;
  vault.lastPullCursor = undefined;
  vault.revokedDeviceIds = undefined;
  await db.syncVaults.put(vault);

  return newSecret;
}
