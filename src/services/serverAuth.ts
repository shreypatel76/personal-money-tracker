/**
 * Server-Backed Email Authentication & Zero-Knowledge DEK Key Wrapping Client
 *
 * Security design:
 * - Passwords are NEVER saved in localStorage, sessionStorage, or frontend bundles.
 * - Server sessions are authenticated via HttpOnly cookies (`pf_session`) plus an
 *   in-memory Bearer session token restored on reload via `GET /api/auth/me`.
 * - Each registered account gets a server-assigned isolated `vaultId` + `vaultSalt`.
 * - Financial data remains end-to-end encrypted using a high-entropy 256-bit Data Encryption Key
 *   (`vaultSecret`), wrapped under both the user's account password (`passwordWrappedVaultKey`)
 *   and a user-held recovery code (`recoveryWrappedVaultKey`) so switching devices or resetting
 *   a forgotten password works seamlessly without revealing keys or data to the server.
 */

export interface ServerAuthUser {
  userId: string;
  email: string;
  username: string;
  displayName: string;
  emailVerified: boolean;
  vaultId: string;
  vaultSalt: string;
  passwordWrappedVaultKey?: string;
  recoveryWrappedVaultKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PasswordStrengthResult {
  valid: boolean;
  score: number; // 0-4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  error?: string;
  checks: {
    minLength: boolean;
    hasLetter: boolean;
    hasNumberOrSymbol: boolean;
  };
}

export class ServerAuthError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'ServerAuthError';
  }
}

let inMemorySessionToken: string | null = null;
let inMemoryServerUser: ServerAuthUser | null = null;

export function getServerSessionToken(): string | null {
  return inMemorySessionToken;
}

export function getActiveServerUser(): ServerAuthUser | null {
  return inMemoryServerUser;
}

export function setServerSessionState(
  sessionToken: string | null,
  user: ServerAuthUser | null
): void {
  inMemorySessionToken = sessionToken;
  inMemoryServerUser = user;
}

export function clearServerSessionState(): void {
  inMemorySessionToken = null;
  inMemoryServerUser = null;
}

export function validatePasswordStrength(password: string): PasswordStrengthResult {
  const minLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumberOrSymbol = /[\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(password);

  let score = 0;
  if (minLength) score++;
  if (hasLetter && hasNumberOrSymbol) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password)) score++;

  const valid = minLength && hasLetter && hasNumberOrSymbol;
  let label: PasswordStrengthResult['label'] = 'Weak';
  if (score >= 4) label = 'Strong';
  else if (score >= 3) label = 'Good';
  else if (score >= 2 && valid) label = 'Fair';

  let error: string | undefined;
  if (!minLength) {
    error = 'Password must be at least 8 characters long.';
  } else if (!hasLetter || !hasNumberOrSymbol) {
    error = 'Password must include both letters and at least one number or symbol.';
  }

  return {
    valid,
    score,
    label,
    error,
    checks: { minLength, hasLetter, hasNumberOrSymbol },
  };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a high-entropy 256-bit vault data encryption secret + recovery code.
 */
export function generateVaultCredentials(): {
  vaultSecret: string;
  vaultSalt: string;
  recoveryCode: string;
} {
  const secretBytes = crypto.getRandomValues(new Uint8Array(32));
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const recBytes = crypto.getRandomValues(new Uint8Array(20));

  const rawCode = Array.from(recBytes)
    .map((b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length])
    .join('');
  const recoveryCode = rawCode.match(/.{1,4}/g)?.join('-') || rawCode;

  return {
    vaultSecret: bytesToHex(secretBytes),
    vaultSalt: bytesToHex(saltBytes),
    recoveryCode,
  };
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function deriveKek(credential: string, vaultSalt: string): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(credential),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(new TextEncoder().encode(`pf-kek-v1:${vaultSalt}`)),
      iterations: 210_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function wrapVaultSecretWithCredential(
  vaultSecret: string,
  credential: string,
  vaultSalt: string
): Promise<string> {
  const key = await deriveKek(credential, vaultSalt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(new TextEncoder().encode(vaultSecret))
  );

  return JSON.stringify({
    v: 1,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(encrypted)),
  });
}

export async function unwrapVaultSecretWithCredential(
  wrappedJson: string,
  credential: string,
  vaultSalt: string
): Promise<string> {
  const parsed = JSON.parse(wrappedJson) as { v: number; iv: string; ct: string };
  if (!parsed || parsed.v !== 1 || !parsed.iv || !parsed.ct) {
    throw new Error('Invalid wrapped vault key format.');
  }
  const key = await deriveKek(credential, vaultSalt);
  const iv = base64ToBytes(parsed.iv);
  const ct = base64ToBytes(parsed.ct);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ct)
  );
  return new TextDecoder().decode(plainBuf);
}

