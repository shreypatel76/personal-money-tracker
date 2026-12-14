/**
 * Gmail Identity & Zero-Knowledge Multi-Device Cloud Vault Service
 *
 * Enables linking a Gmail address to any existing local profile or signing in via
 * "Continue with Gmail" across devices. When VITE_GOOGLE_CLIENT_ID is configured,
 * uses Google Identity Services (GSI) OAuth to verify the user's Google account.
 * Cloud vault credentials are derived deterministically on-device from
 * (normalizedGmail, syncPassphrase) via PBKDF2-SHA256 so the server relay
 * only ever handles encrypted envelopes.
 */

import { hasSubtleCrypto, pbkdf2HmacSha256, sha256 } from '../utils/cryptoPolyfill';
import { importPairedVault, persistEncryptedVaultSecret, resolveEffectiveRelayUrl } from './vaultManager';
import { executeSync, type SyncEngineResult } from './syncEngine';
import type { SyncVault } from '../types';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GMAIL_KDF_ITERATIONS = 100_000;
const NETWORK_TIMEOUT_MS = 7000;
const GOOGLE_POPUP_TIMEOUT_MS = 45_000;

export interface GoogleAccountIdentity {
  email: string;
  displayName: string;
  avatarUrl?: string;
  googleSub: string;
  verified: boolean;
}

export interface DeterministicGmailVaultCredentials {
  email: string;
  vaultId: string;
  secret: string;
  salt: string;
}

export interface EmailOtpSendResult {
  ok: boolean;
  configured: boolean;
  sent: boolean;
  challengeToken?: string;
  expiresInSeconds?: number;
  code?: string;
  message?: string;
}

