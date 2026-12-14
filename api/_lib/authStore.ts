/**
 * Server-Side Email Authentication, Password Reset & Per-User Vault Access Control
 *
 * Security design:
 * - Passwords are hashed exclusively on the server using 210,000-iteration PBKDF2-HMAC-SHA256
 *   with unique 16-byte random salts and verified via constant-time hex comparison.
 * - Sessions use high-entropy random tokens stored server-side by SHA-256 hash (`pf:auth:session:*`)
 *   and delivered via HttpOnly, SameSite=Lax cookies + optional Authorization Bearer header.
 * - Every account owns a bound `vaultId` (`pf:auth:vault:<vaultId>` -> `ownerUserId`).
 *   Any sync push/pull by a different authenticated user returns 403 Forbidden.
 * - Works on Vercel Hobby with Upstash/Vercel KV (`KV_REST_API_*`) and on local Node servers.
 */

import {
  constantTimeEqualHex,
  extractClientIp,
  isRateLimited,
  isValidVaultId,
  runRedisCommand,
  type UpstashConfig,
} from './relayStore';

const SERVER_PBKDF2_ITERATIONS = 210_000;
const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60;
const RESET_TTL_SECONDS = 10 * 60;
const MAX_RESET_VERIFY_ATTEMPTS = 5;
const RESEND_API_URL = 'https://api.resend.com/emails';

export interface AuthStorageDriver {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
}

export class UpstashAuthDriver implements AuthStorageDriver {
  constructor(private config: UpstashConfig, private fetchImpl: typeof fetch = fetch) {}

  async get(key: string): Promise<string | null> {
    const val = await runRedisCommand(this.config, ['GET', key], this.fetchImpl);
    return typeof val === 'string' ? val : null;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const cmd =
      ttlSeconds && ttlSeconds > 0
        ? ['SET', key, value, 'EX', String(Math.round(ttlSeconds))]
        : ['SET', key, value];
    await runRedisCommand(this.config, cmd, this.fetchImpl);
  }

  async del(key: string): Promise<void> {
    await runRedisCommand(this.config, ['DEL', key], this.fetchImpl);
  }
}

export class MemoryAuthDriver implements AuthStorageDriver {
  private map = new Map<string, { val: string; expMs: number | null }>();

  async get(key: string): Promise<string | null> {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.expMs !== null && Date.now() > entry.expMs) {
      this.map.delete(key);
      return null;
    }
    return entry.val;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    this.map.set(key, {
      val: value,
      expMs: ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null,
    });
  }

  async del(key: string): Promise<void> {
    this.map.delete(key);
  }
}

export interface ServerUserRecord {
  userId: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  emailVerified: boolean;
  vaultId: string;
  vaultSalt: string;
  passwordWrappedVaultKey?: string;
  recoveryWrappedVaultKey?: string;
  sessionEpoch: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAuthUser {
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

export interface ServerSessionRecord {
  userId: string;
  email: string;
  vaultId: string;
  sessionEpoch: number;
  expiresAtMs: number;
}

export interface PasswordResetChallengeRecord {
  email: string;
  nonce: string;
  codeHash: string;
  attempts: number;
  expiresAtMs: number;
}

export class AuthServiceError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'AuthServiceError';
  }
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function normalizeServerEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidServerEmail(email: string): boolean {
  const clean = normalizeServerEmail(email);
  return clean.length >= 5 && clean.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password cannot exceed 128 characters.' };
  }
  if (!/[a-zA-Z]/.test(password) || !/[\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(password)) {
    return {
      valid: false,
      error: 'Password must include letters and at least one number or special character.',
    };
  }
  return { valid: true };
}

export async function sha256HexServer(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return bytesToHex(digest);
}

export async function hashServerPassword(password: string, saltHex: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex) as unknown as BufferSource,
      iterations: SERVER_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(bits);
}

export async function verifyServerPassword(password: string, expectedHash: string, saltHex: string): Promise<boolean> {
  if (!password || !expectedHash || !saltHex) return false;
  const candidate = await hashServerPassword(password, saltHex);
  return constantTimeEqualHex(candidate, expectedHash);
}

