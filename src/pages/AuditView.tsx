import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { Modal } from '../components/Modal';
import {
  FileText,
  Trash2,
  RotateCcw,
  AlertTriangle,
  Clock,
  Eye,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import type { AuditLog } from '../types';
import type { NavigationTab } from '../components/Sidebar';

interface AuditViewProps {
  onNavigate?: (tab: NavigationTab) => void;
}

export const AuditView: React.FC<AuditViewProps> = ({ onNavigate }) => {
  const {
    auditLogs,
    transactions,
    restoreTransaction,
    permanentDeleteTransaction,
    softDeleteAuditLog,
    clearAllAuditLogs,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<'audit' | 'recycle_bin'>('audit');
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(null);
  const [confirmClearAudit, setConfirmClearAudit] = useState(false);

  // Soft-deleted transactions
  const deletedTransactions = transactions.filter((tx) => tx.isDeleted);

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            COMPLIANCE & DATA RECOVERY
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Audit History
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Tamper-evident record of all system events. Deleted audit logs can be recovered in the Recycle Bin.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {auditLogs.length > 0 && (
            <button
              onClick={() => setConfirmClearAudit(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-[14px] bg-[#FF4B4B]/10 hover:bg-[#FF4B4B]/20 text-[#FF4B4B] text-xs font-semibold transition-all"
            >
              <Trash2 className="w-3.5 h-3.5 stroke-[2.2]" />
              Clear Audit History
            </button>
          )}

          {onNavigate && (
            <button
              onClick={() => onNavigate('recycle_bin')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-gradient-to-b from-[#0381FE] to-[#0055D5] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#0055D5]/20 transition-all"
            >
              <Trash2 className="w-3.5 h-3.5 stroke-[2.2]" />
              Go to Full Recycle Bin
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>
          )}
        </div>
      </div>

      {/* Audit Trail Table */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Activity Records ({auditLogs.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Records moved to recycle bin can be restored at any time.
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No audit logs found. System activities will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                  <th className="pb-3 font-semibold">Timestamp</th>
                  <th className="pb-3 font-semibold">Action</th>
                  <th className="pb-3 font-semibold">Entity</th>
                  <th className="pb-3 font-semibold">Details</th>
                  <th className="pb-3 font-semibold text-center">Inspect</th>
                  <th className="pb-3 font-semibold text-center">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {auditLogs.map((log) => {
                  const dateStr = new Date(log.timestamp).toLocaleString('en-GB');

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                      <td className="py-3 text-slate-500 whitespace-nowrap">{dateStr}</td>
                      <td className="py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            log.action === 'CREATE'
                              ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40'
                              : log.action === 'UPDATE'
                              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40'
                              : log.action === 'DELETE'
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40'
                              : 'bg-purple-50 text-purple-600 dark:bg-purple-950/40'
                          }`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 text-slate-500 font-semibold">{log.entityType}</td>
                      <td className="py-3 font-medium text-slate-800 dark:text-slate-200">
                        {log.details}
                      </td>
                      <td className="py-3 text-center">
                        {(log.previousValueJson || log.newValueJson) ? (
                          <button
                            onClick={() => setSelectedAuditLog(log)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#141720] text-slate-400 hover:text-slate-600 transition-all"
                            title="View state changes"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-700">—</span>
                        )}
                      </td>
                      <td className="py-3 text-center">
                        <button
                          onClick={() => softDeleteAuditLog(log.id)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 transition-all"
                          title="Move to Recycle Bin"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspect Audit Log Modal */}
      {selectedAuditLog && (
        <Modal
          isOpen={!!selectedAuditLog}
          onClose={() => setSelectedAuditLog(null)}
          title="Audit Entry Details"
          subtitle={`Action: ${selectedAuditLog.action} on ${selectedAuditLog.entityType}`}
          maxWidth="lg"
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-700 dark:text-slate-300 font-medium">
              {selectedAuditLog.details}
            </p>

            {selectedAuditLog.previousValueJson && (
              <div>
                <span className="font-bold text-slate-500 block mb-1">Previous State:</span>
                <pre className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] font-mono text-[11px] overflow-x-auto text-slate-800 dark:text-slate-200 max-h-60">
                  {JSON.stringify(JSON.parse(selectedAuditLog.previousValueJson), null, 2)}
                </pre>
              </div>
            )}

            {selectedAuditLog.newValueJson && (
              <div>
                <span className="font-bold text-slate-500 block mb-1">New State:</span>
                <pre className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] font-mono text-[11px] overflow-x-auto text-slate-800 dark:text-slate-200 max-h-60">
                  {JSON.stringify(JSON.parse(selectedAuditLog.newValueJson), null, 2)}
                </pre>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Clear All Audit Logs Confirmation Modal */}
      {confirmClearAudit && (
        <Modal
          isOpen={confirmClearAudit}
          onClose={() => setConfirmClearAudit(false)}
          title="Clear Audit History"
          subtitle="All audit records will be moved to the Recycle Bin."
          maxWidth="sm"
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              Are you sure you want to delete all audit records? They will be safely stored in the Recycle Bin where they can be restored or permanently purged.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmClearAudit(false)}
                className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await clearAllAuditLogs();
                  setConfirmClearAudit(false);
                }}
                className="px-4 py-2 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-md shadow-rose-500/20"
              >
                Move to Recycle Bin
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
