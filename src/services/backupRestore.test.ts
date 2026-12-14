import { describe, it, expect } from 'vitest';
import { encryptData } from './crypto';
import {
  isEncryptedBackupText,
  parseAndValidateBackupPayload,
  remapValidatedBackupIds,
} from './backupRestore';

describe('Shared Backup Restore Validation', () => {
  it('validates and remaps recovered JSON backup rows safely while stripping prototype keys', async () => {
    const rawJson = JSON.stringify({
      app: 'PersonalFinance',
      wallets: [
        {
          id: 'w-1',
          userId: 'old-user',
          name: 'SBI',
          openingBalancePaise: 1000,
          currentBalancePaise: 1500,
        },
      ],
      transactions: [
        {
          id: 't-1',
          userId: 'old-user',
          amountPaise: 500,
          type: 'income',
        },
      ],
      investments: [{ id: 'inv-1', quantity: 2, averageBuyPricePaise: 10000 }],
    });

    const parsed = await parseAndValidateBackupPayload(rawJson, 'new-user-123');
    expect(parsed.wallets).toHaveLength(1);
    expect(parsed.wallets[0].userId).toBe('new-user-123');
    expect(parsed.transactions[0].userId).toBe('new-user-123');
    expect(parsed.investments[0].userId).toBe('new-user-123');
  });

  it('rejects malformed or tampered numeric values and prototype-polluting row IDs', async () => {
    await expect(
      parseAndValidateBackupPayload(JSON.stringify({ app: 'WrongApp', wallets: [], transactions: [] }), 'u1')
    ).rejects.toThrow();

    await expect(
      parseAndValidateBackupPayload(
        JSON.stringify({
          app: 'PersonalFinance',
          wallets: [{ id: '__proto__', openingBalancePaise: 0, currentBalancePaise: 0 }],
          transactions: [],
        }),
        'u1'
      )
    ).rejects.toThrow();

    await expect(
      parseAndValidateBackupPayload(
        JSON.stringify({
          app: 'PersonalFinance',
          wallets: [{ id: 'w-1', openingBalancePaise: 'bad', currentBalancePaise: 0 }],
          transactions: [],
        }),
        'u1'
      )
    ).rejects.toThrow();
  });

  it('decrypts encrypted .pfenc backups seamlessly during sign-in restore', async () => {
    const plain = JSON.stringify({
      app: 'PersonalFinance',
      wallets: [{ id: 'w-enc', openingBalancePaise: 5000, currentBalancePaise: 5000 }],
      transactions: [],
    });
    const encrypted = await encryptData(plain, 'RecoverPass#123');
    expect(isEncryptedBackupText(encrypted, 'backup.pfenc')).toBe(true);

    const parsed = await parseAndValidateBackupPayload(encrypted, 'target-u', 'RecoverPass#123', 'backup.pfenc');
    expect(parsed.wallets[0].id).toBe('w-enc');
    expect(parsed.wallets[0].userId).toBe('target-u');
  });

  it('remaps primary IDs and preserves foreign keys when restoring into another profile', async () => {
    const rawJson = JSON.stringify({
      app: 'PersonalFinance',
      wallets: [{ id: 'w-orig', name: 'SBI BANK', openingBalancePaise: 1000, currentBalancePaise: 500 }],
      expenseCategories: [{ id: 'cat-orig', name: 'FOOD', subcategories: ['Lunch'] }],
      savingsGoals: [{ id: 'g-orig', name: 'Laptop', targetAmountPaise: 50000 }],
      transactions: [
        {
          id: 'tx-orig',
          type: 'expense',
          amountPaise: 500,
          walletId: 'w-orig',
          categoryId: 'cat-orig',
          referenceId: 'g-orig',
        },
      ],
    });

    const parsed = await parseAndValidateBackupPayload(rawJson, 'target-profile-id');
    const remapped = remapValidatedBackupIds(parsed);

    expect(remapped.wallets[0].id).not.toBe('w-orig');
    expect(remapped.expenseCategories[0].id).not.toBe('cat-orig');
    expect(remapped.savingsGoals[0].id).not.toBe('g-orig');
    expect(remapped.transactions[0].id).not.toBe('tx-orig');

    // Foreign keys match new UUIDs cleanly
    expect(remapped.transactions[0].walletId).toBe(remapped.wallets[0].id);
    expect(remapped.transactions[0].categoryId).toBe(remapped.expenseCategories[0].id);
    expect(remapped.transactions[0].referenceId).toBe(remapped.savingsGoals[0].id);
  });
});