function sanitizeUser(u: ServerUserRecord): PublicAuthUser {
  return {
    userId: u.userId,
    email: u.email,
    username: u.username,
    displayName: u.displayName,
    emailVerified: u.emailVerified,
    vaultId: u.vaultId,
    vaultSalt: u.vaultSalt,
    passwordWrappedVaultKey: u.passwordWrappedVaultKey,
    recoveryWrappedVaultKey: u.recoveryWrappedVaultKey,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function userKeyByEmailHash(emailSha: string): string {
  return `pf:auth:user:${emailSha}`;
}

function userEmailMapKeyById(userId: string): string {
  return `pf:auth:uid:${userId}`;
}

function sessionKeyByHash(tokenSha: string): string {
  return `pf:auth:session:${tokenSha}`;
}

function vaultOwnerKey(vaultId: string): string {
  return `pf:auth:vault:${vaultId}`;
}

function resetKeyByEmailHash(emailSha: string): string {
  return `pf:auth:reset:${emailSha}`;
}

async function getUserByEmail(driver: AuthStorageDriver, email: string): Promise<ServerUserRecord | null> {
  const emailSha = await sha256HexServer(normalizeServerEmail(email));
  const raw = await driver.get(userKeyByEmailHash(emailSha));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ServerUserRecord;
  } catch {
    return null;
  }
}

async function saveUser(driver: AuthStorageDriver, user: ServerUserRecord): Promise<void> {
  const cleanEmail = normalizeServerEmail(user.email);
  const emailSha = await sha256HexServer(cleanEmail);
  await driver.set(userKeyByEmailHash(emailSha), JSON.stringify({ ...user, email: cleanEmail }));
  await driver.set(userEmailMapKeyById(user.userId), emailSha);
}

async function createSession(driver: AuthStorageDriver, user: ServerUserRecord): Promise<string> {
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = bytesToHex(tokenBytes);
  const tokenSha = await sha256HexServer(token);
  const sess: ServerSessionRecord = {
    userId: user.userId,
    email: user.email,
    vaultId: user.vaultId,
    sessionEpoch: user.sessionEpoch,
    expiresAtMs: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  await driver.set(sessionKeyByHash(tokenSha), JSON.stringify(sess), SESSION_TTL_SECONDS);
  return token;
}

export function extractSessionTokenFromRequest(request: Request): string | null {
  const auth = request.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (/^[a-f0-9]{32,128}$/i.test(token)) return token;
  }
  const cookie = request.headers.get('cookie');
  if (cookie) {
    for (const part of cookie.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (name === 'pf_session' && /^[a-f0-9]{32,128}$/i.test(val)) {
        return val;
      }
    }
  }
  return null;
}

export function buildSessionCookieHeader(token: string, request: Request, clear = false): string {
  const isHttps = (() => {
    try {
      return new URL(request.url).protocol === 'https:';
    } catch {
      return false;
    }
  })();
  const parts = [
    `pf_session=${clear ? '' : token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    clear ? 'Max-Age=0' : `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export async function getAuthenticatedSessionUser(
  driver: AuthStorageDriver,
  request: Request
): Promise<{ user: ServerUserRecord; token: string } | null> {
  const token = extractSessionTokenFromRequest(request);
  if (!token) return null;

  const tokenSha = await sha256HexServer(token);
  const rawSess = await driver.get(sessionKeyByHash(tokenSha));
  if (!rawSess) return null;

  let sess: ServerSessionRecord;
  try {
    sess = JSON.parse(rawSess) as ServerSessionRecord;
  } catch {
    return null;
  }
  if (!sess || Date.now() > sess.expiresAtMs) {
    await driver.del(sessionKeyByHash(tokenSha));
    return null;
  }

  const user = await getUserByEmail(driver, sess.email);
  if (!user || user.userId !== sess.userId || user.sessionEpoch !== sess.sessionEpoch) {
    return null;
  }
  return { user, token };
}

export async function registerServerAccount(
  driver: AuthStorageDriver,
  request: Request,
  body: {
    email?: string;
    password?: string;
    displayName?: string;
    username?: string;
    passwordWrappedVaultKey?: string;
    recoveryWrappedVaultKey?: string;
    vaultSalt?: string;
  }
): Promise<{ user: PublicAuthUser; sessionToken: string }> {
  const ip = extractClientIp(request);
  const email = normalizeServerEmail(body.email || '');
  if (!isValidServerEmail(email)) {
    throw new AuthServiceError(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
  }
  if (isRateLimited(`reg:${ip}:${email}`)) {
    throw new AuthServiceError(429, 'RATE_LIMITED', 'Too many registration requests. Wait a minute.');
  }

  const pwdCheck = validatePasswordStrength(body.password || '');
  if (!pwdCheck.valid) {
    throw new AuthServiceError(400, 'WEAK_PASSWORD', pwdCheck.error!);
  }

  const existing = await getUserByEmail(driver, email);
  if (existing) {
    throw new AuthServiceError(
      409,
      'EMAIL_ALREADY_REGISTERED',
      'An account with this email already exists. Please log in instead.'
    );
  }

  const userId = crypto.randomUUID();
  const vaultId = `usr_${bytesToHex(crypto.getRandomValues(new Uint8Array(16)))}`;
  const passwordSalt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const vaultSalt =
    body.vaultSalt && /^[a-f0-9]{16,64}$/i.test(body.vaultSalt)
      ? body.vaultSalt.toLowerCase()
      : bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashServerPassword(body.password!, passwordSalt);
  const now = new Date().toISOString();

  const localPrefix = email.split('@')[0].replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_') || 'user';
  const username = (body.username || localPrefix).trim().toLowerCase().slice(0, 32) || 'user';
  const displayName = (body.displayName || email.split('@')[0]).trim().slice(0, 64) || username;

  const user: ServerUserRecord = {
    userId,
    email,
    username,
    displayName,
    passwordHash,
    passwordSalt,
    emailVerified: false,
    vaultId,
    vaultSalt,
    passwordWrappedVaultKey:
      typeof body.passwordWrappedVaultKey === 'string' && body.passwordWrappedVaultKey.length <= 2048
        ? body.passwordWrappedVaultKey
        : undefined,
    recoveryWrappedVaultKey:
      typeof body.recoveryWrappedVaultKey === 'string' && body.recoveryWrappedVaultKey.length <= 2048
        ? body.recoveryWrappedVaultKey
        : undefined,
    sessionEpoch: 1,
    createdAt: now,
    updatedAt: now,
  };

  await saveUser(driver, user);
  await driver.set(vaultOwnerKey(vaultId), userId);
  const sessionToken = await createSession(driver, user);

  return { user: sanitizeUser(user), sessionToken };
}

export async function loginServerAccount(
  driver: AuthStorageDriver,
  request: Request,
  body: { email?: string; password?: string }
): Promise<{ user: PublicAuthUser; sessionToken: string }> {
  const ip = extractClientIp(request);
  const email = normalizeServerEmail(body.email || '');
  if (!isValidServerEmail(email) || !body.password) {
    throw new AuthServiceError(400, 'INVALID_CREDENTIALS', 'Valid email and password are required.');
  }
  if (isRateLimited(`login:${ip}:${email}`)) {
    throw new AuthServiceError(429, 'RATE_LIMITED', 'Too many login attempts. Please wait a minute.');
  }

  const user = await getUserByEmail(driver, email);
  if (!user) {
    throw new AuthServiceError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  const ok = await verifyServerPassword(body.password, user.passwordHash, user.passwordSalt);
  if (!ok) {
    throw new AuthServiceError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  await driver.set(vaultOwnerKey(user.vaultId), user.userId);
  const sessionToken = await createSession(driver, user);
  return { user: sanitizeUser(user), sessionToken };
}

export async function logoutServerAccount(driver: AuthStorageDriver, request: Request): Promise<void> {
  const token = extractSessionTokenFromRequest(request);
  if (!token) return;
  const tokenSha = await sha256HexServer(token);
  await driver.del(sessionKeyByHash(tokenSha));
}

export async function updateServerAccountMetadata(
  driver: AuthStorageDriver,
  request: Request,
  body: {
    displayName?: string;
    passwordWrappedVaultKey?: string;
    recoveryWrappedVaultKey?: string;
    emailVerified?: boolean;
  }
): Promise<PublicAuthUser> {
  const auth = await getAuthenticatedSessionUser(driver, request);
  if (!auth) {
    throw new AuthServiceError(401, 'UNAUTHORIZED', 'Active authenticated session required.');
  }

  const nextUser: ServerUserRecord = {
    ...auth.user,
    displayName:
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 64)
        : auth.user.displayName,
    passwordWrappedVaultKey:
      typeof body.passwordWrappedVaultKey === 'string' && body.passwordWrappedVaultKey.length <= 2048
        ? body.passwordWrappedVaultKey
        : auth.user.passwordWrappedVaultKey,
    recoveryWrappedVaultKey:
      typeof body.recoveryWrappedVaultKey === 'string' && body.recoveryWrappedVaultKey.length <= 2048
        ? body.recoveryWrappedVaultKey
        : auth.user.recoveryWrappedVaultKey,
    updatedAt: new Date().toISOString(),
  };

  await saveUser(driver, nextUser);
  return sanitizeUser(nextUser);
}

export async function markServerEmailVerified(
  driver: AuthStorageDriver,
  email: string
): Promise<void> {
  const user = await getUserByEmail(driver, email);
  if (!user) return;
  await saveUser(driver, {
    ...user,
    emailVerified: true,
    updatedAt: new Date().toISOString(),
  });
}

export async function requestPasswordResetChallenge(
  driver: AuthStorageDriver,
  request: Request,
  emailRaw: string,
  options: {
    resendApiKey?: string;
    emailFrom?: string;
    fetchImpl?: typeof fetch;
  }
): Promise<{
  ok: boolean;
  configured: boolean;
  sent: boolean;
  recoveryWrappedVaultKey?: string;
  vaultSalt?: string;
  code?: string;
  message: string;
}> {
  const ip = extractClientIp(request);
  const email = normalizeServerEmail(emailRaw);
  if (!isValidServerEmail(email)) {
    throw new AuthServiceError(400, 'INVALID_EMAIL', 'Enter a valid email address.');
  }
  if (isRateLimited(`pwd-rst:${ip}:${email}`)) {
    throw new AuthServiceError(429, 'RATE_LIMITED', 'Too many reset requests. Please wait a minute.');
  }

  const user = await getUserByEmail(driver, email);
  const resendApiKey = (options.resendApiKey || '').trim();
  if (!resendApiKey) {
    return {
      ok: false,
      configured: false,
      sent: false,
      code: 'EMAIL_PROVIDER_NOT_CONFIGURED',
      message:
        'Password reset email delivery requires RESEND_API_KEY in .env or Vercel Environment Variables.',
    };
  }

  // Avoid leaking whether account exists on unauthenticated request when email wasn't found,
  // while only dispatching an email if user actually exists.
  if (user) {
    const buf = crypto.getRandomValues(new Uint32Array(1));
    const otp = String(buf[0] % 1_000_000).padStart(6, '0');
    const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(12)));
    const codeHash = await sha256HexServer(`${email}:${otp}:${nonce}`);
    const emailSha = await sha256HexServer(email);
    const rec: PasswordResetChallengeRecord = {
      email,
      nonce,
      codeHash,
      attempts: 0,
      expiresAtMs: Date.now() + RESET_TTL_SECONDS * 1000,
    };
    await driver.set(resetKeyByEmailHash(emailSha), JSON.stringify(rec), RESET_TTL_SECONDS);

    const fetchImpl = options.fetchImpl ?? fetch;
    const fromAddr = (options.emailFrom || 'Personal Finance <onboarding@resend.dev>').trim();
    const res = await fetchImpl(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [email],
        subject: 'Personal Finance — Password Reset Code',
        text: `Your Personal Finance password reset code is: ${otp}\n\nThis code expires in 10 minutes. Never share this code.`,
      }),
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => res.statusText);
      throw new AuthServiceError(502, 'EMAIL_SEND_FAILED', `Email delivery failed: ${errTxt.slice(0, 160)}`);
    }
  }

  return {
    ok: true,
    configured: true,
    sent: true,
    recoveryWrappedVaultKey: user?.recoveryWrappedVaultKey,
    vaultSalt: user?.vaultSalt,
    message: 'If an account matches this email, a 6-digit password reset code has been sent to your inbox.',
  };
}

