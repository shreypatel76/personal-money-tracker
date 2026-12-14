import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { db, seedUserData } from '../db';
import { generateSalt, hashPassword, verifyPassword } from '../services/crypto';
import { logAudit } from '../services/auditLogger';
import {
  clearSessionVaultSecret,
  getSessionVaultSecret,
  persistEncryptedVaultSecret,
  persistQuickPinEncryptedSecret,
  resolveEffectiveRelayUrl,
  unlockEncryptedVaultSecret,
} from '../services/vaultManager';
import { getDeviceId, getDeviceName } from '../services/device';
import { hashSyncSecret } from '../services/syncCrypto';
import { clearPreSyncBackup, executeSync } from '../services/syncEngine';
import {
  clearServerSessionState,
  confirmServerPasswordReset,
  fetchServerSessionMe,
  generateVaultCredentials,
  loginOnServer,
  logoutFromServer,
  normalizeRecoveryCode,
  registerOnServer,
  requestServerPasswordReset,
  unwrapVaultSecretWithCredential,
  validatePasswordStrength,
  wrapVaultSecretWithCredential,
} from '../services/serverAuth';
import {
  detectGuestMigrationCandidate,
  migrateGuestDataToAccount,
  type GuestMigrationSummary,
} from '../services/guestMigration';
import { setSoundEnabled } from '../utils/soundEffects';
import {
  configureGmailCloudVaultAndSync,
  isValidEmailAddress,
  normalizeEmailAddress,
  provisionGmailCloudVaultLocal,
  suggestUsernameFromEmail,
  syncGmailCloudVaultBounded,
} from '../services/gmailAuth';
import {
  isEncryptedBackupText,
  parseAndValidateBackupPayload,
  restoreBackupIntoUser,
} from '../services/backupRestore';
import type { User, UserSettings } from '../types';

export interface GmailLinkResult {
  success: boolean;
  vaultId?: string;
  serverSynced?: boolean;
  synced?: boolean;
  recoveryCode?: string;
  syncMessage?: string;
  error?: string;
}

export interface GmailContinueResult {
  success: boolean;
  mode?: 'signed_in' | 'created' | 'synced_from_cloud';
  userId?: string;
  recoveryCode?: string;
  syncMessage?: string;
  error?: string;
}

export interface EmailAuthResult {
  success: boolean;
  userId?: string;
  user?: User;
  recoveryCode?: string;
  pulledCount?: number;
  syncMessage?: string;
  error?: string;
}

export interface PasswordResetRequestResult {
  ok: boolean;
  configured: boolean;
  sent: boolean;
  recoveryWrappedVaultKey?: string;
  vaultSalt?: string;
  message: string;
  error?: string;
}