export interface EmailOtpVerifyResult {
  ok: boolean;
  verified: boolean;
  error?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (response: { access_token?: string; error?: string; error_description?: string }) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

export function normalizeEmailAddress(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const clean = normalizeEmailAddress(email);
  if (clean.length < 5 || clean.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function isGmailDomain(email: string): boolean {
  const clean = normalizeEmailAddress(email);
  const atIdx = clean.lastIndexOf('@');
  if (atIdx <= 0) return false;
  const domain = clean.slice(atIdx + 1);
  return domain === 'gmail.com' || domain === 'googlemail.com';
}

export function getGoogleClientId(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (env?.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function isGoogleOAuthConfigured(): boolean {
  return getGoogleClientId().length > 0;
}

/**
 * Generates a unique sanitized local username handle derived from an email address.
 */
export function suggestUsernameFromEmail(email: string, existingUsernames: string[]): string {
  const clean = normalizeEmailAddress(email);
  const localPart = clean.split('@')[0] || 'gmail_user';
  const base = localPart.replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') || 'gmail_user';
  const lowerExisting = new Set(existingUsernames.map((u) => u.trim().toLowerCase()));

  if (!lowerExisting.has(base)) return base;
  for (let i = 2; i <= 999; i++) {
    const candidate = `${base}_${i}`;
    if (!lowerExisting.has(candidate)) return candidate;
  }
  return `${base}_${Date.now().toString(36)}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const raw = new TextEncoder().encode(input);
  if (!hasSubtleCrypto()) {
    return sha256(raw);
  }
  const digest = await crypto.subtle.digest('SHA-256', raw as unknown as BufferSource);
  return new Uint8Array(digest);
}

async function derivePbkdf2Bytes(passphrase: string, domainSaltLabel: string, lengthBytes: number): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const saltBytes = await sha256Bytes(domainSaltLabel);
  const passBytes = enc.encode(passphrase);

  if (!hasSubtleCrypto()) {
    return pbkdf2HmacSha256(passBytes, saltBytes, GMAIL_KDF_ITERATIONS, lengthBytes);
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passBytes as unknown as BufferSource,
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as unknown as BufferSource,
      iterations: GMAIL_KDF_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    lengthBytes * 8
  );
  return new Uint8Array(bits);
}

/**
 * Derives deterministic zero-knowledge Cloud Vault credentials from a Gmail address
 * and user sync passphrase. Knowing the Gmail alone does not expose the vaultId or key.
 */
export async function deriveGmailCloudVaultCredentials(
  email: string,
  cloudPassphrase: string
): Promise<DeterministicGmailVaultCredentials> {
  const cleanEmail = normalizeEmailAddress(email);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Enter a valid Gmail address (e.g. name@gmail.com).');
  }
  if (!cloudPassphrase || cloudPassphrase.length < 8) {
    throw new Error('Vault passphrase must be at least 8 characters long.');
  }

  const [idBytes, secretBytes, saltBytes] = await Promise.all([
    derivePbkdf2Bytes(cloudPassphrase, `pf-gmail-vault-id-v1:${cleanEmail}`, 24),
    derivePbkdf2Bytes(cloudPassphrase, `pf-gmail-vault-secret-v1:${cleanEmail}`, 32),
    derivePbkdf2Bytes(cloudPassphrase, `pf-gmail-vault-salt-v1:${cleanEmail}`, 16),
  ]);

  return {
    email: cleanEmail,
    vaultId: `gm_${bytesToHex(idBytes)}`,
    secret: bytesToBase64Url(secretBytes),
    salt: bytesToHex(saltBytes),
  };
}

let gsiScriptPromise: Promise<void> | null = null;

async function ensureGsiScriptLoaded(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Google Sign-In is only available in a browser environment.');
  }
  if (window.google?.accounts?.oauth2) {
    return;
  }
  if (!gsiScriptPromise) {
    gsiScriptPromise = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        gsiScriptPromise = null;
        reject(new Error('Timed out loading Google Sign-In script. Check network or firewall.'));
      }, NETWORK_TIMEOUT_MS);

      const finishResolve = () => {
        clearTimeout(timer);
        resolve();
      };
      const finishReject = (msg: string) => {
        clearTimeout(timer);
        gsiScriptPromise = null;
        reject(new Error(msg));
      };

      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SCRIPT_SRC}"]`);
      if (existing) {
        existing.addEventListener('load', finishResolve, { once: true });
        existing.addEventListener('error', () => finishReject('Failed to load Google Sign-In script.'), {
          once: true,
        });
        return;
      }
      const script = document.createElement('script');
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = finishResolve;
      script.onerror = () => finishReject('Could not reach Google Sign-In service. Check your connection and try again.');
      document.head.appendChild(script);
    });
  }
  return gsiScriptPromise;
}

/**
 * Opens the Google OAuth account chooser via Google Identity Services and returns the
 * verified Gmail profile. Requires VITE_GOOGLE_CLIENT_ID to be configured.
 */
export async function requestGoogleAccountIdentity(): Promise<GoogleAccountIdentity> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('Google OAuth Client ID (VITE_GOOGLE_CLIENT_ID) is not configured on this deployment.');
  }

  await ensureGsiScriptLoaded();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services OAuth client unavailable.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    let settled = false;
    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(popupTimer);
      cb();
    };
    const popupTimer = setTimeout(() => {
      finish(() =>
        reject(
          new Error(
            'Google Sign-In popup did not complete in time. Allow popups or enter your Gmail address directly below.'
          )
        )
      );
    }, GOOGLE_POPUP_TIMEOUT_MS);

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      prompt: 'select_account',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          finish(() => reject(new Error(resp.error_description || resp.error || 'Google sign-in was cancelled.')));
          return;
        }
        const token = resp.access_token;
        finish(() => resolve(token));
      },
      error_callback: (err) => {
        finish(() => reject(new Error(err.message || 'Google sign-in popup was closed or blocked.')));
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });

  const controller = new AbortController();
  const fetchTimer = setTimeout(() => controller.abort(new Error('Google profile lookup timed out.')), NETWORK_TIMEOUT_MS);
  let userRes: Response;
  try {
    userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(fetchTimer);
  }
  if (!userRes.ok) {
    throw new Error(`Failed to verify Google profile (${userRes.status}).`);
  }

  const info = (await userRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  const email = normalizeEmailAddress(info.email || '');
  if (!info.sub || !email) {
    throw new Error('Google account did not return a verified email address.');
  }

  const safeAvatarUrl =
    info.picture && info.picture.startsWith('https://') ? info.picture : undefined;

  return {
    email,
    displayName: (info.name || email.split('@')[0] || 'User').trim(),
    avatarUrl: safeAvatarUrl,
    googleSub: info.sub,
    verified: Boolean(info.email_verified),
  };
}

/**
 * Provisions a deterministic Gmail Cloud Vault in local IndexedDB immediately without waiting on network sync.
 */
