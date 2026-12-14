import { describe, it, expect, beforeEach } from 'vitest';
import {
  MemoryAuthDriver,
  assertVaultOwnershipAccess,
  confirmPasswordReset,
  registerServerAccount,
  requestPasswordResetChallenge,
} from '../../api/_lib/authStore';
import { handleAuthRequest } from '../../api/auth/[action]';
import {
  generateVaultCredentials,
  normalizeRecoveryCode,
  unwrapVaultSecretWithCredential,
  validatePasswordStrength,
  wrapVaultSecretWithCredential,
} from './serverAuth';
import {
  isSoundEnabled,
  playAmountEntrySound,
  playExpenseAddedSound,
  playIncomeAddedSound,
  playTransactionSuccessSound,
  playWalletSwipeSound,
  resetSoundCooldownsForTest,
  setSoundEnabled,
  shouldTriggerSound,
} from '../utils/soundEffects';
import { evaluateMathExpression } from '../ui/QuickAddSheet';
import { computeWalletBalancesFromTransactions } from './balanceRecomputer';
import type { Transaction, Wallet } from '../types';

describe('Server Email Auth, Password Security & Vault Isolation', () => {
  let driver: MemoryAuthDriver;

  beforeEach(() => {
    driver = new MemoryAuthDriver();
  });

  it('enforces strong password rules on both client and server', async () => {
    expect(validatePasswordStrength('short').valid).toBe(false);
    expect(validatePasswordStrength('onlyletters').valid).toBe(false);
    expect(validatePasswordStrength('ValidPass1').valid).toBe(true);

    const weakReq = new Request('https://app.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'user@example.com',
        password: 'weakpassword',
      }),
    });
    const weakRes = await handleAuthRequest(weakReq, { driver });
    expect(weakRes.status).toBe(400);
    const weakBody = (await weakRes.json()) as { code: string };
    expect(weakBody.code).toBe('WEAK_PASSWORD');
  });

  it('registers, hashes passwords with PBKDF2, restores session via /me, and revokes on logout', async () => {
    const { vaultSecret, vaultSalt, recoveryCode } = generateVaultCredentials();
    const pwdWrap = await wrapVaultSecretWithCredential(vaultSecret, 'SecurePass#2026', vaultSalt);
    const recWrap = await wrapVaultSecretWithCredential(
      vaultSecret,
      normalizeRecoveryCode(recoveryCode),
      vaultSalt
    );

    const regReq = new Request('https://app.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'Shrey.User@Example.com',
        password: 'SecurePass#2026',
        displayName: 'Shrey Test',
        passwordWrappedVaultKey: pwdWrap,
        recoveryWrappedVaultKey: recWrap,
        vaultSalt,
      }),
    });

    const regRes = await handleAuthRequest(regReq, { driver });
    expect(regRes.status).toBe(201);
    const regCookie = regRes.headers.get('set-cookie') || '';
    expect(regCookie).toContain('pf_session=');
    expect(regCookie).toContain('HttpOnly');

    const regBody = (await regRes.json()) as {
      ok: boolean;
      sessionToken: string;
      user: { email: string; vaultId: string; userId: string; passwordWrappedVaultKey?: string };
    };
    expect(regBody.ok).toBe(true);
    expect(regBody.user.email).toBe('shrey.user@example.com');
    expect(regBody.user.vaultId.startsWith('usr_')).toBe(true);
    expect((regBody.user as Record<string, unknown>).passwordHash).toBeUndefined();

    // Duplicate registration must fail with 409
    const dupRes = await handleAuthRequest(
      new Request('https://app.example.com/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'shrey.user@example.com',
          password: 'SecurePass#2026',
        }),
      }),
      { driver }
    );
    expect(dupRes.status).toBe(409);

    // Wrong password login rejected with 401
    const badLogin = await handleAuthRequest(
      new Request('https://app.example.com/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'shrey.user@example.com', password: 'WrongPassword1' }),
      }),
      { driver }
    );
    expect(badLogin.status).toBe(401);

    // Valid login succeeds and unwraps the same E2EE vault secret on another device
    const goodLogin = await handleAuthRequest(
      new Request('https://app.example.com/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'shrey.user@example.com', password: 'SecurePass#2026' }),
      }),
      { driver }
    );
    expect(goodLogin.status).toBe(200);
    const loginBody = (await goodLogin.json()) as {
      sessionToken: string;
      user: { passwordWrappedVaultKey: string; vaultSalt: string };
    };
    const unwrappedOnDeviceB = await unwrapVaultSecretWithCredential(
      loginBody.user.passwordWrappedVaultKey,
      'SecurePass#2026',
      loginBody.user.vaultSalt
    );
    expect(unwrappedOnDeviceB).toBe(vaultSecret);

    // Session restoration via /me
    const meRes = await handleAuthRequest(
      new Request('https://app.example.com/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${loginBody.sessionToken}` },
      }),
      { driver }
    );
    const meJson = (await meRes.json()) as { authenticated: boolean; user?: { email: string } };
    expect(meJson.authenticated).toBe(true);
    expect(meJson.user?.email).toBe('shrey.user@example.com');

    // Logout revokes session server-side immediately
    const logoutRes = await handleAuthRequest(
      new Request('https://app.example.com/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${loginBody.sessionToken}` },
      }),
      { driver }
    );
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await handleAuthRequest(
      new Request('https://app.example.com/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${loginBody.sessionToken}` },
      }),
      { driver }
    );
    const afterJson = (await meAfterLogout.json()) as { authenticated: boolean };
    expect(afterJson.authenticated).toBe(false);
  });

  it('prevents cross-user financial vault access (401 unauthenticated, 403 different user)', async () => {
    const userA = await registerServerAccount(
      driver,
      new Request('https://app.example.com/api/auth/register', { method: 'POST' }),
      { email: 'alice@example.com', password: 'AlicePassword1!' }
    );
    const userB = await registerServerAccount(
      driver,
      new Request('https://app.example.com/api/auth/register', { method: 'POST' }),
      { email: 'bob@example.com', password: 'BobPassword1!' }
    );

    // Unauthenticated request to Alice's vault -> 401
    await expect(
      assertVaultOwnershipAccess(
        driver,
        new Request(`https://app.example.com/api/sync/${userA.user.vaultId}/pull`),
        userA.user.vaultId
      )
    ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });

    // Bob authenticated tries to access Alice's vault -> 403
    await expect(
      assertVaultOwnershipAccess(
        driver,
        new Request(`https://app.example.com/api/sync/${userA.user.vaultId}/pull`, {
          headers: { Authorization: `Bearer ${userB.sessionToken}` },
        }),
        userA.user.vaultId
      )
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN_VAULT_ACCESS' });

    // Alice accessing her own vault succeeds
    await expect(
      assertVaultOwnershipAccess(
        driver,
        new Request(`https://app.example.com/api/sync/${userA.user.vaultId}/pull`, {
          headers: { Authorization: `Bearer ${userA.sessionToken}` },
        }),
        userA.user.vaultId
      )
    ).resolves.toBeUndefined();
  });

  it('supports OTP forgot-password reset, invalidates old sessions, and preserves E2EE key via recovery phrase', async () => {
    const { vaultSecret, vaultSalt, recoveryCode } = generateVaultCredentials();
    const pwdWrap = await wrapVaultSecretWithCredential(vaultSecret, 'OriginalPass#9', vaultSalt);
    const recWrap = await wrapVaultSecretWithCredential(
      vaultSecret,
      normalizeRecoveryCode(recoveryCode),
      vaultSalt
    );

    const registered = await registerServerAccount(
      driver,
      new Request('https://app.example.com/api/auth/register', { method: 'POST' }),
      {
        email: 'recover@example.com',
        password: 'OriginalPass#9',
        passwordWrappedVaultKey: pwdWrap,
        recoveryWrappedVaultKey: recWrap,
        vaultSalt,
      }
    );

    let capturedOtp = '';
    const mockFetch: typeof fetch = async (_url, init) => {
      const payload = JSON.parse(String(init?.body || '{}')) as { text?: string };
      const match = String(payload.text || '').match(/\b(\d{6})\b/);
      if (match) capturedOtp = match[1];
      return new Response(JSON.stringify({ id: 'email-ok' }), { status: 200 });
    };

    const challenge = await requestPasswordResetChallenge(
      driver,
      new Request('https://app.example.com/api/auth/password-reset', { method: 'POST' }),
      'recover@example.com',
      { resendApiKey: 're_test_mock_key', fetchImpl: mockFetch }
    );
    expect(challenge.sent).toBe(true);
    expect(capturedOtp).toMatch(/^\d{6}$/);

    // Wrong OTP rejected
    await expect(
      confirmPasswordReset(driver, {
        email: 'recover@example.com',
        code: capturedOtp === '000000' ? '111111' : '000000',
        newPassword: 'BrandNewPass#88',
      })
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_OTP' });

    // Unwrap DEK with recovery code & re-wrap under new password
    const recoveredSecret = await unwrapVaultSecretWithCredential(
      challenge.recoveryWrappedVaultKey!,
      normalizeRecoveryCode(recoveryCode.toLowerCase()),
      challenge.vaultSalt!
    );
    expect(recoveredSecret).toBe(vaultSecret);
    const newPwdWrap = await wrapVaultSecretWithCredential(
      recoveredSecret,
      'BrandNewPass#88',
      challenge.vaultSalt!
    );

    const confirmRes = await confirmPasswordReset(driver, {
      email: 'recover@example.com',
      code: capturedOtp,
      newPassword: 'BrandNewPass#88',
      passwordWrappedVaultKey: newPwdWrap,
    });
    expect(confirmRes.user.emailVerified).toBe(true);

    // Pre-reset session token must now be invalidated by sessionEpoch rotation
    const oldMeRes = await handleAuthRequest(
      new Request('https://app.example.com/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${registered.sessionToken}` },
      }),
      { driver }
    );
    const oldMeBody = (await oldMeRes.json()) as { authenticated: boolean };
    expect(oldMeBody.authenticated).toBe(false);

    // New password + re-wrapped key unlocks same vaultSecret cleanly
    const unwrappedAfterReset = await unwrapVaultSecretWithCredential(
      confirmRes.user.passwordWrappedVaultKey!,
      'BrandNewPass#88',
      confirmRes.user.vaultSalt
    );
    expect(unwrappedAfterReset).toBe(vaultSecret);
  });
});

