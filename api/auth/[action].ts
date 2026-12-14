/**
 * Consolidated Vercel Authentication Endpoint (/api/auth/:action)
 *
 * Actions supported:
 * - POST /api/auth/register       -> Email registration, strong password hashing, HttpOnly cookie
 * - POST /api/auth/login          -> Password verification, session creation, HttpOnly cookie
 * - POST /api/auth/logout         -> Server-side session revocation + cookie clearing
 * - GET  /api/auth/me             -> Verify active HttpOnly cookie or Bearer session token
 * - PATCH /api/auth/vault-keys    -> Persist client-wrapped DEK / displayName update
 * - POST /api/auth/password-reset -> Request / confirm 6-digit email OTP password reset
 * - GET|POST /api/auth/email-otp  -> Send / verify stateless signed 6-digit verification OTP
 */

import {
  buildCorsHeaders,
  constantTimeEqualHex,
  extractClientIp,
  getUpstashConfig,
  isRateLimited,
  jsonResponse,
} from '../_lib/relayStore';
import {
  AuthServiceError,
  buildSessionCookieHeader,
  confirmPasswordReset,
  getAuthenticatedSessionUser,
  loginServerAccount,
  logoutServerAccount,
  markServerEmailVerified,
  registerServerAccount,
  requestPasswordResetChallenge,
  updateServerAccountMetadata,
  UpstashAuthDriver,
  type AuthStorageDriver,
} from '../_lib/authStore';

const RESEND_API_URL = 'https://api.resend.com/emails';
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS_PER_CHALLENGE = 5;
const verifyAttemptCounts = new Map<string, number>();

interface EmailOtpPayload {
  email: string;
  exp: number;
  nonce: string;
  codeHash: string;
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u: string): string {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return bytesToHex(digest);
}

async function getSigningSecretHex(env: Record<string, string | undefined>): Promise<string | null> {
  const explicit = (env.OTP_SIGNING_SECRET || '').trim();
  if (explicit.length >= 16) return sha256Hex(`pf-otp-key-v1:${explicit}`);
  const resendKey = (env.RESEND_API_KEY || '').trim();
  if (resendKey) return sha256Hex(`pf-otp-resend-derived-v1:${resendKey}`);
  return null;
}

async function hmacSha256Hex(secretHex: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secretHex),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return bytesToHex(sig);
}