async function callAuthApi<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {},
  baseUrl = ''
): Promise<T> {
  const base = baseUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new Error('Authentication server request timed out.')),
    init.timeoutMs ?? 10_000
  );

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers as Record<string, string> | undefined),
    };
    if (inMemorySessionToken && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
    }

    const res = await fetch(`${base}${path}`, {
      ...init,
      credentials: 'include',
      headers,
      signal: controller.signal,
    });

    const text = await res.text().catch(() => '');
    let data: Record<string, unknown> = {};
    try {
      data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      data = {};
    }

    if (!res.ok) {
      throw new ServerAuthError(
        res.status,
        typeof data.code === 'string' ? data.code : 'AUTH_REQUEST_FAILED',
        typeof data.error === 'string'
          ? data.error
          : `Authentication error (${res.status} ${res.statusText})`
      );
    }

    return data as T;
  } catch (err) {
    if (err instanceof ServerAuthError) throw err;
    throw new ServerAuthError(
      0,
      'NETWORK_UNREACHABLE',
      err instanceof Error ? err.message : 'Unable to reach authentication server.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchServerSessionMe(
  baseUrl = ''
): Promise<{ authenticated: boolean; sessionToken?: string; user?: ServerAuthUser }> {
  const res = await callAuthApi<{
    authenticated?: boolean;
    sessionToken?: string;
    user?: ServerAuthUser;
  }>('/api/auth/me', { method: 'GET', timeoutMs: 5000 }, baseUrl);

  if (res.authenticated && res.user) {
    setServerSessionState(res.sessionToken || inMemorySessionToken, res.user);
    return {
      authenticated: true,
      sessionToken: res.sessionToken || inMemorySessionToken || undefined,
      user: res.user,
    };
  }
  clearServerSessionState();
  return { authenticated: false };
}

export async function registerOnServer(
  params: {
    email: string;
    password: string;
    displayName?: string;
    username?: string;
    passwordWrappedVaultKey?: string;
    recoveryWrappedVaultKey?: string;
    vaultSalt?: string;
  },
  baseUrl = ''
): Promise<{ user: ServerAuthUser; sessionToken: string }> {
  const res = await callAuthApi<{
    ok: boolean;
    user: ServerAuthUser;
    sessionToken: string;
  }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    baseUrl
  );
  setServerSessionState(res.sessionToken, res.user);
  return { user: res.user, sessionToken: res.sessionToken };
}

export async function loginOnServer(
  params: { email: string; password: string },
  baseUrl = ''
): Promise<{ user: ServerAuthUser; sessionToken: string }> {
  const res = await callAuthApi<{
    ok: boolean;
    user: ServerAuthUser;
    sessionToken: string;
  }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    baseUrl
  );
  setServerSessionState(res.sessionToken, res.user);
  return { user: res.user, sessionToken: res.sessionToken };
}

export async function logoutFromServer(baseUrl = ''): Promise<void> {
  try {
    await callAuthApi<{ ok: boolean }>(
      '/api/auth/logout',
      { method: 'POST', timeoutMs: 4000 },
      baseUrl
    );
  } catch {
    // Always clear in-memory session state even if offline
  } finally {
    clearServerSessionState();
  }
}

export async function updateServerVaultKeys(
  params: {
    displayName?: string;
    passwordWrappedVaultKey?: string;
    recoveryWrappedVaultKey?: string;
  },
  baseUrl = ''
): Promise<ServerAuthUser> {
  const res = await callAuthApi<{ ok: boolean; user: ServerAuthUser }>(
    '/api/auth/vault-keys',
    {
      method: 'PATCH',
      body: JSON.stringify(params),
    },
    baseUrl
  );
  setServerSessionState(inMemorySessionToken, res.user);
  return res.user;
}

export async function requestServerPasswordReset(
  email: string,
  baseUrl = ''
): Promise<{
  ok: boolean;
  configured: boolean;
  sent: boolean;
  code?: string;
  recoveryWrappedVaultKey?: string;
  vaultSalt?: string;
  message: string;
}> {
  return callAuthApi(
    '/api/auth/password-reset',
    {
      method: 'POST',
      body: JSON.stringify({ action: 'request', email }),
    },
    baseUrl
  );
}

export async function confirmServerPasswordReset(
  params: {
    email: string;
    code: string;
    newPassword: string;
    passwordWrappedVaultKey?: string;
  },
  baseUrl = ''
): Promise<{ user: ServerAuthUser; sessionToken: string }> {
  const res = await callAuthApi<{
    ok: boolean;
    user: ServerAuthUser;
    sessionToken: string;
  }>(
    '/api/auth/password-reset',
    {
      method: 'POST',
      body: JSON.stringify({ action: 'confirm', ...params }),
    },
    baseUrl
  );
  setServerSessionState(res.sessionToken, res.user);
  return { user: res.user, sessionToken: res.sessionToken };
}