describe('Quick Sheet Math, Audio Feedback Safeguards & Balance Integrity', () => {
  it('evaluates Quick Sheet arithmetic expressions cleanly', () => {
    expect(evaluateMathExpression('120+45')).toBe('165');
    expect(evaluateMathExpression('500*2-100')).toBe('900');
    expect(evaluateMathExpression('99.50+0.50')).toBe('100');
  });

  it('deduplicates rapid sound triggers and respects Sound On/Off safely without AudioContext', () => {
    resetSoundCooldownsForTest();
    expect(shouldTriggerSound('income-added', 250)).toBe(true);
    expect(shouldTriggerSound('income-added', 250)).toBe(false);

    // Fallback when window/AudioContext is unavailable in headless/restricted environment
    expect(() => playAmountEntrySound('digit', 'income')).not.toThrow();
    expect(() => playAmountEntrySound('digit', 'expense')).not.toThrow();
    expect(() => playAmountEntrySound('operator', 'expense')).not.toThrow();
    expect(() => playAmountEntrySound('clear', 'expense')).not.toThrow();
    expect(() => playWalletSwipeSound('cycle')).not.toThrow();
    expect(() => playWalletSwipeSound('focus')).not.toThrow();
    expect(() => playIncomeAddedSound()).not.toThrow();
    expect(() => playExpenseAddedSound()).not.toThrow();
    expect(() => playTransactionSuccessSound()).not.toThrow();
    expect(() => setSoundEnabled(false)).not.toThrow();
    expect(typeof isSoundEnabled()).toBe('boolean');

    // Rapid cooldown dedup guards on entry and wallet card swap
    resetSoundCooldownsForTest();
    expect(shouldTriggerSound('amount-entry-expense-digit', 55)).toBe(true);
    expect(shouldTriggerSound('amount-entry-expense-digit', 55)).toBe(false);
    expect(shouldTriggerSound('wallet-swipe-cycle', 120)).toBe(true);
    expect(shouldTriggerSound('wallet-swipe-cycle', 120)).toBe(false);
  });

  it('recomputes combined account & migrated guest balances deterministically without overwriting existing entries', () => {
    const wallets: Wallet[] = [
      {
        id: 'w-main',
        userId: 'usr-1',
        name: 'SBI YONO Main',
        type: 'bank',
        openingBalancePaise: 100000,
        currentBalancePaise: 0,
        color: '#00539C',
        isArchived: false,
        isDeleted: false,
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];
    const combinedTxs: Transaction[] = [
      {
        id: 'tx-existing',
        userId: 'usr-1',
        type: 'income',
        amountPaise: 50000,
        date: '2026-12-10',
        walletId: 'w-main',
        paymentMethod: 'UPI',
        description: 'Existing salary bonus',
        isDeleted: false,
        createdAt: '2026-12-10T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
      },
      {
        id: 'tx-migrated-guest',
        userId: 'usr-1',
        type: 'expense',
        amountPaise: 25000,
        date: '2026-12-12',
        walletId: 'w-main',
        paymentMethod: 'UPI',
        description: 'Guest coffee entry',
        isDeleted: false,
        createdAt: '2026-12-12T00:00:00Z',
        updatedAt: '2026-12-12T00:00:00Z',
      },
    ];
    const [recomputed] = computeWalletBalancesFromTransactions(wallets, combinedTxs);
    expect(recomputed.currentBalancePaise).toBe(125000);
  });
});