function generateSixDigitOtp(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

function isValidEmail(email: string): boolean {
  return email.length >= 5 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export async function handleEmailOtpRequest(
  request: Request,
  options?: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    nowMs?: number;
    driver?: AuthStorageDriver;
  }
): Promise<Response> {
  const env = options?.env ?? process.env;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const nowMs = options?.nowMs ?? Date.now();
  const corsHeaders = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const resendApiKey = (env.RESEND_API_KEY || '').trim();
  const signingSecret = await getSigningSecretHex(env);
  const providerConfigured = Boolean(resendApiKey && signingSecret);

  if (request.method === 'GET') {
    return jsonResponse(
      { ok: true, configured: providerConfigured, provider: providerConfigured ? 'resend' : 'none' },
      200,
      corsHeaders
    );
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
  }

  let body: { action?: string; email?: string; code?: string; challengeToken?: string };
  try {
    body = (await request.json()) as { action?: string; email?: string; code?: string; challengeToken?: string };
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body', code: 'INVALID_BODY' }, 400, corsHeaders);
  }

  const action = (body.action || '').trim().toLowerCase();
  const cleanEmail = (body.email || '').trim().toLowerCase();

  if (action === 'status') {
    return jsonResponse(
      { ok: true, configured: providerConfigured, provider: providerConfigured ? 'resend' : 'none' },
      200,
      corsHeaders
    );
  }

  if (!isValidEmail(cleanEmail)) {
    return jsonResponse({ error: 'Valid email address is required.', code: 'INVALID_EMAIL' }, 400, corsHeaders);
  }

  const ip = extractClientIp(request);

  if (action === 'send') {
    if (!providerConfigured || !signingSecret) {
      return jsonResponse(
        {
          ok: false,
          configured: false,
          sent: false,
          code: 'EMAIL_PROVIDER_NOT_CONFIGURED',
          message:
            'Email verification codes are not enabled on this server yet (RESEND_API_KEY is not set). Your cloud vault remains encrypted locally.',
        },
        200,
        corsHeaders
      );
    }

    if (isRateLimited(`otp-send:${ip}:${cleanEmail}`, nowMs)) {
      return jsonResponse(
        { error: 'Too many verification code requests. Please wait a minute.', code: 'RATE_LIMITED' },
        429,
        corsHeaders
      );
    }

    const otp = generateSixDigitOtp();
    const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(12)));
    const exp = nowMs + OTP_TTL_MS;
    const codeHash = await sha256Hex(`${cleanEmail}:${otp}:${nonce}`);
    const payloadB64 = toBase64Url(JSON.stringify({ email: cleanEmail, exp, nonce, codeHash } satisfies EmailOtpPayload));
    const sig = await hmacSha256Hex(signingSecret, payloadB64);
    const challengeToken = `${payloadB64}.${sig}`;

    const fromAddress = (env.EMAIL_FROM || 'Personal Finance <onboarding@resend.dev>').trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Email delivery timed out.')), 7000);
    let sendRes: Response;
    try {
      sendRes = await fetchImpl(RESEND_API_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: fromAddress,
          to: [cleanEmail],
          subject: 'Personal Finance — Your Verification Code',
          text: `Your Personal Finance verification code is: ${otp}\n\nThis code expires in 10 minutes. Never share this code with anyone.`,
          html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;color:#0f172a">
            <h2 style="margin:0 0 8px">Verify your email for Personal Finance</h2>
            <p style="margin:0 0 16px;color:#475569">Enter this 6-digit verification code in the app:</p>
            <div style="font-size:28px;font-weight:800;letter-spacing:6px;background:#eff6ff;color:#1d4ed8;padding:12px 20px;border-radius:12px;display:inline-block">${otp}</div>
            <p style="margin:16px 0 0;font-size:12px;color:#64748b">Expires in 10 minutes. If you did not request this, ignore this email.</p>
          </div>`,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          configured: true,
          sent: false,
          code: 'EMAIL_SEND_FAILED',
          message: (err as Error).message || 'Could not reach email provider.',
        },
        502,
        corsHeaders
      );
    } finally {
      clearTimeout(timer);
    }

    if (!sendRes.ok) {
      const errText = await sendRes.text().catch(() => sendRes.statusText);
      return jsonResponse(
        {
          ok: false,
          configured: true,
          sent: false,
          code: 'EMAIL_SEND_FAILED',
          message: `Email delivery rejected (${sendRes.status}): ${errText.slice(0, 180)}`,
        },
        502,
        corsHeaders
      );
    }

    return jsonResponse(
      { ok: true, configured: true, sent: true, challengeToken, expiresInSeconds: Math.round(OTP_TTL_MS / 1000) },
      200,
      corsHeaders
    );
  }

  if (action === 'verify') {
    if (!signingSecret) {
      return jsonResponse(
        { ok: false, verified: false, code: 'EMAIL_PROVIDER_NOT_CONFIGURED', error: 'OTP verification not configured.' },
        400,
        corsHeaders
      );
    }

    const rawCode = (body.code || '').trim();
    const challengeToken = (body.challengeToken || '').trim();
    if (!/^\d{6}$/.test(rawCode) || !challengeToken.includes('.')) {
      return jsonResponse(
        { ok: false, verified: false, error: 'Enter the 6-digit code from your email inbox.', code: 'INVALID_OTP' },
        400,
        corsHeaders
      );
    }

    const [payloadB64, sigHex] = challengeToken.split('.');
    if (!payloadB64 || !sigHex) {
      return jsonResponse({ ok: false, verified: false, error: 'Malformed verification token.' }, 400, corsHeaders);
    }

    const expectedSig = await hmacSha256Hex(signingSecret, payloadB64);
    if (!constantTimeEqualHex(sigHex, expectedSig)) {
      return jsonResponse({ ok: false, verified: false, error: 'Invalid verification token signature.' }, 401, corsHeaders);
    }

    let payload: EmailOtpPayload;
    try {
      payload = JSON.parse(fromBase64Url(payloadB64)) as EmailOtpPayload;
    } catch {
      return jsonResponse({ ok: false, verified: false, error: 'Corrupt verification token.' }, 400, corsHeaders);
    }

    if (payload.email !== cleanEmail) {
      return jsonResponse({ ok: false, verified: false, error: 'Email mismatch for verification code.' }, 400, corsHeaders);
    }
    if (nowMs > payload.exp) {
      return jsonResponse(
        { ok: false, verified: false, error: 'Verification code expired. Request a new code.', code: 'OTP_EXPIRED' },
        400,
        corsHeaders
      );
    }

    const attemptKey = `${ip}:${cleanEmail}:${payload.nonce}`;
    const attempts = verifyAttemptCounts.get(attemptKey) || 0;
    if (attempts >= MAX_VERIFY_ATTEMPTS_PER_CHALLENGE) {
      return jsonResponse(
        { ok: false, verified: false, error: 'Too many incorrect attempts. Request a new code.', code: 'RATE_LIMITED' },
        429,
        corsHeaders
      );
    }

    const candidateHash = await sha256Hex(`${cleanEmail}:${rawCode}:${payload.nonce}`);
    if (!constantTimeEqualHex(candidateHash, payload.codeHash)) {
      verifyAttemptCounts.set(attemptKey, attempts + 1);
      if (verifyAttemptCounts.size > 4000) verifyAttemptCounts.clear();
      return jsonResponse(
        { ok: false, verified: false, error: 'Incorrect 6-digit code. Check your inbox and retry.' },
        401,
        corsHeaders
      );
    }

    verifyAttemptCounts.delete(attemptKey);
    if (options?.driver) {
      await markServerEmailVerified(options.driver, cleanEmail);
    }
    return jsonResponse({ ok: true, verified: true, email: cleanEmail }, 200, corsHeaders);
  }

  return jsonResponse({ error: 'Unknown OTP action', code: 'UNKNOWN_ACTION' }, 400, corsHeaders);
}

export async function handleAuthRequest(
  request: Request,
  options?: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    driver?: AuthStorageDriver;
    nowMs?: number;
  }
): Promise<Response> {
  const env = options?.env ?? process.env;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const corsHeaders = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const match = url.pathname.match(/\/api\/auth\/([^/]+)\/?$/);
  const routeAction = match?.[1]?.toLowerCase() || '';

  let driver = options?.driver;
  if (!driver) {
    const kvConfig = getUpstashConfig(env);
    if (kvConfig) {
      driver = new UpstashAuthDriver(kvConfig, fetchImpl);
    }
  }

  if (routeAction === 'email-otp') {
    return handleEmailOtpRequest(request, { env, fetchImpl, nowMs: options?.nowMs, driver });
  }

  if (!driver) {
    return jsonResponse(
      {
        error:
          'Cloud account storage (KV_REST_API_URL / UPSTASH_REDIS_REST_URL) is not configured on this server.',
        code: 'AUTH_STORAGE_NOT_CONFIGURED',
      },
      503,
      corsHeaders
    );
  }

  try {
    if (routeAction === 'register') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }
      const body = (await request.json().catch(() => null)) as Record<string, string> | null;
      if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'INVALID_BODY' }, 400, corsHeaders);
      const { user, sessionToken } = await registerServerAccount(driver, request, body);
      return jsonResponse(
        { ok: true, user, sessionToken },
        201,
        { ...corsHeaders, 'Set-Cookie': buildSessionCookieHeader(sessionToken, request) }
      );
    }

    if (routeAction === 'login') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }
      const body = (await request.json().catch(() => null)) as { email?: string; password?: string } | null;
      if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'INVALID_BODY' }, 400, corsHeaders);
      const { user, sessionToken } = await loginServerAccount(driver, request, body);
      return jsonResponse(
        { ok: true, user, sessionToken },
        200,
        { ...corsHeaders, 'Set-Cookie': buildSessionCookieHeader(sessionToken, request) }
      );
    }

    if (routeAction === 'logout') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }
      await logoutServerAccount(driver, request);
      return jsonResponse(
        { ok: true },
        200,
        { ...corsHeaders, 'Set-Cookie': buildSessionCookieHeader('', request, true) }
      );
    }

    if (routeAction === 'me') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }
      const auth = await getAuthenticatedSessionUser(driver, request);
      if (!auth) {
        return jsonResponse({ authenticated: false, user: null }, 200, corsHeaders);
      }
      return jsonResponse(
        {
          authenticated: true,
          sessionToken: auth.token,
          user: {
            userId: auth.user.userId,
            email: auth.user.email,
            username: auth.user.username,
            displayName: auth.user.displayName,
            emailVerified: auth.user.emailVerified,
            vaultId: auth.user.vaultId,
            vaultSalt: auth.user.vaultSalt,
            passwordWrappedVaultKey: auth.user.passwordWrappedVaultKey,
            recoveryWrappedVaultKey: auth.user.recoveryWrappedVaultKey,
            createdAt: auth.user.createdAt,
            updatedAt: auth.user.updatedAt,
          },
        },
        200,
        corsHeaders
      );
    }

    if (routeAction === 'vault-keys') {
      if (request.method !== 'PATCH' && request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }
      const body = (await request.json().catch(() => null)) as Record<string, string> | null;
      if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'INVALID_BODY' }, 400, corsHeaders);
      const user = await updateServerAccountMetadata(driver, request, body);
      return jsonResponse({ ok: true, user }, 200, corsHeaders);
    }

    if (routeAction === 'password-reset') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
      }
      const body = (await request.json().catch(() => null)) as {
        action?: string;
        email?: string;
        code?: string;
        newPassword?: string;
        passwordWrappedVaultKey?: string;
      } | null;
      if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'INVALID_BODY' }, 400, corsHeaders);

      const subAction = (body.action || '').trim().toLowerCase();
      if (subAction === 'request') {
        const res = await requestPasswordResetChallenge(driver, request, body.email || '', {
          resendApiKey: env.RESEND_API_KEY,
          emailFrom: env.EMAIL_FROM,
          fetchImpl,
        });
        return jsonResponse(res, 200, corsHeaders);
      }
      if (subAction === 'confirm') {
        const { user, sessionToken } = await confirmPasswordReset(driver, body);
        return jsonResponse(
          { ok: true, user, sessionToken },
          200,
          { ...corsHeaders, 'Set-Cookie': buildSessionCookieHeader(sessionToken, request) }
        );
      }
      return jsonResponse({ error: 'Invalid password-reset action', code: 'UNKNOWN_ACTION' }, 400, corsHeaders);
    }

    return jsonResponse({ error: 'Auth endpoint not found', code: 'NOT_FOUND' }, 404, corsHeaders);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return jsonResponse({ error: err.message, code: err.code }, err.status, corsHeaders);
    }
    return jsonResponse(
      { error: (err as Error).message || 'Authentication error', code: 'AUTH_INTERNAL_ERROR' },
      500,
      corsHeaders
    );
  }
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleAuthRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleAuthRequest(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleAuthRequest(request);
}

export async function PATCH(request: Request): Promise<Response> {
  return handleAuthRequest(request);
}
