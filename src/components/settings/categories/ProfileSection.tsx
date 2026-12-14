import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { IsoIcon } from '../../../ui';
import { LinkGmailCard } from '../../GmailAuthPanel';
import {
  User,
  Camera,
  Trash2,
  Mail,
  ShieldCheck,
  Calendar,
  Key,
  LogOut,
  Save,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

export const ProfileSection: React.FC = () => {
  const { currentUser, updateProfile, updateAvatar, updateEmail, logout } = useAuth();

  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showSignoutConfirm, setShowSignoutConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentUser?.email !== undefined) {
      setEmail(currentUser.email || '');
    }
  }, [currentUser?.email]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (!displayName.trim()) {
      setStatusMsg({ type: 'error', text: 'Display name cannot be empty.' });
      return;
    }

    try {
      setIsSaving(true);
      const resName = await updateProfile(displayName.trim());
      const resEmail = await updateEmail(email.trim());
      if (resName.success && resEmail.success) {
        setStatusMsg({ type: 'success', text: 'Profile changes saved successfully.' });
      } else {
        setStatusMsg({ type: 'error', text: resName.error || resEmail.error || 'Failed to update profile.' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const isValidRasterImageSignature = (bytes: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | null => {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }
    // JPEG: FF D8 FF
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    // WebP: RIFF....WEBP
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    return null;
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setStatusMsg({ type: 'error', text: 'Image file size must be less than 2MB.' });
      e.target.value = '';
      return;
    }

    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const headerBytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const detectedMime = isValidRasterImageSignature(headerBytes);
    if (!allowedTypes.has(file.type) || !detectedMime) {
      setStatusMsg({
        type: 'error',
        text: 'Only PNG, JPEG, or WebP raster images are permitted for profile avatars.',
      });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUri = reader.result as string;
      if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUri)) {
        setStatusMsg({ type: 'error', text: 'Invalid encoded image payload.' });
        return;
      }
      await updateAvatar(dataUri);
      setStatusMsg({ type: 'success', text: 'Profile photo updated.' });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = async () => {
    await updateAvatar(undefined);
    setStatusMsg({ type: 'success', text: 'Profile photo removed.' });
  };

  const formattedCreated = currentUser?.createdAt
    ? new Date(currentUser.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'Local Profile';

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* 1. Profile Avatar Card */}
      <SettingsSection
        title="Profile Photo"
        description="Your avatar is stored locally in IndexedDB with zero external tracking"
      >
        <div className="p-5 flex flex-col sm:flex-row items-center gap-5">
          <div className="relative group">
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                className="w-20 h-20 rounded-[24%] object-cover shadow-md border-2 border-[var(--border)]"
              />
            ) : (
              <div
                className="w-20 h-20 bg-gradient-to-br from-[#2997FF] to-[#0071E3] text-white font-black text-3xl flex items-center justify-center shadow-lg shadow-[#0071E3]/25"
                style={{ borderRadius: '24%' }}
              >
                {currentUser?.displayName?.[0]?.toUpperCase() || 'U'}
              </div>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload new image"
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] shadow-md flex items-center justify-center hover:scale-105 active:scale-95 transition-all"
            >
              <Camera className="w-4 h-4 text-primary" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageUpload}
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
            />
          </div>

          <div className="space-y-1.5 text-center sm:text-left flex-1">
            <h4 className="text-sm font-bold text-[var(--text)]">Personal Avatar</h4>
            <p className="text-xs text-[var(--text-secondary)]">
              PNG, JPG, or SVG up to 2MB. Stored client-side in your private vault.
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold transition-colors"
              >
                Change Photo
              </button>
              {currentUser?.avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="px-3 py-1.5 rounded-xl bg-expense/10 text-expense hover:bg-expense/20 text-xs font-semibold transition-colors flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      </SettingsSection>

      {/* 2. Gmail Multi-Device Login & Cloud Vault Link */}
      <SettingsSection
        title="Gmail Account & Anywhere Access"
        description="Connect Gmail to sign in with Continue with Gmail from any device"
      >
        <LinkGmailCard onStatus={setStatusMsg} />
      </SettingsSection>

      {/* 3. Personal Credentials & Edit Form */}
      <SettingsSection
        title="Display Name & Contact"
        description="Used to identify reports and transaction approvals"
      >
        <form onSubmit={handleSaveProfile} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1.5">
                Display Name *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name"
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1.5">
                Associated Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="btn-primary"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </SettingsSection>

      {/* 3. Account Information Metadata */}
      <SettingsSection
        title="Account Information"
        footerNote="Offline-first account with local PBKDF2 hash validation"
      >
        <SettingsRow
          icon={User}
          iconTheme="iso-blue"
          title="Username Identifier"
          subtitle={`Unique profile handle: @${currentUser?.username}`}
        >
          <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[var(--elevated)] text-[var(--text)] border border-[var(--border-subtle)]">
            @{currentUser?.username}
          </span>
        </SettingsRow>

        <SettingsRow
          icon={Calendar}
          iconTheme="iso-cyan"
          title="Member Since"
          subtitle={`Account registered on ${formattedCreated}`}
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            {formattedCreated}
          </span>
        </SettingsRow>

        <SettingsRow
          icon={ShieldCheck}
          iconTheme="iso-green"
          title="Account Status"
          subtitle="Encrypted in local offline database"
          borderBottom={false}
        >
          <span className="badge-income">Active & Protected</span>
        </SettingsRow>
      </SettingsSection>

      {/* 4. Sign Out */}
      <SettingsSection title="Session">
        <SettingsRow
          icon={LogOut}
          iconTheme="iso-red"
          title="Sign Out of Profile"
          subtitle="Your financial ledger stays completely safe on this device. Sign back in anytime with your passphrase."
          destructive={true}
          borderBottom={false}
        >
          <button
            type="button"
            onClick={() => setShowSignoutConfirm(true)}
            className="btn-danger"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </SettingsRow>
      </SettingsSection>

      {/* Sign Out Confirmation Modal */}
      {showSignoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="card p-6 max-w-sm w-full space-y-4 animate-dialog-in shadow-dialog">
            <div className="w-12 h-12 rounded-2xl bg-expense/10 text-expense flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-extrabold text-[var(--text)]">Sign Out of Profile?</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                All your wallets, transactions, investments, and settings remain permanently saved on this device. You will need your master password to unlock again.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSignoutConfirm(false)}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignoutConfirm(false);
                  logout();
                }}
                className="btn-danger flex-1"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
