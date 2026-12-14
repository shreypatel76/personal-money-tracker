import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, Trash2, X } from 'lucide-react';
import type { GuestMigrationSummary } from '../../services/guestMigration';

interface GuestMigrationModalProps {
  summary: GuestMigrationSummary | null;
  targetEmailOrName: string;
  onMigrate: (guestUserId: string) => Promise<void>;
  onSkipKeepSeparate: () => void;
  onDiscardGuest: (guestUserId: string) => Promise<void>;
}

/**
 * Prompts a newly signed-in or registered user when unsynced local Guest data exists.
 * Never overwrites existing account data silently or drops guest records without consent.
 */
export const GuestMigrationModal: React.FC<GuestMigrationModalProps> = ({
  summary,
  targetEmailOrName,
  onMigrate,
  onSkipKeepSeparate,
  onDiscardGuest,
}) => {
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  if (!summary) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Guest data migration"
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[var(--surface)] border border-[var(--border)] shadow-2xl overflow-hidden animate-dialog-in pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Import Your Guest Data?</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Safe non-overwriting merge into {targetEmailOrName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkipKeepSeparate}
            aria-label="Keep separate and close"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            You created financial records while exploring as a guest. Merging safely appends your guest records without overwriting any existing wallets or transactions already saved in this account.
          </p>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] p-2.5">
              <span className="text-[10.5px] text-[var(--text-secondary)] block">Transactions</span>
              <span className="text-base font-extrabold text-[var(--text)] tabular-nums">
                {summary.transactionsCount}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] p-2.5">
              <span className="text-[10.5px] text-[var(--text-secondary)] block">Wallets Changed</span>
              <span className="text-base font-extrabold text-[var(--text)] tabular-nums">
                {summary.customWalletsCount}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] p-2.5">
              <span className="text-[10.5px] text-[var(--text-secondary)] block">Goals &amp; Investments</span>
              <span className="text-base font-extrabold text-[var(--text)] tabular-nums">
                {summary.goalsCount + summary.investmentsCount}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] p-2.5">
              <span className="text-[10.5px] text-[var(--text-secondary)] block">Other Entries</span>
              <span className="text-base font-extrabold text-[var(--text)] tabular-nums">
                {summary.otherCount}
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onMigrate(summary.guestUserId);
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-3 px-4 min-h-[46px] rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-bold shadow-md shadow-[#0071E3]/30 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{busy ? 'Merging Guest Data Safely...' : 'Merge Guest Data into My Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onSkipKeepSeparate}
              className="w-full py-2.5 px-4 min-h-[42px] rounded-xl bg-[var(--elevated)] hover:bg-[var(--border-subtle)] text-[var(--text)] text-xs font-semibold border border-[var(--border-subtle)]"
            >
              Keep Guest Data Separate (Skip for Now)
            </button>

            {!confirmDiscard ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDiscard(true)}
                className="w-full py-1.5 text-[11px] font-medium text-rose-500 hover:underline flex items-center justify-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                Discard guest entries instead
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onDiscardGuest(summary.guestUserId);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs font-bold"
              >
                Confirm Permanently Delete Guest Data
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
