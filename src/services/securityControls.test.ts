import { describe, it, expect } from 'vitest';
import { constantTimeEqual, decryptData, encryptData, hashPassword, verifyPassword } from './crypto';
import { validateRelayUrl, parsePairingFragment } from './vaultManager';
import { isValidVaultId } from '../../api/_lib/relayStore';
import { evaluateMathExpression } from '../ui/QuickAddSheet';

describe('Security Controls & Input Validation', () => {
  it('verifies passwords with constant-time comparison', async () => {
    const salt = '0123456789abcdef0123456789abcdef';
    const hash = await hashPassword('CorrectHorseBattery88!', salt);

    expect(await verifyPassword('CorrectHorseBattery88!', hash, salt)).toBe(true);
    expect(await verifyPassword('WrongPassphrase88!', hash, salt)).toBe(false);
    expect(await verifyPassword('CorrectHorseBattery88!', '', salt)).toBe(false);

    expect(constantTimeEqual('abcdef', 'abcdef')).toBe(true);
    expect(constantTimeEqual('abcdef', 'abcdeg')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });

  it('evaluates QuickAdd arithmetic expressions cleanly without Function/eval', () => {
    expect(evaluateMathExpression('100+50*2-10')).toBe('190');
    expect(evaluateMathExpression('12.50*2+5')).toBe('30');
    expect(evaluateMathExpression('-20+75.25')).toBe('55.25');
    expect(evaluateMathExpression('alert(1)')).toBe('1');
  });

  it('validates pairing & custom relay URLs and rejects SSRF / unsafe protocols', () => {
    expect(validateRelayUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateRelayUrl('data:text/html,hi').valid).toBe(false);
    expect(validateRelayUrl('http://169.254.169.254/latest/meta-data').valid).toBe(false);
    expect(validateRelayUrl('https://169.254.169.254').valid).toBe(false);
    expect(validateRelayUrl('http://0.0.0.0:3000').valid).toBe(false);
    expect(validateRelayUrl('http://user:pass@evil.example/relay').valid).toBe(false);
    expect(validateRelayUrl('http://untrusted-public.example/relay').valid).toBe(false);

    expect(validateRelayUrl('https://sync.example.com/').normalizedUrl).toBe('https://sync.example.com');
    expect(validateRelayUrl('http://192.168.1.45:3000/').valid).toBe(true);
    expect(validateRelayUrl('http://localhost:3000').valid).toBe(true);
  });

  it('rejects untrusted relay overrides inside QR pairing fragments and flags external HTTPS relays', () => {
    const ssrfUrl =
      'https://trusted.vercel.app/#p=2&v=VQ6EA-B2QEa5QKj9X1y0Tw&wk=abcdef&s=0123456789abcdef0123456789abcdef&r=' +
      encodeURIComponent('http://169.254.169.254');
    const parsedSsrf = parsePairingFragment(ssrfUrl);
    expect(parsedSsrf).not.toBeNull();
    expect(parsedSsrf?.rejectedRelayUrl).toBe('http://169.254.169.254');
    expect(parsedSsrf?.remoteUrl).toBe('https://trusted.vercel.app');

    const externalHttpsUrl =
      'https://trusted.vercel.app/#p=2&v=VQ6EA-B2QEa5QKj9X1y0Tw&wk=abcdef&s=0123456789abcdef0123456789abcdef&r=' +
      encodeURIComponent('https://external-relay.example.com');
    const parsedExt = parsePairingFragment(externalHttpsUrl);
    expect(parsedExt).not.toBeNull();
    expect(parsedExt?.remoteUrl).toBe('https://external-relay.example.com');
    expect(parsedExt?.isExternalRelay).toBe(true);
  });

  it('rejects prototype-polluting vaultIds and round-trips AES-GCM encrypted backup envelopes', async () => {
    expect(isValidVaultId('__proto__')).toBe(false);
    expect(isValidVaultId('constructor')).toBe(false);
    expect(isValidVaultId('prototype')).toBe(false);
    expect(isValidVaultId('hasOwnProperty')).toBe(false);
    expect(isValidVaultId('vault_valid_123456')).toBe(true);

    const sensitive = JSON.stringify({ wallets: [{ name: 'Secret Checking', balance: 50000 }] });
    const encrypted = await encryptData(sensitive, 'backup-secret-key-2026');
    expect(encrypted).toContain('AES-GCM-256');
    expect(encrypted).not.toContain('Secret Checking');
    expect(await decryptData(encrypted, 'backup-secret-key-2026')).toBe(sensitive);
  });
});
