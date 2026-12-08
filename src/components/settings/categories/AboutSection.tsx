import React, { useState } from 'react';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import {
  BookOpen,
  ShieldCheck,
  Code2,
  Heart,
  X,
} from 'lucide-react';

export const AboutSection: React.FC = () => {
  const [showDocsModal, setShowDocsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  return (
    <div className="space-y-6">
      {/* App Brand Hero Card */}
      <div className="p-6 rounded-[24px] bg-white/80 dark:bg-[#06070B]/95 backdrop-blur-xl border border-black/[0.04] dark:border-white/[0.08] shadow-apple-card flex flex-col sm:flex-row items-center gap-5">
        <div
          className="w-16 h-16 bg-gradient-to-br from-[#0071E3] to-[#5856D6] text-white flex items-center justify-center shadow-lg shadow-[#0071E3]/25 shrink-0"
          style={{ borderRadius: '24%' }}
        >
          <Code2 className="w-8 h-8" />
        </div>
        <div className="flex-1 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <h3 className="text-xl font-extrabold text-black dark:text-white tracking-tight">
              Personal Finance
            </h3>
          </div>
          <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-0.5 font-medium">
            Private Wealth. Clearer Decisions. Your Money, Beautifully Organized.
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1.5 flex items-center justify-center sm:justify-start gap-1">
            Engineered with <Heart className="w-3 h-3 text-[#FF2D55] fill-[#FF2D55]" /> for Offline-First Financial Sovereignty
          </p>
        </div>
      </div>

      {/* Group 1: Specifications & Engine */}
      <SettingsSection
        title="Application Specifications"
        description="Core build metadata, database schemas, and cryptographic engine details."
      >
        <SettingsRow
          label="Software Version"
          description="Current running build release of Personal Finance."
        >
          <span className="text-xs font-mono font-bold text-black dark:text-white bg-black/5 dark:bg-white/10 px-2.5 py-1 rounded-[10px]">
            v1.0.0
          </span>
        </SettingsRow>

        <SettingsRow
          label="Database & Storage Engine"
          description="Local-first persistence mechanism powering your accounts."
        >
          <span className="text-xs font-semibold text-[#0071E3] dark:text-[#2997FF]">
            Dexie.js IndexedDB • Zero Cloud
          </span>
        </SettingsRow>

        <SettingsRow
          label="Cryptographic Hash Engine"
          description="Key derivation algorithm securing local passkeys and PINs."
        >
          <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
            PBKDF2-SHA256 (100k Iterations)
          </span>
        </SettingsRow>

        <SettingsRow
          label="Offline Status"
          description="Network state and offline operational verification."
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#34C759]">
            <span className="w-2 h-2 rounded-full bg-[#34C759] animate-pulse" />
            100% Offline Certified
          </span>
        </SettingsRow>
      </SettingsSection>

      {/* Group 2: Support & Knowledge Base */}
      <SettingsSection
        title="Support, Documentation & Privacy"
        description="Access built-in offline user documentation, terms of privacy, or submit feedback."
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[12px] bg-[#0071E3]/10 text-[#0071E3] dark:text-[#2997FF] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-black dark:text-white">Offline Documentation</h4>
              <p className="text-[11px] text-[#8E8E93]">
                Learn about double-entry wallets, compound savings, and Excel exports.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowDocsModal(true)}
            className="px-3.5 py-1.5 rounded-[12px] bg-slate-100 dark:bg-[#0D0E14] hover:bg-slate-200 dark:hover:bg-[#161922] text-black dark:text-white font-bold text-xs transition-colors shrink-0"
          >
            Open Guide
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2 border-t border-black/[0.04] dark:border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[12px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-black dark:text-white">Privacy Architecture & Terms</h4>
              <p className="text-[11px] text-[#8E8E93]">
                Review how your financial records remain completely quarantined on your device.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowPrivacyModal(true)}
            className="px-3.5 py-1.5 rounded-[12px] bg-slate-100 dark:bg-[#0D0E14] hover:bg-slate-200 dark:hover:bg-[#161922] text-black dark:text-white font-bold text-xs transition-colors shrink-0"
          >
            View Privacy
          </button>
        </div>
      </SettingsSection>

      {/* Offline Documentation Modal */}
      {showDocsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#06070B] rounded-[28px] max-w-lg w-full p-6 shadow-2xl border border-black/[0.06] dark:border-white/[0.1] space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-black/[0.04] dark:border-white/[0.06] pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#0071E3]" />
                <h3 className="text-base font-extrabold text-black dark:text-white">
                  Personal Finance User Guide
                </h3>
              </div>
              <button
                onClick={() => setShowDocsModal(false)}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#8E8E93]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 text-xs text-slate-700 dark:text-slate-300 pr-1">
              <div>
                <h4 className="font-extrabold text-sm text-black dark:text-white mb-1">
                  1. Multi-Wallet Architecture
                </h4>
                <p className="leading-relaxed">
                  Every transaction updates your active wallet's balance instantaneously in local memory. Transfers automatically move funds between source and destination accounts without double-counting expenses.
                </p>
              </div>

              <div>
                <h4 className="font-extrabold text-sm text-black dark:text-white mb-1">
                  2. Offline-First Privacy Guarantee
                </h4>
                <p className="leading-relaxed">
                  Personal Finance does not transmit your balance, account names, or transactions to any remote server or analytics endpoint. Everything is persisted inside your browser's IndexedDB ledger.
                </p>
              </div>

              <div>
                <h4 className="font-extrabold text-sm text-black dark:text-white mb-1">
                  3. Multi-Sheet Excel SpreadsheetML Export
                </h4>
                <p className="leading-relaxed">
                  From Category 10 (Data Center), generate complete 13-tab Excel workbooks containing all transactions, savings progress, portfolio values, and security audit logs with frozen header panes.
                </p>
              </div>

              <div>
                <h4 className="font-extrabold text-sm text-black dark:text-white mb-1">
                  4. Decimal-Safe Arithmetic
                </h4>
                <p className="leading-relaxed">
                  All monetary amounts are converted and stored as integer paise (1 Rupee = 100 paise) to prevent IEEE 754 floating point precision errors.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowDocsModal(false)}
              className="w-full py-2.5 rounded-[14px] bg-[#0071E3] text-white font-bold text-xs"
            >
              Done Reading
            </button>
          </div>
        </div>
      )}

      {/* Privacy Policy Modal */}
      {showPrivacyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#06070B] rounded-[28px] max-w-lg w-full p-6 shadow-2xl border border-black/[0.06] dark:border-white/[0.1] space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-black/[0.04] dark:border-white/[0.06] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#34C759]" />
                <h3 className="text-base font-extrabold text-black dark:text-white">
                  Local Privacy Architecture
                </h3>
              </div>
              <button
                onClick={() => setShowPrivacyModal(false)}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#8E8E93]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 text-xs text-slate-700 dark:text-slate-300 pr-1">
              <p className="leading-relaxed">
                <strong>Zero Telemetry:</strong> We do not collect cookies, device fingerprinting, user tracking IDs, or analytics beacons.
              </p>
              <p className="leading-relaxed">
                <strong>Client-Side Encryption:</strong> Passkeys and PINs are hashed using PBKDF2 with SHA-256 and salted locally before being written to IndexedDB.
              </p>
              <p className="leading-relaxed">
                <strong>Your Data Remains Yours:</strong> You can export full master backups or purge records anytime without requesting permission or closing remote accounts.
              </p>
            </div>

            <button
              onClick={() => setShowPrivacyModal(false)}
              className="w-full py-2.5 rounded-[14px] bg-[#34C759] text-white font-bold text-xs"
            >
              I Understand & Agree
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
