import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileJson,
  KeyRound,
  Mail,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isEncryptedBackupText } from '../services/backupRestore';
import { isGmailDomain, isValidEmailAddress, normalizeEmailAddress } from '../services/gmailAuth';

interface RestoreAccountPanelProps {
  embedded?: boolean;
  onBack: () => void;
  onSuccess?: () => void;
}

export const RestoreAccountPanel: React.FC<RestoreAccountPanelProps> = ({
  embedded = false,
  onBack,
  onSuccess,
}) => {
  const { usersList, restoreAccountFromBackup } = useAuth();

  const [fileName, setFileName] = useState('');
  const [rawText, setRawText] = useState('');
  const [isEncrypted, setIsEncrypted] = useState(false);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [previewInfo, setPreviewInfo] = useState<string | null>(null);

  const [restoreMode, setRestoreMode] = useState<'new' | 'existing'>(usersList.length > 0 ? 'existing' : 'new');
  const [targetUserId, setTargetUserId] = useState<string>(usersList[0]?.id || '');
  const [username, setUsername] = useState(() =>
    usersList.some((u) => u.username.toLowerCase() === 'shrey') ? 'shrey_recovered' : 'shrey'
  );
  const [displayName, setDisplayName] = useState('SHREY');
  const [password, setPassword] = useState('');
  const [gmailAddress, setGmailAddress] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputClass = embedded
    ? 'w-full px-3.5 py-2 rounded-[12px] bg-white/[0.07] border border-white/[0.14] text-xs font-semibold text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0071E3]'
    : 'w-full px-3.5 py-2 rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.1] text-xs font-semibold text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]';

  const labelClass = embedded
    ? 'block text-xs font-semibold text-slate-300 mb-1'
    : 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setPreviewInfo(null);
    try {
      const text = await file.text();
      const enc = isEncryptedBackupText(text, file.name);
      setFileName(file.name);
      setRawText(text);
      setIsEncrypted(enc);
      setDecryptPassphrase('');

      if (!enc) {
        const parsed = JSON.parse(text);
        if (parsed?.app === 'PersonalFinance' && Array.isArray(parsed.wallets) && Array.isArray(parsed.transactions)) {
          setPreviewInfo(
            `Verified backup: ${parsed.wallets.length} wallets, ${parsed.transactions.length} transactions`
          );
        } else {
          setError('Selected JSON is not a recognized PersonalFinance backup.');
        }
      } else {
        setPreviewInfo('Encrypted .pfenc backup ready — enter decryption passphrase below.');
      }
    } catch {
      setError('Could not read the selected backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!rawText) {
      setError('Choose your recovered .json or .pfenc backup file first.');
      return;
    }

    const cleanGmail = gmailAddress.trim() ? normalizeEmailAddress(gmailAddress) : '';
    if (cleanGmail && (!isValidEmailAddress(cleanGmail) || !isGmailDomain(cleanGmail))) {
      setError('Enter a valid @gmail.com address or leave the optional Gmail field blank.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await restoreAccountFromBackup({
        rawText,
        fileName,
        backupDecryptPassphrase: isEncrypted ? decryptPassphrase : undefined,
        targetUserId: restoreMode === 'existing' ? targetUserId : undefined,
        username: restoreMode === 'new' ? username : undefined,
        displayName: restoreMode === 'new' ? displayName : undefined,
        password,
        gmailAddress: cleanGmail || undefined,
      });

      if (!res.success) {
        setError(res.error || 'Account restore failed.');
        return;
      }

      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileJson className={`w-4 h-4 ${embedded ? 'text-emerald-300' : 'text-emerald-600 dark:text-emerald-400'}`} />
          <span className={`font-bold text-sm ${embedded ? 'text-white' : 'text-black dark:text-white'}`}>
            Recover Account from Backup
          </span>
        </div>
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold hover:underline ${
            embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
          }`}
        >
          <ArrowLeft className="w-3 h-3" />
          Back
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-[12px] bg-rose-500/15 text-rose-500 dark:text-rose-300 text-[11px] font-semibold border border-rose-500/25 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <label
        className={`flex items-center justify-between gap-2 p-3 rounded-[12px] border border-dashed cursor-pointer transition-colors ${
          embedded
            ? 'border-white/25 bg-white/[0.04] hover:border-sky-400 text-slate-200'
            : 'border-slate-300 dark:border-white/20 bg-slate-50 dark:bg-[#0D0E14] hover:border-[#0071E3] text-slate-700 dark:text-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Upload className="w-4 h-4 text-[#0071E3] flex-shrink-0" />
          <span className="truncate font-semibold">
            {fileName || 'Select PersonalFinance_Recovered_*.json or .pfenc'}
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-md bg-[#0071E3] text-white text-[10.5px] font-bold flex-shrink-0">
          Browse
        </span>
        <input type="file" accept=".json,.pfenc" onChange={handleFilePick} className="hidden" />
      </label>

      {previewInfo && (
        <p className="text-[11px] font-semibold text-emerald-500 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{previewInfo}</span>
        </p>
      )}

      {isEncrypted && (
        <div>
          <label className={labelClass}>Backup Decryption Passphrase (.pfenc) *</label>
          <input
            type="password"
            required
            placeholder="Passphrase used when encrypting backup"
            value={decryptPassphrase}
            onChange={(e) => setDecryptPassphrase(e.target.value)}
            className={inputClass}
          />
        </div>
      )}

      {usersList.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setRestoreMode('existing')}
            className={`py-1.5 px-2 rounded-[10px] font-semibold border text-[11px] transition-colors ${
              restoreMode === 'existing'
                ? 'bg-[#0071E3] text-white border-[#0071E3]'
                : embedded
                ? 'bg-white/[0.05] text-slate-300 border-white/15'
                : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border-transparent'
            }`}
          >
            Into Existing Profile
          </button>
          <button
            type="button"
            onClick={() => setRestoreMode('new')}
            className={`py-1.5 px-2 rounded-[10px] font-semibold border text-[11px] transition-colors ${
              restoreMode === 'new'
                ? 'bg-[#0071E3] text-white border-[#0071E3]'
                : embedded
                ? 'bg-white/[0.05] text-slate-300 border-white/15'
                : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border-transparent'
            }`}
          >
            Create Recovered Profile
          </button>
        </div>
      )}

      {restoreMode === 'existing' && usersList.length > 0 ? (
        <div>
          <label className={labelClass}>Target Profile *</label>
          <select
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            className={inputClass}
          >
            {usersList.map((u) => (
              <option key={u.id} value={u.id} className="text-black">
                {u.displayName} (@{u.username})
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className={labelClass}>Username *</label>
            <input
              type="text"
              required
              placeholder="e.g. shrey_recovered"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Display Name</label>
            <input
              type="text"
              placeholder="SHREY"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      )}

      <div>
        <label className={labelClass}>
          {restoreMode === 'existing' ? 'Profile Master Passphrase *' : 'Set Master Passphrase *'}
        </label>
        <div className="relative">
          <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            required
            placeholder="Min 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Link Gmail Now (Optional, for anywhere access)</label>
        <div className="relative">
          <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            placeholder="yourname@gmail.com"
            value={gmailAddress}
            onChange={(e) => setGmailAddress(e.target.value)}
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-2.5 rounded-[12px] bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-md shadow-emerald-600/25 transition-all disabled:opacity-50 active:scale-[0.98]"
      >
        {isSubmitting ? 'Restoring Recovered Account...' : 'Restore Account & Open Dashboard'}
      </button>
    </form>
  );
};
