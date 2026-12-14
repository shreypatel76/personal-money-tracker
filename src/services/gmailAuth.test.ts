import { describe, it, expect } from 'vitest';
import {
  deriveGmailCloudVaultCredentials,
  isGmailDomain,
  isValidEmailAddress,
  normalizeEmailAddress,
  suggestUsernameFromEmail,
} from './gmailAuth';
import { isValidVaultId } from '../../api/_lib/relayStore';
import { handleEmailOtpRequest } from '../../api/auth/[action]';
import { deriveSyncKey, encryptChangeBatch, decryptChangeBatch } from './syncCrypto';

describe('Gmail Identity & Multi-Device Vault Derivation', () => {
  it('normalizes and validates Gmail addresses cleanly', () => {
    expect(normalizeEmailAddress('  Shrey.Patel76@Gmail.COM ')).toBe('shrey.patel76@gmail.com');
    expect(isValidEmailAddress('shrey@gmail.com')).toBe(true);
    expect(isValidEmailAddress('bad-email')).toBe(false);
    expect(isGmailDomain('user@gmail.com')).toBe(true);
    expect(isGmailDomain('user@googlemail.com')).toBe(true);
    expect(isGmailDomain('user@outlook.com')).toBe(false);
  });

  it('generates collision-free local handles from Gmail addresses', () => {
    expect(suggestUsernameFromEmail('Shrey.Patel@gmail.com', [])).toBe('shrey_patel');
    expect(suggestUsernameFromEmail('Shrey.Patel@gmail.com', ['shrey_patel'])).toBe('shrey_patel_2');
    expect(suggestUsernameFromEmail('Shrey@gmail.com', ['shrey', 'shrey_2'])).toBe('shrey_3');
  });

  it('derives deterministic zero-knowledge cloud vault credentials across devices', async () => {
    const first = await deriveGmailCloudVaultCredentials('Shrey.Test@Gmail.com', 'StrongVaultPass#99');
    const second = await deriveGmailCloudVaultCredentials('  shrey.test@gmail.com ', 'StrongVaultPass#99');
    const diffPass = await deriveGmailCloudVaultCredentials('shrey.test@gmail.com', 'DifferentPass#99');
    const diffEmail = await deriveGmailCloudVaultCredentials('other.test@gmail.com', 'StrongVaultPass#99');

    expect(first.email).toBe('shrey.test@gmail.com');
    expect(first.vaultId).toBe(second.vaultId);
    expect(first.secret).toBe(second.secret);
    expect(first.salt).toBe(second.salt);
    expect(first.vaultId.startsWith('gm_')).toBe(true);
    expect(isValidVaultId(first.vaultId)).toBe(true);

    expect(diffPass.vaultId).not.toBe(first.vaultId);
    expect(diffPass.secret).not.toBe(first.secret);
    expect(diffEmail.vaultId).not.toBe(first.vaultId);
    expect(diffEmail.secret).not.toBe(first.secret);
  });

  it('rejects invalid emails and short passphrases', async () => {
    await expect(deriveGmailCloudVaultCredentials('invalid', 'StrongVaultPass#99')).rejects.toThrow();
    await expect(deriveGmailCloudVaultCredentials('user@gmail.com', 'short')).rejects.toThrow();
  });

  it('handles >64 KB sync batch gzip compression/decompression without stream backpressure deadlock', async () => {
    const key = await deriveSyncKey('LargePayloadSecret#2026', '0123456789abcdef0123456789abcdef');
    const bigTransactions = Array.from({ length: 450 }, (_, idx) => ({
      id: `tx-${idx}`,
      userId: 'user-1',
      type: 'expense' as const,
      amountPaise: 1500 + idx,
      date: '2026-12-13',
      walletId: 'wallet-1',
      paymentMethod: 'Google Pay' as const,
      description: `Large dataset entry #${idx} padding=${'X'.repeat(80)}`,
      isDeleted: false,
      createdAt: '2026-12-13T10:00:00.000Z',
      updatedAt: '2026-12-13T10:00:00.000Z',
    }));

    const envelope = await encryptChangeBatch(
      {
        version: '1.0',
        cursor: '2026-12-13T10:00:00.000Z',
        deviceId: 'dev-1',
        deviceName: 'Vitest',
        timestamp: '2026-12-13T10:00:00.000Z',
        tables: { transactions: bigTransactions },
      },
      key,
      '0123456789abcdef0123456789abcdef',
      'gm_testlargevault',
      'dev-1'
    );
    expect(envelope.encoding).toBe('gzip+json');

    const decoded = await decryptChangeBatch(envelope, key);
    expect(decoded.tables.transactions).toHaveLength(450);
  });

  it('reports unconfigured email OTP honestly and validates signed 6-digit OTP when RESEND_API_KEY is set', async () => {
    const unconfRes = await handleEmailOtpRequest(
      new Request('https://example.vercel.app/api/auth/email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', email: 'shrey@gmail.com' }),
      }),
      { env: {} }
    );
    expect(unconfRes.status).toBe(200);
    const unconfJson = await unconfRes.json();
    expect(unconfJson.configured).toBe(false);
    expect(unconfJson.code).toBe('EMAIL_PROVIDER_NOT_CONFIGURED');

    let capturedCode = '';
    const mockFetch: typeof fetch = async (_url, init) => {
      const payload = JSON.parse(String(init?.body || '{}')) as { text?: string };
      const match = payload.text?.match(/\b(\d{6})\b/);
      capturedCode = match?.[1] || '';
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
    };

    const env = { RESEND_API_KEY: 're_test_key_123', OTP_SIGNING_SECRET: 'super_secret_signing_seed_value' };
    const sendRes = await handleEmailOtpRequest(
      new Request('https://example.vercel.app/api/auth/email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', email: 'shrey@gmail.com' }),
      }),
      { env, fetchImpl: mockFetch, nowMs: 1_700_000_000_000 }
    );
    const sendJson = await sendRes.json();
    expect(sendJson.sent).toBe(true);
    expect(capturedCode).toMatch(/^\d{6}$/);

    // Wrong code fails cleanly
    const badVerify = await handleEmailOtpRequest(
      new Request('https://example.vercel.app/api/auth/email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          email: 'shrey@gmail.com',
          code: capturedCode === '000000' ? '111111' : '000000',
          challengeToken: sendJson.challengeToken,
        }),
      }),
      { env, nowMs: 1_700_000_005_000 }
    );
    expect(badVerify.status).toBe(401);

    // Valid code verifies cleanly
    const okVerify = await handleEmailOtpRequest(
      new Request('https://example.vercel.app/api/auth/email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          email: 'shrey@gmail.com',
          code: capturedCode,
          challengeToken: sendJson.challengeToken,
        }),
      }),
      { env, nowMs: 1_700_000_005_000 }
    );
    const okJson = await okVerify.json();
    expect(okVerify.status).toBe(200);
    expect(okJson.verified).toBe(true);
  });
});
