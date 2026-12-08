import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { RechargeModal } from '../components/modals/RechargeModal';
import { ConfirmDeleteModal } from '../components/modals/ConfirmDeleteModal';
import type { RechargeRecord } from '../types';
import {
  Smartphone,
  Zap,
  Wifi,
  Receipt,
  Plus,
  Calendar,
  Clock,
  Trash2,
  Search,
  Layers,
} from 'lucide-react';

export const RechargeView: React.FC = () => {
  const { rechargeRecords, wallets, softDeleteRecord } = useFinance();

  const [activeTab, setActiveTab] = useState<'all' | 'mobile' | 'electricity' | 'wifi' | 'other_bill'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalDefaultCategory, setModalDefaultCategory] = useState<'mobile' | 'electricity' | 'wifi' | 'other_bill'>('mobile');

  // Delete modal state
  const [recordToDelete, setRecordToDelete] = useState<RechargeRecord | null>(null);

  const nonDeletedRecords = rechargeRecords.filter((r) => !r.isDeleted);

  const filteredRecords = nonDeletedRecords.filter((r) => {
    if (activeTab !== 'all' && r.type !== activeTab) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const numMatch = r.phoneNumber?.toLowerCase().includes(q) || false;
      const opMatch = r.operator?.toLowerCase().includes(q) || false;
      const billerMatch = r.billerName?.toLowerCase().includes(q) || false;
      const consumerMatch = r.consumerNumber?.toLowerCase().includes(q) || false;
      const wifiMatch = r.wifiProvider?.toLowerCase().includes(q) || false;
      const custMatch = r.customerId?.toLowerCase().includes(q) || false;
      const noteMatch = r.notes?.toLowerCase().includes(q) || false;
      const methodMatch = r.paymentMethod?.toLowerCase().includes(q) || false;
      return numMatch || opMatch || billerMatch || consumerMatch || wifiMatch || custMatch || noteMatch || methodMatch;
    }
    return true;
  });

  const totalSpentPaise = filteredRecords.reduce((sum, r) => sum + r.amountPaise, 0);

  const openAddModal = (cat: 'mobile' | 'electricity' | 'wifi' | 'other_bill') => {
    setModalDefaultCategory(cat);
    setIsModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!recordToDelete) return;
    await softDeleteRecord('recharge', recordToDelete.id);
    setRecordToDelete(null);
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            CONNECTIVITY, UTILITIES & BILL PAYMENTS
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Recharge & Bills
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Track mobile renewals (prepaid/postpaid), electricity bills, broadband Wi-Fi, and utility payments
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => openAddModal(activeTab === 'all' ? 'mobile' : activeTab)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-gradient-to-b from-[#14B8A6] to-[#0D9488] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#0D9488]/20 transition-all"
          >
            <Plus className="w-4 h-4 stroke-[2.4]" />
            Add New Bill / Recharge
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Total Payments</span>
          <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1 block">
            {formatCurrency(totalSpentPaise, { showPaise: false })}
          </span>
          <span className="text-[11px] text-slate-400 mt-0.5 block">{filteredRecords.length} records</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Mobile Recharges</span>
          <span className="text-xl sm:text-2xl font-bold text-brand-600 dark:text-brand-400 mt-1 block">
            {nonDeletedRecords.filter((r) => r.type === 'mobile').length}
          </span>
          <span className="text-[11px] text-slate-400 mt-0.5 block">Prepaid & Postpaid</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Electricity Bills</span>
          <span className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 block">
            {nonDeletedRecords.filter((r) => r.type === 'electricity').length}
          </span>
          <span className="text-[11px] text-slate-400 mt-0.5 block">Power utility</span>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
          <span className="text-[11px] font-semibold text-slate-400 block uppercase">Wi-Fi & Broadband</span>
          <span className="text-xl sm:text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1 block">
            {nonDeletedRecords.filter((r) => r.type === 'wifi').length}
          </span>
          <span className="text-[11px] text-slate-400 mt-0.5 block">Internet bills</span>
        </div>
      </div>

      {/* Tabs & Search Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-[#0D0E14] overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'all'
                ? 'bg-white dark:bg-[#050609] text-brand-600 dark:text-brand-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            All Bills ({nonDeletedRecords.length})
          </button>
          <button
            onClick={() => setActiveTab('mobile')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'mobile'
                ? 'bg-white dark:bg-[#050609] text-brand-600 dark:text-brand-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
          <button
            onClick={() => setActiveTab('electricity')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'electricity'
                ? 'bg-white dark:bg-[#050609] text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Electricity
          </button>
          <button
            onClick={() => setActiveTab('wifi')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'wifi'
                ? 'bg-white dark:bg-[#050609] text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            Wi-Fi
          </button>
          <button
            onClick={() => setActiveTab('other_bill')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeTab === 'other_bill'
                ? 'bg-white dark:bg-[#050609] text-purple-600 dark:text-purple-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            Other Bills
          </button>
        </div>

        {/* Search Input */}
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search bills, numbers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3.5 py-1.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* Records Table */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6">
        {filteredRecords.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No recharge or bill payment records found. Click &quot;Add New Bill / Recharge&quot; to record one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                  <th className="pb-3.5 font-semibold">Date</th>
                  <th className="pb-3.5 font-semibold">Bill Type</th>
                  <th className="pb-3.5 font-semibold">Biller / Service Details</th>
                  <th className="pb-3.5 font-semibold">Source Account</th>
                  <th className="pb-3.5 font-semibold">Payment Mode</th>
                  <th className="pb-3.5 font-semibold">Validity / Due</th>
                  <th className="pb-3.5 font-semibold text-right">Amount</th>
                  <th className="pb-3.5 font-semibold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredRecords.map((r) => {
                  const wallet = wallets.find((w) => w.id === r.walletId);

                  let badgeColor = 'bg-brand-50 text-brand-600 dark:bg-brand-950/40 dark:text-brand-300';
                  let badgeLabel = 'Mobile Recharge';
                  if (r.type === 'mobile') {
                    badgeLabel = r.subType === 'postpaid' ? 'Mobile Postpaid' : 'Mobile Prepaid';
                  } else if (r.type === 'electricity') {
                    badgeColor = 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
                    badgeLabel = 'Electricity Bill';
                  } else if (r.type === 'wifi') {
                    badgeColor = 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300';
                    badgeLabel = 'Wi-Fi / Broadband';
                  } else {
                    badgeColor = 'bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-300';
                    badgeLabel = r.billCategory ? `${r.billCategory.toUpperCase()} Bill` : 'Utility Bill';
                  }

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04] transition-colors">
                      <td className="py-3.5 text-slate-500 whitespace-nowrap">{r.date}</td>

                      <td className="py-3.5">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${badgeColor}`}>
                          {badgeLabel}
                        </span>
                      </td>

                      <td className="py-3.5">
                        {r.type === 'mobile' ? (
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {r.phoneNumber}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {r.operator || 'Mobile Operator'}
                            </span>
                          </div>
                        ) : r.type === 'electricity' ? (
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {r.billerName || 'Electricity Board'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              Consumer No: {r.consumerNumber || 'N/A'}
                            </span>
                          </div>
                        ) : r.type === 'wifi' ? (
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {r.wifiProvider || 'Broadband ISP'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              Account ID: {r.customerId || 'N/A'}
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {r.billerName || 'Utility Provider'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              Account: {r.consumerNumber || r.customerId || 'N/A'}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Source Account (Requirement 3) */}
                      <td className="py-3.5 text-slate-700 dark:text-slate-300 font-medium">
                        {wallet?.name || 'Wallet'}
                      </td>

                      {/* Payment Mode (Requirement 3) */}
                      <td className="py-3.5">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#0D0E14] text-[10px] font-medium text-slate-600 dark:text-slate-300">
                          {r.paymentMethod || 'UPI'}
                        </span>
                      </td>

                      {/* Validity / Due */}
                      <td className="py-3.5 whitespace-nowrap text-slate-500">
                        {r.validityDays ? (
                          <span>{r.validityDays} Days plan</span>
                        ) : r.nextDueDate || r.billDueDate ? (
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                            <Clock className="w-3.5 h-3.5 text-amber-500" />
                            {r.nextDueDate || r.billDueDate}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 text-right font-bold text-rose-600 text-sm whitespace-nowrap">
                        -{formatCurrency(r.amountPaise)}
                      </td>

                      {/* Action: Delete */}
                      <td className="py-3.5 text-center">
                        <button
                          onClick={() => setRecordToDelete(r)}
                          title="Delete Record (Move to Recycle Bin)"
                          className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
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

      <RechargeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        defaultCategory={modalDefaultCategory}
      />

      <ConfirmDeleteModal
        isOpen={!!recordToDelete}
        onClose={() => setRecordToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Bill / Recharge Record"
        itemName={
          recordToDelete?.type === 'mobile'
            ? `${recordToDelete?.operator || ''} ${recordToDelete?.phoneNumber || ''}`
            : recordToDelete?.billerName || recordToDelete?.wifiProvider || 'Bill Record'
        }
        itemDetails={
          recordToDelete
            ? `Amount: ${formatCurrency(recordToDelete.amountPaise)} on ${recordToDelete.date} (Can be recovered from Recycle Bin)`
            : undefined
        }
      />
    </div>
  );
};