export async function provisionGmailCloudVaultLocal(params: {
  userId: string;
  email: string;
  localLockPassphrase: string;
  cloudPassphrase: string;
}): Promise<{ vault: SyncVault; vaultId: string; secret: string }> {
  const creds = await deriveGmailCloudVaultCredentials(params.email, params.cloudPassphrase);
  const remoteUrl = resolveEffectiveRelayUrl();

  const vault = await importPairedVault(
    params.userId,
    {
      vaultId: creds.vaultId,
      secret: creds.secret,
      requiresPin: false,
      salt: creds.salt,
      remoteUrl,
      userName: creds.email,
    },
    creds.secret
  );

  await persistEncryptedVaultSecret(params.userId, creds.secret, params.localLockPassphrase);
  return { vault, vaultId: creds.vaultId, secret: creds.secret };
}

/**
 * Runs an E2EE cloud sync pass bounded by an explicit timeout so slow/unavailable
 * relays never hang the sign-in or linking UI.
 */
export async function syncGmailCloudVaultBounded(params: {
  vault: SyncVault;
  secret: string;
  forceFullPush?: boolean;
  timeoutMs?: number;
}): Promise<SyncEngineResult> {
  const timeoutMs = params.timeoutMs ?? NETWORK_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const syncPromise = executeSync({
      vault: params.vault,
      secret: params.secret,
      forceFullPush: params.forceFullPush ?? false,
      isBackground: false,
    });
    const timeoutPromise = new Promise<SyncEngineResult>((resolve) => {
      timer = setTimeout(() => {
        resolve({
          success: false,
          pushedCount: 0,
          pulledCount: 0,
          conflictCount: 0,
          timestamp: new Date().toISOString(),
          error: 'Cloud relay sync timed out. Your Gmail vault is linked locally and will sync automatically when reachable.',
        });
      }, timeoutMs);
    });
    return await Promise.race([syncPromise, timeoutPromise]);
  } catch (err: unknown) {
    return {
      success: false,
      pushedCount: 0,
      pulledCount: 0,
      conflictCount: 0,
      timestamp: new Date().toISOString(),
      error: (err as Error).message || 'Cloud sync relay unavailable',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Provisions a deterministic Gmail Cloud Vault in IndexedDB, encrypts its vault secret
 * under the user's passphrase, and runs a bounded cloud sync pass.
 */
export async function configureGmailCloudVaultAndSync(params: {
  userId: string;
  email: string;
  localLockPassphrase: string;
  cloudPassphrase: string;
  forceFullPush?: boolean;
}): Promise<{ vaultId: string; syncResult: SyncEngineResult }> {
  const { vault, vaultId, secret } = await provisionGmailCloudVaultLocal(params);
  const syncResult = await syncGmailCloudVaultBounded({
    vault,
    secret,
    forceFullPush: params.forceFullPush ?? false,
  });
  return { vaultId, syncResult };
}

function resolveOtpEndpointUrl(): string {
  const relay = resolveEffectiveRelayUrl();
  if (relay && /^https?:\/\//i.test(relay)) {
    return `${relay.replace(/\/+$/, '')}/api/auth/email-otp`;
  }
  return '/api/auth/email-otp';
}

export async function sendGmailVerificationOtp(email: string): Promise<EmailOtpSendResult> {
  const cleanEmail = normalizeEmailAddress(email);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Verification email request timed out.')), NETWORK_TIMEOUT_MS);
  try {
    const res = await fetch(resolveOtpEndpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'send', email: cleanEmail }),
      signal: controller.signal,
    });
    const text = await res.text();
    const data = JSON.parse(text) as EmailOtpSendResult & { error?: string };
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      sent: Boolean(data.sent),
      challengeToken: data.challengeToken,
      expiresInSeconds: data.expiresInSeconds,
      code: data.code,
      message: data.message || data.error,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      configured: false,
      sent: false,
      code: 'EMAIL_SERVICE_UNREACHABLE',
      message: (err as Error).message || 'Verification email service unreachable.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyGmailVerificationOtp(
  email: string,
  code: string,
  challengeToken: string
): Promise<EmailOtpVerifyResult> {
  const cleanEmail = normalizeEmailAddress(email);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Verification request timed out.')), NETWORK_TIMEOUT_MS);
  try {
    const res = await fetch(resolveOtpEndpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'verify', email: cleanEmail, code: code.trim(), challengeToken }),
      signal: controller.signal,
    });
    const data = (await res.json()) as EmailOtpVerifyResult;
    return {
      ok: Boolean(data.ok),
      verified: Boolean(data.verified),
      error: data.error,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      verified: false,
      error: (err as Error).message || 'Failed to verify code.',
    };
  } finally {
    clearTimeout(timer);
  }
}
