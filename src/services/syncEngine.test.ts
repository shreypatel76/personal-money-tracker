import { describe, it, expect, beforeEach } from 'vitest';
import {
  resolveRecordConflict,
  mergeRecordList,
  mergeAuditLogs,
} from './conflictEngine';
import {
  computeWalletBalancesFromTransactions,
  computeSavingsGoalBalances,
  detectPotentialDuplicateTransactions,
} from './balanceRecomputer';
import {
  deriveSyncKey,
  encryptChangeBatch,
  decryptChangeBatch,
} from './syncCrypto';
import { MemorySyncAdapter } from './syncAdapter';
import {
  secretToMnemonic,
  generateOneTimePairingPin,
  unwrapPairingSecret,
  parsePairingFragment,
  generateProtectedPairingUrl,
  generateProtectedManualCode,
  isPrivateLanHostname,
} from './vaultManager';
import {
  pbkdf2HmacSha256,
  aes256GcmEncrypt,
  aes256GcmDecrypt,
  sha256,
} from '../utils/cryptoPolyfill';
import type { Wallet, Transaction, SavingsGoal, DecryptedChangeBatch, SyncVault } from '../types';

interface TestSyncRecord {
  id: string;
  userId?: string;
  amountPaise?: number;
  version?: number;
  updatedAt?: string;
  createdAt?: string;
  deviceId?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

describe('Sync Engine - Conflict Resolution & LWW Logic', () => {
  const userId = 'user-test-123';

  it('resolves conflicts based on newer updatedAt timestamp', () => {
    const localRecord: TestSyncRecord = {
      id: 'tx-1',
      userId,
      amountPaise: 50000,
      updatedAt: '2026-11-28T10:00:00.000Z',
      deviceId: 'device-laptop',
    };

    const remoteRecord: TestSyncRecord = {
      id: 'tx-1',
      userId,
      amountPaise: 75000,
      updatedAt: '2026-11-28T10:05:00.000Z', // 5 minutes newer
      deviceId: 'device-phone',
    };

    const result = resolveRecordConflict(localRecord, remoteRecord, 'TRANSACTION', userId);
    expect(result.hasConflict).toBe(true);
    expect(result.winner.amountPaise).toBe(75000);
    expect(result.log?.winner).toBe('remote');
  });

  it('breaks timestamp ties deterministically using deviceId', () => {
    const localRecord: TestSyncRecord = {
      id: 'tx-2',
      userId,
      amountPaise: 10000,
      updatedAt: '2026-11-28T12:00:00.000Z',
      deviceId: 'device-apple',
    };

    const remoteRecord: TestSyncRecord = {
      id: 'tx-2',
      userId,
      amountPaise: 20000,
      updatedAt: '2026-11-28T12:00:00.000Z', // Identical timestamp
      deviceId: 'device-zebra', // Greater lexicographically
    };

    const result = resolveRecordConflict(localRecord, remoteRecord, 'TRANSACTION', userId);
    expect(result.hasConflict).toBe(true);
    expect(result.winner.amountPaise).toBe(20000);
    expect(result.log?.winner).toBe('remote');
  });

  it('ensures tombstones win over older edits', () => {
    const localEdit: TestSyncRecord = {
      id: 'tx-3',
      userId,
      amountPaise: 30000,
      isDeleted: false,
      updatedAt: '2026-11-28T09:00:00.000Z',
      deviceId: 'device-laptop',
    };

    const remoteTombstone: TestSyncRecord = {
      id: 'tx-3',
      userId,
      amountPaise: 30000,
      isDeleted: true,
      deletedAt: '2026-11-28T09:30:00.000Z',
      updatedAt: '2026-11-28T09:30:00.000Z', // Newer delete
      deviceId: 'device-phone',
    };

    const result = resolveRecordConflict(localEdit, remoteTombstone, 'TRANSACTION', userId);
    expect(result.winner.isDeleted).toBe(true);
    expect(result.log?.winner).toBe('remote');
  });

  it('allows newer edits to resurrect older tombstones', () => {
    const localTombstone: TestSyncRecord = {
      id: 'tx-4',
      userId,
      isDeleted: true,
      updatedAt: '2026-11-28T08:00:00.000Z',
      deviceId: 'device-laptop',
    };

    const remoteResurrected: TestSyncRecord = {
      id: 'tx-4',
      userId,
      isDeleted: false,
      amountPaise: 40000,
      updatedAt: '2026-11-28T09:00:00.000Z', // 1 hour newer
      deviceId: 'device-phone',
    };

    const result = resolveRecordConflict(localTombstone, remoteResurrected, 'TRANSACTION', userId);
    expect(result.winner.isDeleted).toBe(false);
    expect(result.winner.amountPaise).toBe(40000);
  });

  it('merges append-only audit logs by unique ID without duplicates', () => {
    const log1 = { id: 'log-1', timestamp: '2026-11-28T01:00:00Z', action: 'CREATE' };
    const log2 = { id: 'log-2', timestamp: '2026-11-28T02:00:00Z', action: 'UPDATE' };
    const log3 = { id: 'log-3', timestamp: '2026-11-28T03:00:00Z', action: 'DELETE' };

    const merged = mergeAuditLogs([log1, log2], [log2, log3]);
    expect(merged.length).toBe(3);
    expect(merged.map((m) => m.id)).toEqual(['log-1', 'log-2', 'log-3']);
  });
});

describe('Balance Recomputer - Mathematical Integer Paise Precision', () => {
  it('correctly calculates wallet balance matching paise-for-paise across all transaction types', () => {
    const walletA: Wallet = {
      id: 'w-1',
      userId: 'u-1',
      name: 'Main Bank',
      type: 'bank',
      openingBalancePaise: 1000000, // ₹10,000.00
      currentBalancePaise: 0,
      isArchived: false,
      isDeleted: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const walletB: Wallet = {
      id: 'w-2',
      userId: 'u-1',
      name: 'Cash',
      type: 'cash',
      openingBalancePaise: 500000, // ₹5,000.00
      currentBalancePaise: 0,
      isArchived: false,
      isDeleted: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const transactions: Transaction[] = [
      // Income: +₹2,500.50 (250050 paise)
      {
        id: 't-1',
        userId: 'u-1',
        type: 'income',
        amountPaise: 250050,
        walletId: 'w-1',
        paymentMethod: 'UPI',
        description: 'Freelance payment',
        date: '2026-11-28',
        isDeleted: false,
        createdAt: '2026-11-28T00:00:00Z',
        updatedAt: '2026-11-28T00:00:00Z',
      },
      // Expense: -₹850.25 (85025 paise)
      {
        id: 't-2',
        userId: 'u-1',
        type: 'expense',
        amountPaise: 85025,
        walletId: 'w-1',
        paymentMethod: 'UPI',
        description: 'Groceries',
        date: '2026-11-28',
        isDeleted: false,
        createdAt: '2026-11-28T00:00:00Z',
        updatedAt: '2026-11-28T00:00:00Z',
      },
      // Fuel Expense: -₹500.00 (50000 paise)
      {
        id: 't-3',
        userId: 'u-1',
        type: 'fuel',
        amountPaise: 50000,
        walletId: 'w-1',
        paymentMethod: 'UPI',
        description: 'Petrol',
        date: '2026-11-28',
        isDeleted: false,
        createdAt: '2026-11-28T00:00:00Z',
        updatedAt: '2026-11-28T00:00:00Z',
      },
      // Transfer: ₹1,000.00 (100000 paise) from w-1 to w-2
      {
        id: 't-4',
        userId: 'u-1',
        type: 'transfer',
        amountPaise: 100000,
        walletId: 'w-1',
        targetWalletId: 'w-2',
        paymentMethod: 'ATM Withdrawal',
        description: 'ATM Cash withdraw',
        date: '2026-11-28',
        isDeleted: false,
        createdAt: '2026-11-28T00:00:00Z',
        updatedAt: '2026-11-28T00:00:00Z',
      },
      // Goal allocation: -₹2,000.00 (200000 paise) from w-1
      {
        id: 't-5',
        userId: 'u-1',
        type: 'savings_allocation',
        amountPaise: 200000,
        walletId: 'w-1',
        paymentMethod: 'Internal Transfer',
        description: 'Reserved for Emergency Fund',
        referenceId: 'goal-emergency',
        date: '2026-11-28',
        isDeleted: false,
        createdAt: '2026-11-28T00:00:00Z',
        updatedAt: '2026-11-28T00:00:00Z',
      },
      // Deleted transaction: MUST NOT affect balance
      {
        id: 't-deleted',
        userId: 'u-1',
        type: 'expense',
        amountPaise: 999999,
        walletId: 'w-1',
        paymentMethod: 'UPI',
        description: 'Accidental input deleted',
        date: '2026-11-28',
        isDeleted: true,
        createdAt: '2026-11-28T00:00:00Z',
        updatedAt: '2026-11-28T00:00:00Z',
      },
    ];

    const computed = computeWalletBalancesFromTransactions([walletA, walletB], transactions);

    // Expected w-1: 1000000 + 250050 - 85025 - 50000 - 100000 - 200000 = 815025 paise (₹8,150.25)
    const resultA = computed.find((w) => w.id === 'w-1');
    expect(resultA?.currentBalancePaise).toBe(815025);

    // Expected w-2: 500000 + 100000 (transfer received) = 600000 paise (₹6,000.00)
    const resultB = computed.find((w) => w.id === 'w-2');
    expect(resultB?.currentBalancePaise).toBe(600000);
  });
});

describe('Encrypted Relay & End-to-End Encryption Flow', () => {
  const secret = 'test-pairing-secret-32-bytes-secure';
  const salt = '0123456789abcdef0123456789abcdef';
  const vaultId = 'vault-test-xyz';
  const deviceId = 'device-test-1';

  it('encrypts and decrypts change batches with AES-256-GCM zero loss', async () => {
    const key = await deriveSyncKey(secret, salt);

    const originalBatch: DecryptedChangeBatch = {
      version: '1.0',
      cursor: '2026-11-28T12:00:00.000Z',
      deviceId,
      timestamp: '2026-11-28T12:00:00.000Z',
      tables: {
        wallets: [
          {
            id: 'w-test',
            userId: 'u-1',
            name: 'Encrypted Wallet',
            type: 'phonepe',
            openingBalancePaise: 250000,
            currentBalancePaise: 250000,
            isArchived: false,
            isDeleted: false,
            createdAt: '2026-11-28T00:00:00Z',
            updatedAt: '2026-11-28T00:00:00Z',
          },
        ],
      },
    };

    const envelope = await encryptChangeBatch(originalBatch, key, salt, vaultId, deviceId);
    expect(envelope.ciphertext).toBeDefined();
    expect(envelope.iv.length).toBe(24); // 12 bytes = 24 hex chars
    expect(envelope.salt).toBe(salt);

    const decrypted = await decryptChangeBatch(envelope, key);
    expect(decrypted.tables.wallets?.length).toBe(1);
    expect(decrypted.tables.wallets?.[0].name).toBe('Encrypted Wallet');
    expect(decrypted.tables.wallets?.[0].openingBalancePaise).toBe(250000);
  });
});

describe('Two-Device Simulated Offline Edit & Synchronization Convergence', () => {
  const secret = 'shared-vault-pairing-secret-e2ee';
  const salt = 'abcdef0123456789abcdef0123456789';
  const vaultId = 'vault-convergence-test';

  it('simulates laptop and phone editing offline and converging to identical paise data', async () => {
    const relay = new MemorySyncAdapter();
    const key = await deriveSyncKey(secret, salt);

    // Initial Shared State on both devices: Wallet with ₹10,000.00 (1000000 paise)
    const initialWallet: Wallet = {
      id: 'shared-wallet',
      userId: 'user-shared',
      name: 'Salary Account',
      type: 'bank',
      openingBalancePaise: 1000000,
      currentBalancePaise: 1000000,
      isArchived: false,
      isDeleted: false,
      createdAt: '2026-11-28T08:00:00Z',
      updatedAt: '2026-11-28T08:00:00Z',
      deviceId: 'device-laptop',
    };

    // 1. Device A (Laptop) edits OFFLINE:
    // Adds Income ₹5,000.00 and Expense ₹2,000.00
    const laptopTxIncome: Transaction = {
      id: 'tx-laptop-income',
      userId: 'user-shared',
      type: 'income',
      amountPaise: 500000,
      walletId: 'shared-wallet',
      paymentMethod: 'Bank Transfer',
      description: 'Consulting Income',
      date: '2026-11-28',
      isDeleted: false,
      createdAt: '2026-11-28T09:00:00Z',
      updatedAt: '2026-11-28T09:00:00Z',
      deviceId: 'device-laptop',
    };

    const laptopTxExpense: Transaction = {
      id: 'tx-laptop-expense',
      userId: 'user-shared',
      type: 'expense',
      amountPaise: 200000,
      walletId: 'shared-wallet',
      paymentMethod: 'Debit Card',
      description: 'Electronics',
      date: '2026-11-28',
      isDeleted: false,
      createdAt: '2026-11-28T09:15:00Z',
      updatedAt: '2026-11-28T09:15:00Z',
      deviceId: 'device-laptop',
    };

    // Laptop pushes to relay
    const laptopBatch: DecryptedChangeBatch = {
      version: '1.0',
      cursor: '2026-11-28T09:15:00Z',
      deviceId: 'device-laptop',
      timestamp: '2026-11-28T09:15:00Z',
      tables: {
        transactions: [laptopTxIncome, laptopTxExpense],
      },
    };
    const laptopEnv = await encryptChangeBatch(laptopBatch, key, salt, vaultId, 'device-laptop');
    await relay.push(vaultId, laptopEnv);

    // 2. Device B (Phone) also edits OFFLINE:
    // Adds Expense ₹1,500.00 and Transfer ₹1,000.00
    const phoneTxExpense: Transaction = {
      id: 'tx-phone-expense',
      userId: 'user-shared',
      type: 'expense',
      amountPaise: 150000,
      walletId: 'shared-wallet',
      paymentMethod: 'PhonePe',
      description: 'Dinner',
      date: '2026-11-28',
      isDeleted: false,
      createdAt: '2026-11-28T09:30:00Z',
      updatedAt: '2026-11-28T09:30:00Z',
      deviceId: 'device-phone',
    };

    const phoneTxTransfer: Transaction = {
      id: 'tx-phone-transfer',
      userId: 'user-shared',
      type: 'transfer',
      amountPaise: 100000,
      walletId: 'shared-wallet',
      targetWalletId: 'cash-wallet',
      paymentMethod: 'ATM',
      description: 'Cash for market',
      date: '2026-11-28',
      isDeleted: false,
      createdAt: '2026-11-28T09:45:00Z',
      updatedAt: '2026-11-28T09:45:00Z',
      deviceId: 'device-phone',
    };

    // 3. Device B (Phone) reconnects and PULLS from relay
    const phonePull = await relay.pull(vaultId);
    expect(phonePull.envelopes.length).toBe(1);

    const decryptedFromLaptop = await decryptChangeBatch(phonePull.envelopes[0], key);
    expect(decryptedFromLaptop.tables.transactions?.length).toBe(2);

    // Phone merges laptop transactions with its local phone transactions
    const phoneLocalTxs = [phoneTxExpense, phoneTxTransfer];
    const { merged: phoneMergedTxs } = mergeRecordList(
      phoneLocalTxs,
      decryptedFromLaptop.tables.transactions || [],
      'TRANSACTION',
      'user-shared'
    );
    expect(phoneMergedTxs.length).toBe(4);

    // Phone pushes its changes to relay
    const phoneBatch: DecryptedChangeBatch = {
      version: '1.0',
      cursor: '2026-11-28T09:45:00Z',
      deviceId: 'device-phone',
      timestamp: '2026-11-28T09:45:00Z',
      tables: {
        transactions: [phoneTxExpense, phoneTxTransfer],
      },
    };
    const phoneEnv = await encryptChangeBatch(phoneBatch, key, salt, vaultId, 'device-phone');
    await relay.push(vaultId, phoneEnv);

    // 4. Device A (Laptop) PULLS from relay since cursor 09:15:00Z
    const laptopPull = await relay.pull(vaultId, '2026-11-28T09:15:00Z');
    expect(laptopPull.envelopes.length).toBe(1);

    const decryptedFromPhone = await decryptChangeBatch(laptopPull.envelopes[0], key);
    expect(decryptedFromPhone.tables.transactions?.length).toBe(2);

    // Laptop merges phone transactions with its local transactions
    const laptopLocalTxs = [laptopTxIncome, laptopTxExpense];
    const { merged: laptopMergedTxs } = mergeRecordList(
      laptopLocalTxs,
      decryptedFromPhone.tables.transactions || [],
      'TRANSACTION',
      'user-shared'
    );
    expect(laptopMergedTxs.length).toBe(4);

    // 5. CONVERGENCE VERIFICATION:
    // Both devices recompute wallet balances deterministically
    const laptopFinalWallets = computeWalletBalancesFromTransactions([initialWallet], laptopMergedTxs);
    const phoneFinalWallets = computeWalletBalancesFromTransactions([initialWallet], phoneMergedTxs);

    // Formula:
    // Initial: 10,000.00 (1000000 paise)
    // + Income: 5,000.00 (500000 paise)
    // - Expense: 2,000.00 (200000 paise)
    // - Expense: 1,500.00 (150000 paise)
    // - Transfer: 1,000.00 (100000 paise)
    // Net: 1000000 + 500000 - 200000 - 150000 - 100000 = 1050000 paise (₹10,500.00)
    expect(laptopFinalWallets[0].currentBalancePaise).toBe(1050000);
    expect(phoneFinalWallets[0].currentBalancePaise).toBe(1050000);

    // Exact parity down to the paise!
    expect(laptopFinalWallets[0].currentBalancePaise).toEqual(phoneFinalWallets[0].currentBalancePaise);
  });

  it('ensures higher monotonic version wins even if device clock is skewed backward', () => {
    // Phone's clock was set 2 hours in the past due to bad NTP, but version was incremented
    const laptopV1: TestSyncRecord = {
      id: 'tx-skew',
      userId: 'user-shared',
      version: 1,
      amountPaise: 10000,
      updatedAt: '2026-11-28T14:00:00.000Z',
      deviceId: 'device-laptop',
    };

    const phoneV2ClockSkewed: TestSyncRecord = {
      id: 'tx-skew',
      userId: 'user-shared',
      version: 2, // Newer version edit
      amountPaise: 25000,
      updatedAt: '2026-11-28T12:00:00.000Z', // 2 hours older timestamp due to clock skew
      deviceId: 'device-phone',
    };

    const result = resolveRecordConflict(laptopV1, phoneV2ClockSkewed, 'TRANSACTION', 'user-shared');
    expect(result.winner.version).toBe(2);
    expect(result.winner.amountPaise).toBe(25000);
    expect(result.log?.winner).toBe('remote');
    expect(result.log?.details).toContain('Remote monotonic version (2) is newer');
  });

  it('detects potential duplicate transactions entered independently on two devices', () => {
    const txA: Transaction = {
      id: 'tx-a',
      userId: 'user-shared',
      type: 'expense',
      amountPaise: 50000,
      walletId: 'w-1',
      date: '2026-11-28',
      description: 'Coffee',
      paymentMethod: 'UPI',
      isDeleted: false,
      createdAt: '2026-11-28T10:00:00Z',
      updatedAt: '2026-11-28T10:00:00Z',
      deviceId: 'device-laptop',
    };

    const txB: Transaction = {
      id: 'tx-b',
      userId: 'user-shared',
      type: 'expense',
      amountPaise: 50000, // Same amount
      walletId: 'w-1',    // Same wallet
      date: '2026-11-28',  // Same date
      description: 'Coffee',
      paymentMethod: 'UPI',
      isDeleted: false,
      createdAt: '2026-11-28T10:02:00Z',
      updatedAt: '2026-11-28T10:02:00Z',
      deviceId: 'device-phone', // Different device
    };

    const duplicates = detectPotentialDuplicateTransactions([txA, txB]);
    expect(duplicates.length).toBe(1);
    expect(duplicates[0].map((t) => t.id)).toEqual(['tx-a', 'tx-b']);
  });

  it('generates 12-word recovery mnemonic and random 6-digit One-Time pairing PINs', () => {
    const secret = 'e2ee-test-secret-bytes-super-safe-32';
    const mnemonic = secretToMnemonic(secret);
    const words = mnemonic.split(' ');
    expect(words.length).toBe(12);

    const pin1 = generateOneTimePairingPin();
    expect(pin1).toMatch(/^\d{6}$/);
    expect(Number(pin1)).toBeGreaterThanOrEqual(100000);
    expect(Number(pin1)).toBeLessThanOrEqual(999999);
  });

  it('enforces expiration and flags legacy unencrypted pairing invitations as insecure', () => {
    const expiredTimestamp = Date.now() - 60000; // 1 minute in the past
    const expiredHash = `#pair?v=v1&k=secret123&s=salt123&r=url&u=User&exp=${expiredTimestamp}`;
    const parsedExpired = parsePairingFragment(expiredHash);
    expect(parsedExpired?.isExpired).toBe(true);
    expect(parsedExpired?.isLegacyInsecure).toBe(true);

    const validTimestamp = Date.now() + 600000; // 10 minutes in the future
    const validHash = `#pair?v=v1&k=secret123&s=salt123&r=url&u=User&exp=${validTimestamp}`;
    const parsedValid = parsePairingFragment(validHash);
    expect(parsedValid?.isExpired).toBe(false);
    expect(parsedValid?.isLegacyInsecure).toBe(true);
  });

  it('encrypts QR secrets with ephemeral One-Time PIN and rejects wrong PIN without leaking plaintext secrets', async () => {
    const vault: SyncVault = {
      vaultId: '550e8400-e29b-41d4-a716-446655440000',
      userId: 'user-1',
      syncKeyHash: 'hash123',
      salt: '0123456789abcdef0123456789abcdef',
      remoteUrl: 'http://192.168.1.42:3000',
      createdAt: '2026-11-28T00:00:00Z',
    };
    const secret = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
    const oneTimePin = '492817';

    const url = await generateProtectedPairingUrl({
      vault,
      secret,
      userName: 'Shrey',
      oneTimePin,
      originOverride: 'http://192.168.1.42:3000',
    });
    expect(url.startsWith('http://192.168.1.42:3000/#p=2&')).toBe(true);
    expect(url).not.toContain('localhost');
    expect(url).not.toContain(secret);
    expect(url).not.toContain(oneTimePin);
    expect(url).not.toContain('pin=');

    const parsedFromUrl = parsePairingFragment(url);
    expect(parsedFromUrl?.vaultId).toBe(vault.vaultId);
    expect(parsedFromUrl?.requiresPin).toBe(true);
    expect(parsedFromUrl?.isLegacyInsecure).toBe(false);
    expect(parsedFromUrl?.secret).toBe('');
    expect(parsedFromUrl?.wrappedSecret).toBeTruthy();
    expect(parsedFromUrl?.isExpired).toBe(false);
    expect(parsedFromUrl?.remoteUrl).toBe('http://192.168.1.42:3000');

    // Correct One-Time PIN unwraps exact secret
    const unwrapped = await unwrapPairingSecret(
      parsedFromUrl!.wrappedSecret!,
      oneTimePin,
      parsedFromUrl!.vaultId
    );
    expect(unwrapped).toBe(secret);

    // Wrong PIN fails authentication cleanly
    await expect(
      unwrapPairingSecret(parsedFromUrl!.wrappedSecret!, '000000', parsedFromUrl!.vaultId)
    ).rejects.toThrow();

    const code = await generateProtectedManualCode({
      vault,
      secret,
      userName: 'Shrey',
      oneTimePin,
      originOverride: 'http://192.168.1.42:3000',
    });
    expect(code.startsWith('PF2:')).toBe(true);
    expect(code).not.toContain(secret);

    const parsedFromCode = parsePairingFragment(code);
    expect(parsedFromCode?.vaultId).toBe(vault.vaultId);
    expect(parsedFromCode?.requiresPin).toBe(true);
    const unwrappedFromCode = await unwrapPairingSecret(
      parsedFromCode!.wrappedSecret!,
      oneTimePin,
      parsedFromCode!.vaultId
    );
    expect(unwrappedFromCode).toBe(secret);

    // Custom 4+ char single pairing password also wraps/unwraps cleanly
    const customPass = 'SinglePass#2026';
    const customUrl = await generateProtectedPairingUrl({
      vault,
      secret,
      userName: 'Shrey',
      oneTimePin: customPass,
      originOverride: 'http://192.168.1.42:3000',
    });
    expect(customUrl).not.toContain(customPass);
    const parsedCustom = parsePairingFragment(customUrl);
    expect(
      await unwrapPairingSecret(parsedCustom!.wrappedSecret!, customPass, parsedCustom!.vaultId)
    ).toBe(secret);

    await expect(
      unwrapPairingSecret(parsedCustom!.wrappedSecret!, 'abc', parsedCustom!.vaultId)
    ).rejects.toThrow();

    expect(isPrivateLanHostname('192.168.31.182')).toBe(true);
    expect(isPrivateLanHostname('10.0.0.5')).toBe(true);
    expect(isPrivateLanHostname('172.16.0.2')).toBe(true);
    expect(isPrivateLanHostname('my-app.pages.dev')).toBe(false);
  });

  it('interoperates bit-for-bit between pure-TS AES-256-GCM/PBKDF2 fallback and WebCrypto subtle', async () => {
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const secretBytes = enc.encode('lan-http-interoperability-passphrase');
    const saltBytes = enc.encode('0123456789abcdef');
    const iv = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const msg = enc.encode('{"amountPaise":125000,"note":"Pure TS <-> WebCrypto"}');

    // Derive with Pure TS vs WebCrypto Subtle
    const tsKeyBytes = pbkdf2HmacSha256(secretBytes, saltBytes, 1000, 32);
    const keyMaterial = await crypto.subtle.importKey('raw', secretBytes, { name: 'PBKDF2' }, false, ['deriveBits']);
    const subtleKeyBits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: 1000, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    expect(Array.from(tsKeyBytes)).toEqual(Array.from(new Uint8Array(subtleKeyBits)));

    // Compare SHA-256
    const tsHash = sha256(msg);
    const subtleHash = await crypto.subtle.digest('SHA-256', msg);
    expect(Array.from(tsHash)).toEqual(Array.from(new Uint8Array(subtleHash)));

    // Encrypt with Pure TS -> Decrypt with WebCrypto Subtle
    const tsCiphertext = aes256GcmEncrypt(tsKeyBytes, iv, msg);
    const aesKey = await crypto.subtle.importKey('raw', tsKeyBytes as unknown as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    const subtlePlain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, tsCiphertext as unknown as BufferSource);
    expect(dec.decode(subtlePlain)).toBe(dec.decode(msg));

    // Encrypt with WebCrypto Subtle -> Decrypt with Pure TS
    const subtleCipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, msg);
    const tsPlain = aes256GcmDecrypt(tsKeyBytes, iv, new Uint8Array(subtleCipher));
    expect(dec.decode(tsPlain)).toBe(dec.decode(msg));
  });

  it('unwraps laptop-generated QR URLs (#p=2) cleanly on non-HTTPS LAN origins without crypto.subtle', async () => {
    const vault: SyncVault = {
      vaultId: '6851dbd0-4f5a-4a62-8b3d-1234567890ab',
      userId: 'shrey-user-id',
      syncKeyHash: 'hash-abc',
      salt: 'fedcba9876543210fedcba9876543210',
      remoteUrl: 'http://192.168.31.182:3000',
      createdAt: '2026-12-06T00:00:00Z',
    };
    const secret = 'r9L8vK2pQm3nX7zA4wB6yC1dE5fG0hJ2kL8mN3pQ7rS';
    const pin = '728600';

    // Generate protected QR on laptop with native crypto.subtle
    const qrUrl = await generateProtectedPairingUrl({
      vault,
      secret,
      userName: 'SHREY',
      oneTimePin: pin,
      originOverride: 'http://192.168.31.182:3000',
    });

    const parsed = parsePairingFragment(qrUrl);
    expect(parsed).not.toBeNull();
    expect(parsed!.wrappedSecret).toBeTruthy();

    // Simulate iPhone Safari over plain HTTP LAN IP where crypto.subtle is undefined
    const cryptoObj = globalThis.crypto as Crypto;
    const originalDescriptor = Object.getOwnPropertyDescriptor(cryptoObj, 'subtle');
    const protoDescriptor = !originalDescriptor
      ? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(cryptoObj), 'subtle')
      : undefined;

    Object.defineProperty(cryptoObj, 'subtle', {
      configurable: true,
      get: () => undefined,
    });

    try {
      const unwrappedOnPhone = await unwrapPairingSecret(parsed!.wrappedSecret!, pin, parsed!.vaultId);
      expect(unwrappedOnPhone).toBe(secret);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(cryptoObj, 'subtle', originalDescriptor);
      } else {
        delete (cryptoObj as unknown as { subtle?: SubtleCrypto }).subtle;
        if (protoDescriptor) {
          Object.defineProperty(Object.getPrototypeOf(cryptoObj), 'subtle', protoDescriptor);
        }
      }
    }
  });
});
