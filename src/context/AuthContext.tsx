import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { db, seedUserData } from '../db';
import { generateSalt, hashPassword, verifyPassword } from '../services/crypto';
import { logAudit } from '../services/auditLogger';
import {
  clearSessionVaultSecret,
  getSessionVaultSecret,
  persistEncryptedVaultSecret,
  persistQuickPinEncryptedSecret,
  unlockEncryptedVaultSecret,
} from '../services/vaultManager';
import type { User, UserSettings } from '../types';

interface AuthContextType {
  currentUser: User | null;
  usersList: User[];
  isLoading: boolean;
  isLocked: boolean;
  userSettings: UserSettings | null;
  registerUser: (params: {
    username: string;
    displayName: string;
    password: string;
    isDemo?: boolean;
    skipSeed?: boolean;
  }) => Promise<{ success: boolean; userId?: string; error?: string }>;
  loginUser: (userId: string, password: string) => Promise<{ success: boolean; error?: string }>;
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

  const lockTimerRef = useRef<NodeJS.Timeout | null>(null);
  const failedAuthRef = useRef<{ count: number; lockUntilMs: number }>({
    count: 0,
    lockUntilMs: 0,
  });

  const getRateLimitError = () => {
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
      const penaltySec = Math.min(60, 15 * Math.pow(2, failedAuthRef.current.count - 5));
      failedAuthRef.current.lockUntilMs = Date.now() + penaltySec * 1000;
    }
  };

  const clearFailedAttempts = () => {
    failedAuthRef.current.count = 0;
    failedAuthRef.current.lockUntilMs = 0;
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
      }
    } catch (e) {
      console.error('Failed to load user settings:', e);
    }
  }, []);

  // Initialize: Load users from IndexedDB and resume active session if available
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const users = await db.users.toArray();
        if (isMounted) {
          setUsersList(users);

          // Check if session had an active user ID
          const activeUserId = sessionStorage.getItem('active_user_id');
          if (activeUserId) {
            const user = users.find((u) => u.id === activeUserId);
            if (user) {
              setCurrentUser(user);
              await loadUserSettings(user.id);
            }
          }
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
  }) => {
    try {
      const cleanUsername = params.username.trim().toLowerCase();
      if (!cleanUsername) {
        return { success: false, error: 'Username cannot be blank' };
      }
      if (params.password.length < 4) {
        return { success: false, error: 'Password must be at least 4 characters' };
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

      const newUser: User = {
        id: userId,
        username: cleanUsername,
        displayName: params.displayName.trim() || params.username,
        passwordHash,
        salt,
        createdAt: now,
        updatedAt: now,
      };

      await db.users.add(newUser);

      // Seed initial categories, wallets, vehicles and settings (unless pairing will pull remote records)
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

      await refreshUsers();
      setCurrentUser(newUser);
      sessionStorage.setItem('active_user_id', newUser.id);
      await loadUserSettings(newUser.id);

      return { success: true, userId };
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
    clearSessionVaultSecret(currentUser?.id);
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
    if (newPassword.length < 4) {
      return { success: false, error: 'New password must be at least 4 characters' };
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
        registerUser,
        loginUser,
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