export async function confirmPasswordReset(
  driver: AuthStorageDriver,
  body: {
    email?: string;
    code?: string;
    newPassword?: string;
    passwordWrappedVaultKey?: string;
  }
): Promise<{ user: PublicAuthUser; sessionToken: string }> {
  const email = normalizeServerEmail(body.email || '');
  const code = String(body.code || '').trim();
  if (!isValidServerEmail(email) || !/^\d{6}$/.test(code)) {
    throw new AuthServiceError(400, 'INVALID_OTP', 'Valid email and 6-digit reset code are required.');
  }

  const pwdCheck = validatePasswordStrength(body.newPassword || '');
  if (!pwdCheck.valid) {
    throw new AuthServiceError(400, 'WEAK_PASSWORD', pwdCheck.error!);
  }

  const emailSha = await sha256HexServer(email);
  const rawChallenge = await driver.get(resetKeyByEmailHash(emailSha));
  if (!rawChallenge) {
    throw new AuthServiceError(400, 'OTP_EXPIRED', 'Reset code expired or not found. Request a new code.');
  }

  const rec = JSON.parse(rawChallenge) as PasswordResetChallengeRecord;
  if (Date.now() > rec.expiresAtMs) {
    await driver.del(resetKeyByEmailHash(emailSha));
    throw new AuthServiceError(400, 'OTP_EXPIRED', 'Reset code expired. Request a new code.');
  }
  if (rec.attempts >= MAX_RESET_VERIFY_ATTEMPTS) {
    await driver.del(resetKeyByEmailHash(emailSha));
    throw new AuthServiceError(429, 'RATE_LIMITED', 'Too many failed code attempts. Request a new code.');
  }

  const candidateHash = await sha256HexServer(`${email}:${code}:${rec.nonce}`);
  if (!constantTimeEqualHex(candidateHash, rec.codeHash)) {
    rec.attempts += 1;
    await driver.set(resetKeyByEmailHash(emailSha), JSON.stringify(rec), RESET_TTL_SECONDS);
    throw new AuthServiceError(401, 'INVALID_OTP', 'Incorrect 6-digit reset code.');
  }

  const user = await getUserByEmail(driver, email);
  if (!user) {
    throw new AuthServiceError(404, 'USER_NOT_FOUND', 'Account no longer exists.');
  }

  await driver.del(resetKeyByEmailHash(emailSha));

  const newSalt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const newHash = await hashServerPassword(body.newPassword!, newSalt);
  const updatedUser: ServerUserRecord = {
    ...user,
    passwordHash: newHash,
    passwordSalt: newSalt,
    emailVerified: true,
    sessionEpoch: user.sessionEpoch + 1,
    passwordWrappedVaultKey:
      typeof body.passwordWrappedVaultKey === 'string' && body.passwordWrappedVaultKey.length <= 2048
        ? body.passwordWrappedVaultKey
        : user.passwordWrappedVaultKey,
    updatedAt: new Date().toISOString(),
  };

  await saveUser(driver, updatedUser);
  const sessionToken = await createSession(driver, updatedUser);
  return { user: sanitizeUser(updatedUser), sessionToken };
}

/**
 * Enforces per-user database/vault ownership access controls on sync operations.
 * If a vault has a bound registered account owner, only an authenticated session
 * matching that `ownerUserId` is permitted (401 if unauthenticated, 403 if wrong user).
 */
export async function assertVaultOwnershipAccess(
  driver: AuthStorageDriver,
  request: Request,
  vaultId: string
): Promise<void> {
  if (!isValidVaultId(vaultId)) {
    throw new AuthServiceError(400, 'INVALID_VAULT_ID', 'Invalid vault identifier');
  }
  const ownerUserId = await driver.get(vaultOwnerKey(vaultId));
  if (!ownerUserId) {
    // Unowned legacy/QR peer vaults remain authorized by X-Sync-Auth cryptographic token
    return;
  }

  const auth = await getAuthenticatedSessionUser(driver, request);
  if (!auth) {
    throw new AuthServiceError(401, 'UNAUTHORIZED', 'Authentication session required for this account vault.');
  }
  if (auth.user.userId !== ownerUserId) {
    throw new AuthServiceError(403, 'FORBIDDEN_VAULT_ACCESS', 'Access denied: this financial vault belongs to another account.');
  }
}