interface AuthContextType {
  currentUser: User | null;
  usersList: User[];
  isLoading: boolean;
  isLocked: boolean;
  userSettings: UserSettings | null;
  pendingRecoveryInfo: { email: string; recoveryCode: string } | null;
  dismissPendingRecoveryInfo: () => void;
  registerUser: (params: {
    username: string;
    displayName: string;
    password: string;
    isDemo?: boolean;
    skipSeed?: boolean;
    deferActivate?: boolean;
    email?: string;
    avatarUrl?: string;
    authProvider?: 'local' | 'gmail';
    googleSub?: string;
    cloudVaultId?: string;
  }) => Promise<{ success: boolean; userId?: string; user?: User; error?: string }>;
  loginUser: (userId: string, password: string) => Promise<{ success: boolean; error?: string }>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<EmailAuthResult>;
  loginWithEmail: (params: { email: string; password: string }) => Promise<EmailAuthResult>;
  requestPasswordReset: (email: string) => Promise<PasswordResetRequestResult>;
  confirmPasswordReset: (params: {
    email: string;
    code: string;
    newPassword: string;
    recoveryCode?: string;
    recoveryWrappedVaultKey?: string;
    vaultSalt?: string;
  }) => Promise<EmailAuthResult>;
  enterGuestMode: () => Promise<{ success: boolean; userId?: string; error?: string }>;
  checkGuestMigrationCandidate: (targetUserId: string) => Promise<GuestMigrationSummary | null>;
  migrateGuestToCurrentAccount: (guestUserId: string) => Promise<{ migratedCount: number }>;
  discardGuestProfile: (guestUserId: string) => Promise<void>;
  linkGmailToCurrentUser: (params: {
    email: string;
    passphrase: string;
    cloudPassword?: string;
    googleSub?: string;
    avatarUrl?: string;
  }) => Promise<GmailLinkResult>;
  continueWithGmail: (params: {
    email: string;
    passphrase: string;
    displayName?: string;
    googleSub?: string;
    avatarUrl?: string;
    emailVerified?: boolean;
    isDemo?: boolean;
  }) => Promise<GmailContinueResult>;
  markEmailVerified: (verifiedEmail?: string) => Promise<void>;
  restoreAccountFromBackup: (params: {
    rawText: string;
    fileName?: string;
    backupDecryptPassphrase?: string;
    targetUserId?: string;
    username?: string;
    displayName?: string;
    password: string;
    gmailAddress?: string;
    googleSub?: string;
    avatarUrl?: string;
  }) => Promise<{ success: boolean; userId?: string; walletsCount?: number; transactionsCount?: number; error?: string }>;
  authorizePairedProfile: (userId: string, syncPasscode?: string) => Promise<{ success: boolean; error?: string }>;
  unlockApp: (password: string) => Promise<{ success: boolean; error?: string }>;
  lockApp: () => void;
  logout: () => void;
  changePassword: (
    oldPassword: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (displayName: string) => Promise<{ success: boolean; error?: string }>;
  updateAvatar: (avatarUrl?: string) => Promise<{ success: boolean; error?: string }>;
  updateEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  updateQuickPin: (pin: string | null) => Promise<{ success: boolean; error?: string }>;
  updateSettings: (newSettings: Partial<UserSettings>) => Promise<void>;
  reloadUserSettings: () => Promise<void>;
  refreshUsers: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [pendingRecoveryInfo, setPendingRecoveryInfo] = useState<{
    email: string;
    recoveryCode: string;
  } | null>(null);
  const dismissPendingRecoveryInfo = useCallback(() => setPendingRecoveryInfo(null), []);

  const AUTH_LOCK_STORAGE_KEY = 'pf_auth_lock_state_v1';
  const loadPersistedLockState = (): { count: number; lockUntilMs: number } => {
    if (typeof localStorage === 'undefined') return { count: 0, lockUntilMs: 0 };
    try {
      const raw = localStorage.getItem(AUTH_LOCK_STORAGE_KEY);
      if (!raw) return { count: 0, lockUntilMs: 0 };
      const parsed = JSON.parse(raw) as { count?: number; lockUntilMs?: number };
      const count = typeof parsed.count === 'number' && Number.isFinite(parsed.count) ? Math.max(0, parsed.count) : 0;
      const lockUntilMs =
        typeof parsed.lockUntilMs === 'number' && Number.isFinite(parsed.lockUntilMs)
          ? Math.max(0, parsed.lockUntilMs)
          : 0;
      return { count, lockUntilMs };
    } catch {
      return { count: 0, lockUntilMs: 0 };
    }
  };
  const savePersistedLockState = (state: { count: number; lockUntilMs: number }) => {
    if (typeof localStorage === 'undefined') return;
    try {
      if (state.count === 0 && state.lockUntilMs === 0) {
        localStorage.removeItem(AUTH_LOCK_STORAGE_KEY);
      } else {
        localStorage.setItem(AUTH_LOCK_STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // ignore storage unavailable
    }
  };

  const lockTimerRef = useRef<NodeJS.Timeout | null>(null);
  const failedAuthRef = useRef<{ count: number; lockUntilMs: number }>(loadPersistedLockState());

  const getRateLimitError = () => {
    const persisted = loadPersistedLockState();
    if (persisted.lockUntilMs > failedAuthRef.current.lockUntilMs) {
      failedAuthRef.current = persisted;
    }
    const now = Date.now();
    if (failedAuthRef.current.lockUntilMs > now) {
      const secs = Math.ceil((failedAuthRef.current.lockUntilMs - now) / 1000);
      return `Too many failed attempts. Try again in ${secs}s.`;
    }
    return null;
  };

  const recordFailedAttempt = () => {
    failedAuthRef.current.count += 1;
    if (failedAuthRef.current.count >= 5) {
      const penaltySec = Math.min(300, 15 * Math.pow(2, failedAuthRef.current.count - 5));
      failedAuthRef.current.lockUntilMs = Date.now() + penaltySec * 1000;
    }
    savePersistedLockState(failedAuthRef.current);
  };

  const clearFailedAttempts = () => {
    failedAuthRef.current.count = 0;
    failedAuthRef.current.lockUntilMs = 0;
    savePersistedLockState(failedAuthRef.current);
  };

  const refreshUsers = useCallback(async () => {
    try {
      const users = await db.users.toArray();
      setUsersList(users);
      return;
    } catch (e) {
      console.error('Failed to load users:', e);
    }
  }, []);

  const loadUserSettings = useCallback(async (userId: string) => {
    try {
      const settings = await db.settings.get(userId);
      if (settings) {
        setUserSettings(settings);
        setSoundEnabled(settings.soundEnabled ?? true);
      }
    } catch (e) {
      console.error('Failed to load user settings:', e);
    }
  }, []);

  // Initialize: Load users from IndexedDB and resume active tab or HttpOnly server session
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const [users, serverSession] = await Promise.all([
          db.users.toArray(),
          fetchServerSessionMe().catch(() => ({ authenticated: false as const })),
        ]);
        if (!isMounted) return;
        setUsersList(users);

        const activeUserId = sessionStorage.getItem('active_user_id');
        if (activeUserId) {
          const user = users.find((u) => u.id === activeUserId);
          if (user) {
            setCurrentUser(user);
            await loadUserSettings(user.id);
            return;
          }
        }

        if (serverSession.authenticated && serverSession.user) {
          const sUser = serverSession.user;
          let matched = users.find(
            (u) =>
              u.id === sUser.userId ||
              u.serverUserId === sUser.userId ||
              (u.email && normalizeEmailAddress(u.email) === normalizeEmailAddress(sUser.email))
          );
          if (!matched) {
            const now = new Date().toISOString();
            const newProfile: User = {
              id: sUser.userId,
              serverUserId: sUser.userId,
              username: sUser.username || sUser.email.split('@')[0],
              displayName: sUser.displayName || sUser.username,
              passwordHash: '',
              salt: '',
              email: sUser.email,
              emailVerified: sUser.emailVerified,
              cloudVaultId: sUser.vaultId,
              authProvider: sUser.email.endsWith('@gmail.com') ? 'gmail' : 'local',
              createdAt: sUser.createdAt || now,
              updatedAt: now,
            };
            await db.users.put(newProfile);
            await db.settings.put({
              userId: newProfile.id,
              theme: 'light',
              currency: 'INR',
              autoLockMinutes: 0,
              backupReminderDays: 7,
              soundEnabled: true,
              updatedAt: '1970-01-01T00:00:00.000Z',
            });
            matched = newProfile;
            setUsersList(await db.users.toArray());
          }
          setCurrentUser(matched);
          sessionStorage.setItem('active_user_id', matched.id);
          await loadUserSettings(matched.id);
        }
      } catch (err) {
        console.error('Init Auth error:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [loadUserSettings]);

  // Handle Inactivity Auto-Lock
  const resetInactivityTimer = useCallback(() => {
    if (lockTimerRef.current) {
      clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }

    if (!currentUser || isLocked || !userSettings || userSettings.autoLockMinutes === 0) {
      return;
    }

    const timeoutMs = userSettings.autoLockMinutes * 60 * 1000;
    lockTimerRef.current = setTimeout(() => {
      setIsLocked(true);
    }, timeoutMs);
  }, [currentUser, isLocked, userSettings]);

  useEffect(() => {
    const handleActivity = () => {
      resetInactivityTimer();
    };

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('touchstart', handleActivity);
    window.addEventListener('click', handleActivity);

    resetInactivityTimer();

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('click', handleActivity);
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    };
  }, [resetInactivityTimer]);

  const registerUser = async (params: {
    username: string;
    displayName: string;
    password: string;
    isDemo?: boolean;
    skipSeed?: boolean;
    deferActivate?: boolean;
    email?: string;
    avatarUrl?: string;
    authProvider?: 'local' | 'gmail';
    googleSub?: string;
    cloudVaultId?: string;
  }) => {
    try {
      const cleanUsername = params.username.trim().toLowerCase();
      if (!cleanUsername) {
        return { success: false, error: 'Username cannot be blank' };
      }
      const minPwdLen = params.skipSeed ? 6 : 8;
      if (params.password.length < minPwdLen) {
        return {
          success: false,
          error: params.skipSeed
            ? 'Pairing PIN/password must be at least 6 characters'
            : 'Master passphrase must be at least 8 characters',
        };
      }

      // Check duplicate username
      const existing = await db.users.where('username').equalsIgnoreCase(cleanUsername).first();
      if (existing) {
        return { success: false, error: 'Username already exists. Please choose another.' };
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(params.password, salt);
      const now = new Date().toISOString();
      const userId = crypto.randomUUID();
      const cleanEmail = params.email ? normalizeEmailAddress(params.email) : undefined;

      const newUser: User = {
        id: userId,
        username: cleanUsername,
        displayName: params.displayName.trim() || params.username,
        passwordHash,
        salt,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
        ...(params.authProvider ? { authProvider: params.authProvider } : {}),
        ...(params.googleSub ? { googleSub: params.googleSub } : {}),
        ...(cleanEmail && params.authProvider === 'gmail' ? { gmailLinkedAt: now } : {}),
        ...(params.cloudVaultId ? { cloudVaultId: params.cloudVaultId } : {}),
        createdAt: now,
        updatedAt: now,
      };

      await db.users.add(newUser);

      // Seed initial categories, wallets, vehicles and settings (unless pairing/cloud sync handles records)
      if (!params.skipSeed) {
        await seedUserData(userId, params.isDemo ?? false);
      }

      await logAudit({
        userId,
        entityType: 'USER_SETTINGS',
        entityId: userId,
        action: 'CREATE',
        details: `User profile created: ${newUser.displayName} (@${newUser.username})`,
      });

      if (!params.deferActivate) {
        await refreshUsers();
        setCurrentUser(newUser);
        sessionStorage.setItem('active_user_id', newUser.id);
        await loadUserSettings(newUser.id);
      }

      return { success: true, userId, user: newUser };
    } catch (err: unknown) {
      console.error('Registration failed:', err);
      return { success: false, error: (err as Error).message || 'Failed to create user' };
    }
  };

  const loginUser = async (userId: string, password: string) => {
    try {
      const rateLimitErr = getRateLimitError();
      if (rateLimitErr) {
        return { success: false, error: rateLimitErr };
      }

      const user = await db.users.get(userId);
      if (!user) {
        return { success: false, error: 'Profile not found' };
      }

      const valid = await verifyPassword(password, user.passwordHash, user.salt);
      if (!valid) {
        recordFailedAttempt();
        return { success: false, error: 'Incorrect password. Please try again.' };
      }

      clearFailedAttempts();
      await unlockEncryptedVaultSecret(user.id, password);

      setCurrentUser(user);
      setIsLocked(false);
      sessionStorage.setItem('active_user_id', user.id);
      await loadUserSettings(user.id);

      await logAudit({
        userId: user.id,
        entityType: 'USER_SETTINGS',
        entityId: user.id,
        action: 'UPDATE',
        details: `User logged in: ${user.displayName}`,
      });

      return { success: true };
    } catch (err: unknown) {
      console.error('Login error:', err);
      return { success: false, error: (err as Error).message || 'Login failed' };
    }
  };

  const linkGmailToCurrentUser = async (params: {
    email: string;
    passphrase: string;
    cloudPassword?: string;
    googleSub?: string;
    avatarUrl?: string;
  }): Promise<GmailLinkResult> => {
    try {
      if (!currentUser) return { success: false, error: 'Not authenticated.' };
      const cleanEmail = normalizeEmailAddress(params.email);
      if (!isValidEmailAddress(cleanEmail)) {
        return { success: false, error: 'Enter a valid Gmail address (e.g. name@gmail.com).' };
      }
      if (!params.passphrase || params.passphrase.length < 8) {
        return { success: false, error: 'Enter your Master Passphrase (min 8 characters) to link Gmail cloud sync.' };
      }

      const validPwd = await verifyPassword(params.passphrase, currentUser.passwordHash, currentUser.salt);
      if (!validPwd) {
        return { success: false, error: 'Master Passphrase is incorrect. Verify your current password to link Gmail.' };
      }

      const allUsers = await db.users.toArray();
      const conflict = allUsers.find(
        (u) => u.id !== currentUser.id && u.email && normalizeEmailAddress(u.email) === cleanEmail
      );
      if (conflict) {
        return {
          success: false,
          error: `This Gmail is already linked to profile @${conflict.username} on this device.`,
        };
      }

      const serverPassword = (params.cloudPassword || params.passphrase).trim();
      const pwdStrength = validatePasswordStrength(serverPassword);
      if (!pwdStrength.valid) {
        return {
          success: false,
          error:
            pwdStrength.error ||
            'Cloud password must be at least 8 characters and include letters and a number or symbol.',
        };
      }

      const now = new Date().toISOString();
      const deviceId = getDeviceId();
      const deviceName = getDeviceName();
      const effectiveRelay = resolveEffectiveRelayUrl();

      // 1. Register or connect this Gmail on the backend Auth Server so it can be accessed anywhere anytime
      let serverUser = null as Awaited<ReturnType<typeof loginOnServer>>['user'] | null;
      let recoveryCode: string | undefined;
      let generatedSecret: string | undefined;
      let serverStatusMessage = '';

      try {
        try {
          const loginRes = await loginOnServer({ email: cleanEmail, password: serverPassword });
          serverUser = loginRes.user;
          if (serverUser.passwordWrappedVaultKey && serverUser.vaultSalt) {
            try {
              generatedSecret = await unwrapVaultSecretWithCredential(
                serverUser.passwordWrappedVaultKey,
                serverPassword,
                serverUser.vaultSalt
              );
            } catch {
              generatedSecret = generateVaultCredentials().vaultSecret;
            }
          }
        } catch {
          // Not signed in on server yet — attempt fresh registration
          const creds = generateVaultCredentials();
          generatedSecret = creds.vaultSecret;
          recoveryCode = creds.recoveryCode;
          const [passwordWrappedVaultKey, recoveryWrappedVaultKey] = await Promise.all([
            wrapVaultSecretWithCredential(creds.vaultSecret, serverPassword, creds.vaultSalt),
            wrapVaultSecretWithCredential(
              creds.vaultSecret,
              normalizeRecoveryCode(creds.recoveryCode),
              creds.vaultSalt
            ),
          ]);
          const regRes = await registerOnServer({
            email: cleanEmail,
            password: serverPassword,
            displayName: currentUser.displayName,
            username: currentUser.username,
            passwordWrappedVaultKey,
            recoveryWrappedVaultKey,
            vaultSalt: creds.vaultSalt,
          });
          serverUser = regRes.user;
        }
      } catch (srvErr: unknown) {
        const e = srvErr as { status?: number; code?: string; message?: string };
        if (e?.status === 409 || e?.code === 'EMAIL_ALREADY_REGISTERED') {
          return {
            success: false,
            error:
              'This Gmail is already registered on the server with a different password. Enter its Cloud Password or reset it via Forgot Password.',
          };
        }
        // Fallback when server storage (KV_REST_API_URL) or network is offline
        serverStatusMessage = e?.message || '';
      }

      if (serverUser && generatedSecret) {
        const syncKeyHash = await hashSyncSecret(generatedSecret);
        const existingVault = await db.syncVaults.get(serverUser.vaultId);
        const vaultRecord = {
          vaultId: serverUser.vaultId,
          userId: currentUser.id,
          syncKeyHash,
          salt: serverUser.vaultSalt,
          remoteUrl: effectiveRelay,
          lastSyncCursor: existingVault?.lastSyncCursor,
          lastPullCursor: existingVault?.lastPullCursor,
          createdAt: existingVault?.createdAt || now,
          lastSyncedAt: existingVault?.lastSyncedAt || '',
          pairedDevices: existingVault?.pairedDevices || [
            {
              deviceId,
              name: deviceName,
              pairedAt: now,
              lastSyncAt: now,
              isCurrent: true,
            },
          ],
          revokedDeviceIds: existingVault?.revokedDeviceIds || [],
        };
        await db.syncVaults.put(vaultRecord);
        await persistEncryptedVaultSecret(currentUser.id, generatedSecret, params.passphrase);

        const patch: Partial<User> = {
          email: cleanEmail,
          serverUserId: serverUser.userId,
          authProvider: 'gmail',
          emailVerified: Boolean(params.googleSub || currentUser.emailVerified || serverUser.emailVerified),
          gmailLinkedAt: now,
          cloudVaultId: serverUser.vaultId,
          updatedAt: now,
          ...(params.googleSub ? { googleSub: params.googleSub } : {}),
          ...(!currentUser.avatarUrl && params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
        };
        await db.users.update(currentUser.id, patch);
        setCurrentUser({ ...currentUser, ...patch });
        if (recoveryCode) {
          setPendingRecoveryInfo({ email: cleanEmail, recoveryCode });
        }
        await refreshUsers();

        await logAudit({
          userId: currentUser.id,
          entityType: 'USER_SETTINGS',
          entityId: currentUser.id,
          action: 'UPDATE',
          details: `Linked Gmail (${cleanEmail}) to anywhere-access cloud account (${serverUser.vaultId})`,
        });

        let synced = false;
        let syncMessage = 'Gmail linked to your server account.';
        try {
          const syncRes = await executeSync({
            vault: vaultRecord,
            secret: generatedSecret,
            forceFullPush: true,
          });
          synced = syncRes.success;
          syncMessage = syncRes.success
            ? `Anywhere access active — synced (${syncRes.pushedCount} pushed, ${syncRes.pulledCount} pulled).`
            : syncRes.error || syncMessage;
        } catch (syncErr) {
          syncMessage = (syncErr as Error).message || syncMessage;
        }

        return {
          success: true,
          vaultId: serverUser.vaultId,
          serverSynced: true,
          synced,
          recoveryCode,
          syncMessage,
        };
      }

      // 2. Fallback: Provision local/deterministic Gmail Cloud Vault when server storage is unavailable
      const { vault, vaultId, secret } = await provisionGmailCloudVaultLocal({
        userId: currentUser.id,
        email: cleanEmail,
        localLockPassphrase: params.passphrase,
        cloudPassphrase: serverPassword,
      });

      const patch: Partial<User> = {
        email: cleanEmail,
        authProvider: 'gmail',
        emailVerified: Boolean(params.googleSub),
        gmailLinkedAt: now,
        cloudVaultId: vaultId,
        updatedAt: now,
        ...(params.googleSub ? { googleSub: params.googleSub } : {}),
        ...(!currentUser.avatarUrl && params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
      };
      await db.users.update(currentUser.id, patch);
      setCurrentUser({ ...currentUser, ...patch });
      await refreshUsers();

      await logAudit({
        userId: currentUser.id,
        entityType: 'USER_SETTINGS',
        entityId: currentUser.id,
        action: 'UPDATE',
        details: `Linked Gmail account (${cleanEmail}) locally for cloud vault sync`,
      });

      const syncResult = await syncGmailCloudVaultBounded({
        vault,
        secret,
        forceFullPush: true,
        timeoutMs: 6000,
      });

      const syncMessage = syncResult.success
        ? `Synced to cloud vault (${syncResult.pushedCount} pushed, ${syncResult.pulledCount} pulled).`
        : serverStatusMessage || syncResult.error || 'Gmail linked locally; attach Upstash/Vercel KV for automatic online sync across devices.';

      return {
        success: true,
        vaultId,
        serverSynced: false,
        synced: syncResult.success,
        syncMessage,
      };
    } catch (err: unknown) {
      console.error('Link Gmail failed:', err);
      return { success: false, error: (err as Error).message || 'Failed to link Gmail account.' };
    }
  };

  const markEmailVerified = async (verifiedEmail?: string) => {
    if (!currentUser) return;
    const targetEmail = verifiedEmail ? normalizeEmailAddress(verifiedEmail) : currentUser.email;
    const now = new Date().toISOString();
    const patch: Partial<User> = {
      ...(targetEmail ? { email: targetEmail } : {}),
      emailVerified: true,
      updatedAt: now,
    };
    await db.users.update(currentUser.id, patch);
    setCurrentUser((prev) => (prev ? { ...prev, ...patch } : prev));
    await refreshUsers();
  };

  const continueWithGmail = async (params: {
    email: string;
    passphrase: string;
    displayName?: string;
    googleSub?: string;
    avatarUrl?: string;
    emailVerified?: boolean;
    isDemo?: boolean;
  }): Promise<GmailContinueResult> => {
    try {
      const rateLimitErr = getRateLimitError();
      if (rateLimitErr) {
        return { success: false, error: rateLimitErr };
      }

      const cleanEmail = normalizeEmailAddress(params.email);
      if (!isValidEmailAddress(cleanEmail)) {
        return { success: false, error: 'Enter a valid Gmail address (e.g. name@gmail.com).' };
      }
      if (!params.passphrase || params.passphrase.length < 8) {
        return { success: false, error: 'Vault passphrase must be at least 8 characters long.' };
      }

      // Unified Server-Auth First Path (ensures Continue with Gmail & Email Log In share the exact same account everywhere)
      const pwdPolicy = validatePasswordStrength(params.passphrase);
      if (pwdPolicy.valid) {
        try {
          const loginAttempt = await loginWithEmail({ email: cleanEmail, password: params.passphrase });
          if (loginAttempt.success && loginAttempt.userId) {
            if (params.emailVerified || params.googleSub || params.avatarUrl) {
              await db.users.update(loginAttempt.userId, {
                authProvider: 'gmail',
                ...(params.emailVerified || params.googleSub ? { emailVerified: true } : {}),
                ...(params.googleSub ? { googleSub: params.googleSub } : {}),
                ...(params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
                updatedAt: new Date().toISOString(),
              });
              await refreshUsers();
            }
            return {
              success: true,
              mode: loginAttempt.pulledCount && loginAttempt.pulledCount > 0 ? 'synced_from_cloud' : 'signed_in',
              userId: loginAttempt.userId,
              syncMessage: loginAttempt.syncMessage,
            };
          }

          // Server login returned 401: try registering unless email already exists on server with another password
          const allLocalCheck = await db.users.toArray();
          const matchedLocalOnly = allLocalCheck.find(
            (u) => u.email && normalizeEmailAddress(u.email) === cleanEmail && !u.serverUserId
          );

          if (!matchedLocalOnly) {
            const regAttempt = await registerWithEmail({
              email: cleanEmail,
              password: params.passphrase,
              displayName: params.displayName?.trim() || undefined,
            });
            if (regAttempt.success && regAttempt.userId) {
              if (params.emailVerified || params.googleSub || params.avatarUrl) {
                await db.users.update(regAttempt.userId, {
                  authProvider: 'gmail',
                  ...(params.emailVerified || params.googleSub ? { emailVerified: true } : {}),
                  ...(params.googleSub ? { googleSub: params.googleSub } : {}),
                  ...(params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
                  updatedAt: new Date().toISOString(),
                });
                await refreshUsers();
              }
              return {
                success: true,
                mode: 'created',
                userId: regAttempt.userId,
                recoveryCode: regAttempt.recoveryCode,
                syncMessage: regAttempt.syncMessage,
              };
            }
            if (
              regAttempt.error &&
              (regAttempt.error.toLowerCase().includes('already exists') ||
                regAttempt.error.toLowerCase().includes('log in instead'))
            ) {
              return {
                success: false,
                error:
                  'This Gmail account is already registered with a different password. Check your password or use Forgot Password on Log In.',
              };
            }
          }
        } catch {
          // Server unreachable / unconfigured — continue to local deterministic Gmail vault fallback cleanly
        }
      }

      const allUsers = await db.users.toArray();
      const existing = allUsers.find((u) => u.email && normalizeEmailAddress(u.email) === cleanEmail);

      if (existing) {
        const valid = await verifyPassword(params.passphrase, existing.passwordHash, existing.salt);
        if (!valid) {
          recordFailedAttempt();
          return {
            success: false,
            error: `Gmail matches local profile @${existing.username}, but the Master Passphrase is incorrect.`,
          };
        }
        clearFailedAttempts();

        const { vaultId, syncResult } = await configureGmailCloudVaultAndSync({
          userId: existing.id,
          email: cleanEmail,
          localLockPassphrase: params.passphrase,
          cloudPassphrase: params.passphrase,
          forceFullPush: false,
        });

        const now = new Date().toISOString();
        const patch: Partial<User> = {
          authProvider: 'gmail',
          cloudVaultId: vaultId,
          updatedAt: now,
          ...(params.emailVerified || params.googleSub ? { emailVerified: true } : {}),
          ...(params.googleSub && !existing.googleSub ? { googleSub: params.googleSub } : {}),
          ...(!existing.avatarUrl && params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
        };
        await db.users.update(existing.id, patch);

        const refreshed = { ...existing, ...patch };
        setCurrentUser(refreshed);
        setIsLocked(false);
        sessionStorage.setItem('active_user_id', existing.id);
        await loadUserSettings(existing.id);
        await refreshUsers();

        await logAudit({
          userId: existing.id,
          entityType: 'USER_SETTINGS',
          entityId: existing.id,
          action: 'UPDATE',
          details: `Signed in via Gmail (${cleanEmail})`,
        });

        return {
          success: true,
          mode: 'signed_in',
          userId: existing.id,
          syncMessage: syncResult.success
            ? `Signed in and synced (${syncResult.pulledCount} pulled, ${syncResult.pushedCount} pushed).`
            : syncResult.error,
        };
      }

      // Brand-new local device or fresh Gmail signup
      const username = suggestUsernameFromEmail(
        cleanEmail,
        allUsers.map((u) => u.username)
      );
      const regRes = await registerUser({
        username,
        displayName: (params.displayName || cleanEmail.split('@')[0] || 'Gmail User').trim(),
        password: params.passphrase,
        skipSeed: true,
        deferActivate: true,
        email: cleanEmail,
        avatarUrl: params.avatarUrl,
        authProvider: 'gmail',
        googleSub: params.googleSub,
      });

      if (!regRes.success || !regRes.userId || !regRes.user) {
        return { success: false, error: regRes.error || 'Failed to create Gmail profile.' };
      }

      const userId = regRes.userId;
      const { vaultId, syncResult: pullRes } = await configureGmailCloudVaultAndSync({
        userId,
        email: cleanEmail,
        localLockPassphrase: params.passphrase,
        cloudPassphrase: params.passphrase,
        forceFullPush: false,
      });

      let pulledRemote = pullRes.pulledCount > 0;
      const localWallets = await db.wallets.where('userId').equals(userId).count();
      if (localWallets === 0) {
        await seedUserData(userId, Boolean(params.isDemo));
        pulledRemote = false;
        if (pullRes.success) {
          await configureGmailCloudVaultAndSync({
            userId,
            email: cleanEmail,
            localLockPassphrase: params.passphrase,
            cloudPassphrase: params.passphrase,
            forceFullPush: true,
          });
        }
      }

      await db.users.update(userId, {
        cloudVaultId: vaultId,
        ...(params.emailVerified || params.googleSub ? { emailVerified: true } : {}),
      });
      const activeUser: User = {
        ...regRes.user,
        cloudVaultId: vaultId,
        ...(params.emailVerified || params.googleSub ? { emailVerified: true } : {}),
      };

      await refreshUsers();
      setCurrentUser(activeUser);
      setIsLocked(false);
      sessionStorage.setItem('active_user_id', userId);
      await loadUserSettings(userId);

      return {
        success: true,
        mode: pulledRemote ? 'synced_from_cloud' : 'created',
        userId,
        syncMessage: pulledRemote
          ? `Restored ${pullRes.pulledCount} synced records from your Gmail cloud vault.`
          : pullRes.success
          ? 'Created Gmail profile and synced to your cloud vault.'
          : pullRes.error,
      };
    } catch (err: unknown) {
      console.error('Continue with Gmail failed:', err);
      return { success: false, error: (err as Error).message || 'Gmail sign-in failed.' };
    }
  };

  const restoreAccountFromBackup = async (params: {
    rawText: string;
    fileName?: string;
    backupDecryptPassphrase?: string;
    targetUserId?: string;
    username?: string;
    displayName?: string;
    password: string;
    gmailAddress?: string;
    googleSub?: string;
    avatarUrl?: string;
  }): Promise<{ success: boolean; userId?: string; walletsCount?: number; transactionsCount?: number; error?: string }> => {
    try {
      if (!params.rawText.trim()) {
        return { success: false, error: 'Select a valid .json or .pfenc backup file first.' };
      }
      if (!params.password || params.password.length < 8) {
        return { success: false, error: 'Master passphrase must be at least 8 characters long.' };
      }

      const cleanGmail = params.gmailAddress ? normalizeEmailAddress(params.gmailAddress) : '';
      if (cleanGmail && !isValidEmailAddress(cleanGmail)) {
        return { success: false, error: 'Enter a valid Gmail address or leave Gmail blank.' };
      }

      const isEncrypted = isEncryptedBackupText(params.rawText, params.fileName);

      if (params.targetUserId) {
        const rateLimitErr = getRateLimitError();
        if (rateLimitErr) return { success: false, error: rateLimitErr };

        const existingUser = await db.users.get(params.targetUserId);
        if (!existingUser) return { success: false, error: 'Selected profile was not found.' };

        const validPwd = await verifyPassword(params.password, existingUser.passwordHash, existingUser.salt);
        if (!validPwd) {
          recordFailedAttempt();
          return { success: false, error: 'Incorrect Master Passphrase for the selected profile.' };
        }
        clearFailedAttempts();

        const validated = await parseAndValidateBackupPayload(
          params.rawText,
          existingUser.id,
          params.backupDecryptPassphrase,
          params.fileName
        );
        const restored = await restoreBackupIntoUser({
          userId: existingUser.id,
          validated,
          isEncrypted,
          sourceNote: `Recovered account backup from sign-in screen (${validated.wallets.length} wallets, ${validated.transactions.length} transactions)`,
        });

        await unlockEncryptedVaultSecret(existingUser.id, params.password);
        let activeUser = existingUser;
        if (cleanGmail) {
          const { vaultId } = await configureGmailCloudVaultAndSync({
            userId: existingUser.id,
            email: cleanGmail,
            localLockPassphrase: params.password,
            cloudPassphrase: params.password,
            forceFullPush: true,
          });
          const now = new Date().toISOString();
          const patch: Partial<User> = {
            email: cleanGmail,
            authProvider: 'gmail',
            gmailLinkedAt: now,
            cloudVaultId: vaultId,
            updatedAt: now,
            ...(params.googleSub ? { googleSub: params.googleSub } : {}),
            ...(!existingUser.avatarUrl && params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
          };
          await db.users.update(existingUser.id, patch);
          activeUser = { ...existingUser, ...patch };
        }

        setCurrentUser(activeUser);
        setIsLocked(false);
        sessionStorage.setItem('active_user_id', activeUser.id);
        await loadUserSettings(activeUser.id);
        await refreshUsers();

        return {
          success: true,
          userId: activeUser.id,
          walletsCount: restored.walletsCount,
          transactionsCount: restored.transactionsCount,
        };
      }

      // Restore as a brand-new profile right on Sign-In / Sign-Up screen
      const cleanUsername = (params.username || '').trim().toLowerCase();
      if (!cleanUsername) {
        return { success: false, error: 'Enter a username for the recovered profile.' };
      }

      const regRes = await registerUser({
        username: cleanUsername,
        displayName: (params.displayName || cleanUsername).trim(),
        password: params.password,
        skipSeed: true,
        deferActivate: true,
        email: cleanGmail || undefined,
        avatarUrl: params.avatarUrl,
        authProvider: cleanGmail ? 'gmail' : 'local',
        googleSub: params.googleSub,
      });

      if (!regRes.success || !regRes.userId || !regRes.user) {
        return { success: false, error: regRes.error || 'Failed to create recovered profile.' };
      }

      const userId = regRes.userId;
      let validated;
      try {
        validated = await parseAndValidateBackupPayload(
          params.rawText,
          userId,
          params.backupDecryptPassphrase,
          params.fileName
        );
        const restored = await restoreBackupIntoUser({
          userId,
          validated,
          isEncrypted,
          sourceNote: `Created recovered profile from backup (${validated.wallets.length} wallets, ${validated.transactions.length} transactions)`,
        });

        await db.settings.put({
          userId,
          theme: 'light',
          currency: 'INR',
          autoLockMinutes: 0,
          backupReminderDays: 7,
          updatedAt: new Date().toISOString(),
        });

        let finalUser = regRes.user;
        if (cleanGmail) {
          const { vaultId } = await configureGmailCloudVaultAndSync({
            userId,
            email: cleanGmail,
            localLockPassphrase: params.password,
            cloudPassphrase: params.password,
            forceFullPush: true,
          });
          await db.users.update(userId, { cloudVaultId: vaultId });
          finalUser = { ...regRes.user, cloudVaultId: vaultId };
        }

        await refreshUsers();
        setCurrentUser(finalUser);
        setIsLocked(false);
        sessionStorage.setItem('active_user_id', userId);
        await loadUserSettings(userId);

        return {
          success: true,
          userId,
          walletsCount: restored.walletsCount,
          transactionsCount: restored.transactionsCount,
        };
      } catch (err) {
        await db.users.delete(userId);
        await refreshUsers();
        throw err;
      }
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message || 'Failed to restore account from backup.' };
    }
  };

  /**
   * Authorizes an already-paired local profile after verifying a single QR pairing PIN/password
   * via AES-256-GCM unwrap, optionally synchronizing its local lock passphrase to that single code.
   */
  const authorizePairedProfile = async (userId: string, syncPasscode?: string) => {
    try {
      const user = await db.users.get(userId);
      if (!user) {
        return { success: false, error: 'Profile not found' };
      }

      let activeUser = user;
      const cleanCode = syncPasscode?.trim();
      if (cleanCode && cleanCode.length >= 4) {
        const newSalt = generateSalt();
        const newHash = await hashPassword(cleanCode, newSalt);
        const now = new Date().toISOString();
        await db.users.update(user.id, {
          passwordHash: newHash,
          salt: newSalt,
          updatedAt: now,
        });
        activeUser = { ...user, passwordHash: newHash, salt: newSalt, updatedAt: now };
        await refreshUsers();
      }

      setCurrentUser(activeUser);
      setIsLocked(false);
      sessionStorage.setItem('active_user_id', activeUser.id);
      await loadUserSettings(activeUser.id);

      await logAudit({
        userId: activeUser.id,
        entityType: 'USER_SETTINGS',
        entityId: activeUser.id,
        action: 'UPDATE',
        details: `Paired device authorized cleanly for ${activeUser.displayName}`,
      });

      return { success: true };
    } catch (err: unknown) {
      console.error('Paired profile authorization error:', err);
      return { success: false, error: (err as Error).message || 'Authorization failed' };
    }
  };

  const registerWithEmail = async (params: {
    email: string;
    password: string;
    displayName?: string;
  }): Promise<EmailAuthResult> => {
    try {
      const cleanEmail = normalizeEmailAddress(params.email);
      if (!isValidEmailAddress(cleanEmail)) {
        return { success: false, error: 'Please enter a valid email address.' };
      }

      const pwdCheck = validatePasswordStrength(params.password);
      if (!pwdCheck.valid) {
        return { success: false, error: pwdCheck.error || 'Password is too weak.' };
      }

      const { vaultSecret, vaultSalt, recoveryCode } = generateVaultCredentials();
      const [passwordWrappedVaultKey, recoveryWrappedVaultKey] = await Promise.all([
        wrapVaultSecretWithCredential(vaultSecret, params.password, vaultSalt),
        wrapVaultSecretWithCredential(
          vaultSecret,
          normalizeRecoveryCode(recoveryCode),
          vaultSalt
        ),
      ]);

      const cleanDisplayName =
        (params.displayName || cleanEmail.split('@')[0] || 'Account Holder').trim().slice(0, 64);

      const { user: serverUser } = await registerOnServer({
        email: cleanEmail,
        password: params.password,
        displayName: cleanDisplayName,
        passwordWrappedVaultKey,
        recoveryWrappedVaultKey,
        vaultSalt,
      });

      const localSalt = generateSalt();
      const localHash = await hashPassword(params.password, localSalt);
      const now = new Date().toISOString();
      const existingById = await db.users.get(serverUser.userId);
      const userId = existingById ? crypto.randomUUID() : serverUser.userId;

      const localUser: User = {
        id: userId,
        serverUserId: serverUser.userId,
        username: serverUser.username,
        displayName: serverUser.displayName,
        passwordHash: localHash,
        salt: localSalt,
        email: serverUser.email,
        emailVerified: serverUser.emailVerified,
        cloudVaultId: serverUser.vaultId,
        authProvider: serverUser.email.endsWith('@gmail.com') ? 'gmail' : 'local',
        createdAt: serverUser.createdAt || now,
        updatedAt: now,
      };

      await db.users.put(localUser);
      await seedUserData(userId, false);

      const deviceId = getDeviceId();
      const deviceName = getDeviceName();
      const effectiveRelay = resolveEffectiveRelayUrl();
      const vaultRecord = {
        vaultId: serverUser.vaultId,
        userId,
        syncKeyHash: await hashSyncSecret(vaultSecret),
        salt: serverUser.vaultSalt,
        remoteUrl: effectiveRelay,
        createdAt: now,
        lastSyncedAt: '',
        pairedDevices: [
          {
            deviceId,
            name: deviceName,
            pairedAt: now,
            lastSyncAt: now,
            isCurrent: true,
          },
        ],
        revokedDeviceIds: [],
      };
      await db.syncVaults.put(vaultRecord);
      await persistEncryptedVaultSecret(userId, vaultSecret, params.password);

      let syncMessage = 'Account created on server.';
      try {
        const syncRes = await executeSync({
          vault: vaultRecord,
          secret: vaultSecret,
          forceFullPush: true,
        });
        syncMessage = syncRes.success
          ? 'Encrypted financial data synced to cloud.'
          : syncRes.error || 'Saved locally; attach cloud storage to sync across devices.';
      } catch (syncErr) {
        syncMessage = (syncErr as Error).message || 'Saved locally.';
      }

      await logAudit({
        userId,
        entityType: 'USER_SETTINGS',
        entityId: userId,
        action: 'CREATE',
        details: `Registered cloud account for ${cleanEmail}`,
      });

      await refreshUsers();
      setCurrentUser(localUser);
      setIsLocked(false);
      setPendingRecoveryInfo({ email: cleanEmail, recoveryCode });
      sessionStorage.setItem('active_user_id', userId);
      await loadUserSettings(userId);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pf-sync-completed'));
      }

      return {
        success: true,
        userId,
        user: localUser,
        recoveryCode,
        syncMessage,
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: (err as Error).message || 'Registration failed. Please try again.',
      };
    }
  };

  const loginWithEmail = async (params: {
    email: string;
    password: string;
  }): Promise<EmailAuthResult> => {
    try {
      const rateLimitErr = getRateLimitError();
      if (rateLimitErr) {
        return { success: false, error: rateLimitErr };
      }

      const cleanEmail = normalizeEmailAddress(params.email);
      if (!isValidEmailAddress(cleanEmail)) {
        return { success: false, error: 'Please enter a valid email address.' };
      }
      if (!params.password) {
        return { success: false, error: 'Please enter your password.' };
      }

      let serverUser;
      try {
        const res = await loginOnServer({ email: cleanEmail, password: params.password });
        serverUser = res.user;
        clearFailedAttempts();
      } catch (err: unknown) {
        recordFailedAttempt();
        return {
          success: false,
          error: (err as Error).message || 'Incorrect email or password.',
        };
      }

      let vaultSecret = '';
      if (serverUser.passwordWrappedVaultKey && serverUser.vaultSalt) {
        try {
          vaultSecret = await unwrapVaultSecretWithCredential(
            serverUser.passwordWrappedVaultKey,
            params.password,
            serverUser.vaultSalt
          );
        } catch {
          vaultSecret = generateVaultCredentials().vaultSecret;
        }
      } else {
        vaultSecret = generateVaultCredentials().vaultSecret;
      }

      const allLocal = await db.users.toArray();
      const matched = allLocal.find(
        (u) =>
          u.id === serverUser.userId ||
          u.serverUserId === serverUser.userId ||
          (u.email && normalizeEmailAddress(u.email) === cleanEmail)
      );

      const now = new Date().toISOString();
      const localSalt = generateSalt();
      const localHash = await hashPassword(params.password, localSalt);
      const userId = matched ? matched.id : serverUser.userId;

      const updatedUser: User = {
        ...(matched || {}),
        id: userId,
        serverUserId: serverUser.userId,
        username: matched?.username || serverUser.username,
        displayName: serverUser.displayName || matched?.displayName || serverUser.username,
        passwordHash: localHash,
        salt: localSalt,
        email: serverUser.email,
        emailVerified: serverUser.emailVerified,
        cloudVaultId: serverUser.vaultId,
        isGuest: false,
        authProvider:
          matched?.authProvider || (serverUser.email.endsWith('@gmail.com') ? 'gmail' : 'local'),
        createdAt: matched?.createdAt || serverUser.createdAt || now,
        updatedAt: now,
      };
      await db.users.put(updatedUser);

      // Ensure baseline settings row exists with epoch timestamp before pull so remote settings win on new device
      const existingSettings = await db.settings.get(userId);
      if (!existingSettings) {
        await db.settings.put({
          userId,
          theme: 'light',
          currency: 'INR',
          autoLockMinutes: 0,
          backupReminderDays: 7,
          soundEnabled: true,
          updatedAt: '1970-01-01T00:00:00.000Z',
        });
      }

      const existingVault = await db.syncVaults.get(serverUser.vaultId);
      const deviceId = getDeviceId();
      const deviceName = getDeviceName();
      const effectiveRelay = resolveEffectiveRelayUrl(existingVault?.remoteUrl);
      const vaultRecord = {
        vaultId: serverUser.vaultId,
        userId,
        syncKeyHash: existingVault?.syncKeyHash || (await hashSyncSecret(vaultSecret)),
        salt: serverUser.vaultSalt,
        remoteUrl: effectiveRelay,
        createdAt: existingVault?.createdAt || now,
        lastSyncCursor: existingVault?.lastSyncCursor,
        lastPullCursor: existingVault?.lastPullCursor,
        lastSyncedAt: existingVault?.lastSyncedAt || '',
        pairedDevices: existingVault?.pairedDevices || [
          {
            deviceId,
            name: deviceName,
            pairedAt: now,
            lastSyncAt: now,
            isCurrent: true,
          },
        ],
        revokedDeviceIds: existingVault?.revokedDeviceIds || [],
      };
      await db.syncVaults.put(vaultRecord);
      await persistEncryptedVaultSecret(userId, vaultSecret, params.password);

      let pulledCount = 0;
      let syncMessage = '';
      try {
        const syncRes = await executeSync({
          vault: vaultRecord,
          secret: vaultSecret,
          forceFullPush: false,
        });
        pulledCount = syncRes.pulledCount;
        syncMessage = syncRes.success
          ? syncRes.pulledCount > 0
            ? `Synced ${syncRes.pulledCount} records from your cloud account.`
            : 'Account synced across devices.'
          : syncRes.error || '';
      } catch (syncErr) {
        syncMessage = (syncErr as Error).message || '';
      }

      const walletCount = await db.wallets.where('userId').equals(userId).count();
      if (walletCount === 0) {
        await seedUserData(userId, false);
        try {
          await executeSync({
            vault: vaultRecord,
            secret: vaultSecret,
            forceFullPush: true,
          });
        } catch {
          // Best-effort initial seed push
        }
      }

      await logAudit({
        userId,
        entityType: 'USER_SETTINGS',
        entityId: userId,
        action: 'UPDATE',
        details: `Signed in via email (${cleanEmail})`,
      });

      await refreshUsers();
      setCurrentUser(updatedUser);
      setIsLocked(false);
      sessionStorage.setItem('active_user_id', userId);
      await loadUserSettings(userId);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pf-sync-completed'));
      }

      return {
        success: true,
        userId,
        user: updatedUser,
        pulledCount,
        syncMessage,
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: (err as Error).message || 'Sign in failed.',
      };
    }
  };

  const requestPasswordReset = async (email: string): Promise<PasswordResetRequestResult> => {
    try {
      const cleanEmail = normalizeEmailAddress(email);
      if (!isValidEmailAddress(cleanEmail)) {
        return {
          ok: false,
          configured: false,
          sent: false,
          message: 'Please enter a valid email address.',
          error: 'Please enter a valid email address.',
        };
      }
      const res = await requestServerPasswordReset(cleanEmail);
      return {
        ok: res.ok,
        configured: res.configured,
        sent: res.sent,
        recoveryWrappedVaultKey: res.recoveryWrappedVaultKey,
        vaultSalt: res.vaultSalt,
        message: res.message,
      };
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Could not request password reset.';
      return {
        ok: false,
        configured: false,
        sent: false,
        message: msg,
        error: msg,
      };
    }
  };

  const confirmPasswordReset = async (params: {
    email: string;
    code: string;
    newPassword: string;
    recoveryCode?: string;
    recoveryWrappedVaultKey?: string;
    vaultSalt?: string;
  }): Promise<EmailAuthResult> => {
    try {
      const cleanEmail = normalizeEmailAddress(params.email);
      const pwdCheck = validatePasswordStrength(params.newPassword);
      if (!pwdCheck.valid) {
        return { success: false, error: pwdCheck.error || 'New password is too weak.' };
      }

      let wrappedUnderNewPwd: string | undefined;
      let unwrappedSecret: string | undefined;
      if (params.recoveryCode && params.recoveryWrappedVaultKey && params.vaultSalt) {
        try {
          unwrappedSecret = await unwrapVaultSecretWithCredential(
            params.recoveryWrappedVaultKey,
            normalizeRecoveryCode(params.recoveryCode),
            params.vaultSalt
          );
          wrappedUnderNewPwd = await wrapVaultSecretWithCredential(
            unwrappedSecret,
            params.newPassword,
            params.vaultSalt
          );
        } catch {
          return {
            success: false,
            error: 'Recovery key did not match this account. Check it or leave Recovery Key empty to reset password only.',
          };
        }
      }

      const { user: serverUser } = await confirmServerPasswordReset({
        email: cleanEmail,
        code: params.code,
        newPassword: params.newPassword,
        passwordWrappedVaultKey: wrappedUnderNewPwd,
      });

      const allLocal = await db.users.toArray();
      const matched = allLocal.find(
        (u) =>
          u.id === serverUser.userId ||
          u.serverUserId === serverUser.userId ||
          (u.email && normalizeEmailAddress(u.email) === cleanEmail)
      );
      const userId = matched ? matched.id : serverUser.userId;
      const localSalt = generateSalt();
      const localHash = await hashPassword(params.newPassword, localSalt);
      const now = new Date().toISOString();

      const updatedUser: User = {
        ...(matched || {}),
        id: userId,
        serverUserId: serverUser.userId,
        username: matched?.username || serverUser.username,
        displayName: serverUser.displayName,
        passwordHash: localHash,
        salt: localSalt,
        email: serverUser.email,
        emailVerified: true,
        cloudVaultId: serverUser.vaultId,
        authProvider:
          matched?.authProvider || (serverUser.email.endsWith('@gmail.com') ? 'gmail' : 'local'),
        createdAt: matched?.createdAt || serverUser.createdAt || now,
        updatedAt: now,
      };
      await db.users.put(updatedUser);

      if (unwrappedSecret) {
        await persistEncryptedVaultSecret(userId, unwrappedSecret, params.newPassword);
      }
      await refreshUsers();
      setCurrentUser(updatedUser);
      setIsLocked(false);
      sessionStorage.setItem('active_user_id', userId);
      await loadUserSettings(userId);

      return { success: true, userId, user: updatedUser };
    } catch (err: unknown) {
      return {
        success: false,
        error: (err as Error).message || 'Failed to reset password.',
      };
    }
  };

  const enterGuestMode = async (): Promise<{ success: boolean; userId?: string; error?: string }> => {
    try {
      const allUsers = await db.users.toArray();
      const existingGuest = allUsers.find((u) => u.isGuest && !u.isDeleted);
      if (existingGuest) {
        setCurrentUser(existingGuest);
        setIsLocked(false);
        sessionStorage.setItem('active_user_id', existingGuest.id);
        await loadUserSettings(existingGuest.id);
        return { success: true, userId: existingGuest.id };
      }

      const guestId = crypto.randomUUID();
      const now = new Date().toISOString();
      const salt = generateSalt();
      const passwordHash = await hashPassword(crypto.randomUUID(), salt);
      const guestUser: User = {
        id: guestId,
        username: 'guest',
        displayName: 'Guest Explorer',
        passwordHash,
        salt,
        isGuest: true,
        authProvider: 'local',
        createdAt: now,
        updatedAt: now,
      };
      await db.users.put(guestUser);
      await seedUserData(guestId, false);
      await refreshUsers();
      setCurrentUser(guestUser);
      setIsLocked(false);
      sessionStorage.setItem('active_user_id', guestId);
      await loadUserSettings(guestId);
      return { success: true, userId: guestId };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message || 'Failed to enter guest mode.' };
    }
  };

  const checkGuestMigrationCandidate = useCallback(
    async (targetUserId: string) => detectGuestMigrationCandidate(targetUserId),
    []
  );

  const migrateGuestToCurrentAccount = useCallback(
    async (guestUserId: string): Promise<{ migratedCount: number }> => {
      if (!currentUser || currentUser.isGuest) return { migratedCount: 0 };
      const res = await migrateGuestDataToAccount({
        guestUserId,
        targetUserId: currentUser.id,
        removeGuestAfter: true,
      });
      await refreshUsers();
      const vault = await db.syncVaults.where('userId').equals(currentUser.id).first();
      const secret = getSessionVaultSecret(currentUser.id);
      if (vault && secret && res.migratedCount > 0) {
        try {
          await executeSync({ vault, secret, forceFullPush: false });
        } catch {
          // Will retry on next background sync
        }
      }
      return res;
    },
    [currentUser, refreshUsers]
  );

  const discardGuestProfile = useCallback(
    async (guestUserId: string) => {
      await db.users.delete(guestUserId);
      await refreshUsers();
    },
    [refreshUsers]
  );

  const unlockApp = async (password: string) => {
    if (!currentUser) return { success: false, error: 'No active user session' };

    const rateLimitErr = getRateLimitError();
    if (rateLimitErr) {
      return { success: false, error: rateLimitErr };
    }

    let valid = await verifyPassword(password, currentUser.passwordHash, currentUser.salt);
    if (!valid && userSettings?.useQuickPin && userSettings.quickPinHash) {
      valid = await verifyPassword(password, userSettings.quickPinHash, currentUser.salt);
    }

    if (!valid) {
      recordFailedAttempt();
      return {
        success: false,
        error: userSettings?.useQuickPin ? 'Incorrect passphrase or Quick PIN' : 'Incorrect password',
      };
    }

    clearFailedAttempts();
    await unlockEncryptedVaultSecret(currentUser.id, password);
    setIsLocked(false);
    resetInactivityTimer();
    return { success: true };
  };

  const lockApp = () => {
    clearSessionVaultSecret(currentUser?.id);
    setIsLocked(true);
  };

  const logout = () => {
    const uid = currentUser?.id;
    const isGuest = currentUser?.isGuest;
    clearSessionVaultSecret(uid);
    if (uid) clearPreSyncBackup(uid);
    clearServerSessionState();
    if (!isGuest) {
      void logoutFromServer();
    }
    setCurrentUser(null);
    setUserSettings(null);
    setIsLocked(false);
    sessionStorage.removeItem('active_user_id');
  };

  const changePassword = async (oldPassword: string, newPassword: string) => {
    if (!currentUser) return { success: false, error: 'No user signed in' };
    const valid = await verifyPassword(oldPassword, currentUser.passwordHash, currentUser.salt);
    if (!valid) {
      return { success: false, error: 'Current password is incorrect' };
    }
    if (newPassword.length < 8) {
      return { success: false, error: 'New password must be at least 8 characters' };
    }

    const newSalt = generateSalt();
    const newHash = await hashPassword(newPassword, newSalt);
    const now = new Date().toISOString();

    await db.users.update(currentUser.id, {
      passwordHash: newHash,
      salt: newSalt,
      updatedAt: now,
    });

    const activeSecret = getSessionVaultSecret(currentUser.id);
    if (activeSecret) {
      await persistEncryptedVaultSecret(currentUser.id, activeSecret, newPassword);
    }

    const updatedUser = { ...currentUser, passwordHash: newHash, salt: newSalt, updatedAt: now };
    setCurrentUser(updatedUser);

    await logAudit({
      userId: currentUser.id,
      entityType: 'USER_SETTINGS',
      entityId: currentUser.id,
      action: 'UPDATE',
      details: 'User password was changed securely.',
    });

    return { success: true };
  };

  const updateProfile = async (displayName: string) => {
    if (!currentUser) return { success: false, error: 'Not authenticated' };
    const cleanName = displayName.trim();
    if (!cleanName) return { success: false, error: 'Display name cannot be empty' };

    const now = new Date().toISOString();
    await db.users.update(currentUser.id, {
      displayName: cleanName,
      updatedAt: now,
    });
    const updated = { ...currentUser, displayName: cleanName, updatedAt: now };
    setCurrentUser(updated);
    await refreshUsers();

    await logAudit({
      userId: currentUser.id,
      entityType: 'USER_SETTINGS',
      entityId: currentUser.id,
      action: 'UPDATE',
      details: `User display name updated to: ${cleanName}`,
    });
    return { success: true };
  };

  const updateAvatar = async (avatarUrl?: string) => {
    if (!currentUser) return { success: false, error: 'Not authenticated' };
    const now = new Date().toISOString();
    await db.users.update(currentUser.id, {
      avatarUrl: avatarUrl || undefined,
      updatedAt: now,
    });
    const updated = { ...currentUser, avatarUrl: avatarUrl || undefined, updatedAt: now };
    setCurrentUser(updated);
    await refreshUsers();

    await logAudit({
      userId: currentUser.id,
      entityType: 'USER_SETTINGS',
      entityId: currentUser.id,
      action: 'UPDATE',
      details: avatarUrl ? 'User uploaded profile photo' : 'User removed profile photo',
    });
    return { success: true };
  };

  const updateEmail = async (email: string) => {
    if (!currentUser) return { success: false, error: 'Not authenticated' };
    const cleanEmail = email.trim();
    const now = new Date().toISOString();
    await db.users.update(currentUser.id, {
      email: cleanEmail || undefined,
      updatedAt: now,
    });
    const updated = { ...currentUser, email: cleanEmail || undefined, updatedAt: now };
    setCurrentUser(updated);
    await refreshUsers();

    await logAudit({
      userId: currentUser.id,
      entityType: 'USER_SETTINGS',
      entityId: currentUser.id,
      action: 'UPDATE',
      details: `User email updated to: ${cleanEmail || 'None'}`,
    });
    return { success: true };
  };

  const updateQuickPin = async (pin: string | null) => {
    if (!currentUser) return { success: false, error: 'Not authenticated' };
    if (pin && pin.length < 4) return { success: false, error: 'PIN must be at least 4 digits' };

    const quickPinHash = pin ? await hashPassword(pin, currentUser.salt) : undefined;
    await persistQuickPinEncryptedSecret(currentUser.id, pin);
    await updateSettings({
      quickPinHash,
      useQuickPin: !!pin,
    });
    return { success: true };
  };

  const updateSettings = async (newSettings: Partial<UserSettings>) => {
    if (!currentUser) return;
    const existing = (await db.settings.get(currentUser.id)) || {
      userId: currentUser.id,
      theme: 'light',
      currency: 'INR',
      autoLockMinutes: 0,
      backupReminderDays: 7,
    };
    const updated: UserSettings = { ...existing, ...newSettings, updatedAt: new Date().toISOString() };
    await db.settings.put(updated);
    setUserSettings(updated);
    if (typeof updated.soundEnabled === 'boolean') {
      setSoundEnabled(updated.soundEnabled);
    }

    await logAudit({
      userId: currentUser.id,
      entityType: 'USER_SETTINGS',
      entityId: currentUser.id,
      action: 'UPDATE',
      details: 'User application preferences updated.',
    });
  };

  const reloadUserSettings = useCallback(async () => {
    if (!currentUser) return;
    await loadUserSettings(currentUser.id);
  }, [currentUser, loadUserSettings]);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        usersList,
        isLoading,
        isLocked,
        userSettings,
        pendingRecoveryInfo,
        dismissPendingRecoveryInfo,
        registerUser,
        loginUser,
        registerWithEmail,
        loginWithEmail,
        requestPasswordReset,
        confirmPasswordReset,
        enterGuestMode,
        checkGuestMigrationCandidate,
        migrateGuestToCurrentAccount,
        discardGuestProfile,
        linkGmailToCurrentUser,
        continueWithGmail,
        markEmailVerified,
        restoreAccountFromBackup,
        authorizePairedProfile,
        unlockApp,
        lockApp,
        logout,
        changePassword,
        updateProfile,
        updateAvatar,
        updateEmail,
        updateQuickPin,
        updateSettings,
        reloadUserSettings,
        refreshUsers,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
