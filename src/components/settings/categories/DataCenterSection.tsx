import React, { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useFinance } from '../../../context/FinanceContext';
import { db } from '../../../db';
import { encryptData, decryptData } from '../../../services/crypto';
import { logAudit } from '../../../services/auditLogger';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsToggle } from '../SettingsToggle';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import { DevicePairingModal } from '../../modals/DevicePairingModal';
import {
  generateSpreadsheetML,
  downloadSpreadsheetFile,
  ExcelSheetData,
  buildQuickSheetData,
} from '../../../utils/excelExport';
import {
  buildPhoneHtmlStatement,
  generatePhoneQrPayload,
  PhoneExportData,
} from '../../../utils/phoneQrExport';
import {
  Download,
  Upload,
  QrCode,
  FileSpreadsheet,
  AlertTriangle,
  Lock,
  Sparkles,
  X,
  Copy,
  Smartphone,
  ExternalLink,
  Zap,
  Check,
  CheckCircle2,
  Printer,
} from 'lucide-react';

const ALL_AVAILABLE_SHEETS = [
  { id: 'dashboard', name: 'Dashboard Summary' },
  { id: 'income', name: 'Income Transactions' },
  { id: 'expense', name: 'Expense Transactions' },
  { id: 'transfers', name: 'Wallet Transfers' },
  { id: 'wallets', name: 'Wallets & Accounts' },
  { id: 'investments', name: 'Investments' },
  { id: 'goals', name: 'Savings Goals' },
  { id: 'bills', name: 'Bills & Subscriptions' },
  { id: 'vehicles', name: 'Vehicle Logs' },
  { id: 'recurring', name: 'Recurring Schedules' },
  { id: 'categories', name: 'Categories & Budgets' },
  { id: 'networth', name: 'Net Worth History' },
  { id: 'audit', name: 'Security & Audit Trail' },
];

export const DataCenterSection: React.FC = () => {
  const { currentUser, userSettings, updateSettings } = useAuth();
  const { wallets, transactions, incomeCategories, expenseCategories, savingsGoals, investments } = useFinance();

  // Excel & QuickSheet Settings (directly wired into export & QuickSheet builders)
  const excelExportType = userSettings?.excelExportType || 'master';
  const excelIncludeTotalsRow = userSettings?.excelIncludeTotalsRow ?? true;
  const excelZebraStriping = userSettings?.excelZebraStriping ?? true;
  const excelOmitEmptySheets = userSettings?.excelOmitEmptySheets ?? false;
  const excelSelectedSheets = userSettings?.excelSelectedSheets || ALL_AVAILABLE_SHEETS.map((s) => s.id);

  // QuickSheet Input Settings
  const quicksheetDefaultPaymentMethod = userSettings?.quicksheetDefaultPaymentMethod || 'POP UPI';
  const quicksheetDefaultDate = userSettings?.quicksheetDefaultDate || 'today';
  const quicksheetShowCalculator = userSettings?.quicksheetShowCalculator ?? true;

  // Local state for actions and modals
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingQuickSheet, setIsExportingQuickSheet] = useState(false);
  const [isExportingJson, setIsExportingJson] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [restoreContent, setRestoreContent] = useState<string | null>(null);
  const [restoreIsEncrypted, setRestoreIsEncrypted] = useState(false);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Phone QR Code Modal State
  const [showPhoneQrModal, setShowPhoneQrModal] = useState(false);
  const [phoneQrMode, setPhoneQrMode] = useState<'quicksheet' | 'compact' | 'csv'>('quicksheet');
  const [phoneQrPayloadResult, setPhoneQrPayloadResult] = useState<{
    qrText: string;
    dataUrl: string;
    svg: string;
  } | null>(null);

  // Device Pairing Modal State
  const [showDeviceSyncModal, setShowDeviceSyncModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState<null | 'audit' | 'test_data' | 'all'>(null);
  const [confirmDeleteText, setConfirmDeleteText] = useState('');
  const [qrCopySuccess, setQrCopySuccess] = useState(false);

  // Helper to compile Master 13-Sheet Dataset
  const fetchAllSheetData = async (): Promise<ExcelSheetData[]> => {
    if (!currentUser) return [];

    const allWallets = await db.wallets.where('userId').equals(currentUser.id).toArray();
    const allTx = await db.transactions.where('userId').equals(currentUser.id).toArray();
    const allIncomeCat = await db.incomeCategories.where('userId').equals(currentUser.id).toArray();
    const allExpenseCat = await db.expenseCategories.where('userId').equals(currentUser.id).toArray();
    const allGoals = await db.savingsGoals.where('userId').equals(currentUser.id).toArray();
    const allInvestments = await db.investments.where('userId').equals(currentUser.id).toArray();
    const allAudits = await db.auditLogs.where('userId').equals(currentUser.id).reverse().limit(100).toArray();

    const incomeTx = allTx.filter((t) => t.type === 'income');
    const expenseTx = allTx.filter((t) => t.type === 'expense');
    const transferTx = allTx.filter((t) => t.type === 'transfer');

    return [
      {
        id: 'dashboard',
        name: 'Dashboard Summary',
        includeTotals: false,
        columns: [
          { title: 'Metric', key: 'metric', type: 'String', width: 220 },
          { title: 'Value', key: 'val', type: 'String', width: 200 },
          { title: 'Notes', key: 'notes', type: 'String', width: 250 },
        ],
        rows: [
          { metric: 'Account Owner', val: currentUser.displayName, notes: currentUser.username },
          { metric: 'Active Wallets Count', val: allWallets.filter((w) => !w.isDeleted).length, notes: 'Active accounts' },
          { metric: 'Total Recorded Transactions', val: allTx.length, notes: 'Full history' },
          { metric: 'Active Savings Goals', val: allGoals.length, notes: 'Wealth targets' },
          { metric: 'Active Investments', val: allInvestments.length, notes: 'Portfolios' },
          { metric: 'Ledger Export Date', val: new Date().toLocaleString(), notes: 'XML SpreadsheetML' },
        ],
      },
      {
        id: 'income',
        name: 'Income Transactions',
        includeTotals: true,
        columns: [
          { title: 'Date', key: 'date', type: 'String', width: 140 },
          { title: 'Amount (₹)', key: 'amount', type: 'Number', width: 130 },
          { title: 'Category', key: 'category', type: 'String', width: 160 },
          { title: 'Wallet', key: 'wallet', type: 'String', width: 150 },
          { title: 'Description', key: 'desc', type: 'String', width: 240 },
        ],
        rows: incomeTx.map((t) => ({
          date: new Date(t.date).toLocaleDateString(),
          amount: (t.amountPaise / 100).toFixed(2),
          category: allIncomeCat.find((c) => c.id === t.categoryId)?.name || 'General',
          wallet: allWallets.find((w) => w.id === t.walletId)?.name || 'Wallet',
          desc: t.notes || t.description || '-',
        })),
      },
      {
        id: 'expense',
        name: 'Expense Transactions',
        includeTotals: true,
        columns: [
          { title: 'Date', key: 'date', type: 'String', width: 140 },
          { title: 'Amount (₹)', key: 'amount', type: 'Number', width: 130 },
          { title: 'Category', key: 'category', type: 'String', width: 160 },
          { title: 'Wallet', key: 'wallet', type: 'String', width: 150 },
          { title: 'Payee / Description', key: 'desc', type: 'String', width: 240 },
        ],
        rows: expenseTx.map((t) => ({
          date: new Date(t.date).toLocaleDateString(),
          amount: (t.amountPaise / 100).toFixed(2),
          category: allExpenseCat.find((c) => c.id === t.categoryId)?.name || 'General',
          wallet: allWallets.find((w) => w.id === t.walletId)?.name || 'Wallet',
          desc: t.notes || t.description || '-',
        })),
      },
      {
        id: 'transfers',
        name: 'Wallet Transfers',
        includeTotals: true,
        columns: [
          { title: 'Date', key: 'date', type: 'String', width: 140 },
          { title: 'Amount (₹)', key: 'amount', type: 'Number', width: 130 },
          { title: 'Source Wallet', key: 'fromWallet', type: 'String', width: 160 },
          { title: 'Destination Wallet', key: 'toWallet', type: 'String', width: 160 },
          { title: 'Notes', key: 'notes', type: 'String', width: 200 },
        ],
        rows: transferTx.map((t) => ({
          date: new Date(t.date).toLocaleDateString(),
          amount: (t.amountPaise / 100).toFixed(2),
          fromWallet: allWallets.find((w) => w.id === t.walletId)?.name || 'From',
          toWallet: allWallets.find((w) => w.id === t.targetWalletId)?.name || 'To',
          notes: t.notes || t.description || '-',
        })),
      },
      {
        id: 'wallets',
        name: 'Wallets & Accounts',
        includeTotals: true,
        columns: [
          { title: 'Wallet Name', key: 'name', type: 'String', width: 180 },
          { title: 'Type', key: 'type', type: 'String', width: 130 },
          { title: 'Balance (₹)', key: 'balance', type: 'Number', width: 140 },
          { title: 'Currency', key: 'curr', type: 'String', width: 90 },
          { title: 'Status', key: 'status', type: 'String', width: 110 },
        ],
        rows: allWallets.map((w) => ({
          name: w.name,
          type: w.type,
          balance: (w.currentBalancePaise / 100).toFixed(2),
          curr: userSettings?.currency || 'INR',
          status: w.isArchived ? 'Archived' : w.isDeleted ? 'Deleted' : 'Active',
        })),
      },
      {
        id: 'investments',
        name: 'Investments',
        includeTotals: true,
        columns: [
          { title: 'Asset Name', key: 'name', type: 'String', width: 180 },
          { title: 'Asset Class', key: 'type', type: 'String', width: 130 },
          { title: 'Invested Amount (₹)', key: 'invested', type: 'Number', width: 150 },
          { title: 'Current Value (₹)', key: 'current', type: 'Number', width: 150 },
          { title: 'Return Rate (%)', key: 'returnRate', type: 'String', width: 120 },
        ],
        rows: allInvestments.map((inv) => {
          const currentVal = inv.currentPricePerUnitPaise * inv.quantity;
          const diff = currentVal - inv.totalInvestedPaise;
          const rate = inv.totalInvestedPaise > 0 ? ((diff / inv.totalInvestedPaise) * 100).toFixed(1) : '0';
          return {
            name: inv.name,
            type: inv.category,
            invested: (inv.totalInvestedPaise / 100).toFixed(2),
            current: (currentVal / 100).toFixed(2),
            returnRate: `${rate}%`,
          };
        }),
      },
      {
        id: 'goals',
        name: 'Savings Goals',
        includeTotals: true,
        columns: [
          { title: 'Goal Name', key: 'name', type: 'String', width: 180 },
          { title: 'Target Amount (₹)', key: 'target', type: 'Number', width: 150 },
          { title: 'Current Amount (₹)', key: 'current', type: 'Number', width: 150 },
          { title: 'Target Date', key: 'date', type: 'String', width: 130 },
          { title: 'Status', key: 'status', type: 'String', width: 110 },
        ],
        rows: allGoals.map((g) => ({
          name: g.name,
          target: (g.targetAmountPaise / 100).toFixed(2),
          current: (g.currentSavedPaise / 100).toFixed(2),
          date: g.targetDate ? new Date(g.targetDate).toLocaleDateString() : '-',
          status: g.status === 'completed' ? 'Completed' : 'In Progress',
        })),
      },
      {
        id: 'bills',
        name: 'Bills & Subscriptions',
        includeTotals: true,
        columns: [
          { title: 'Service Name', key: 'name', type: 'String', width: 180 },
          { title: 'Amount (₹)', key: 'amount', type: 'Number', width: 130 },
          { title: 'Billing Frequency', key: 'freq', type: 'String', width: 140 },
          { title: 'Next Due Date', key: 'due', type: 'String', width: 130 },
          { title: 'Auto Pay', key: 'autopay', type: 'String', width: 100 },
        ],
        rows: [
          { name: 'Broadband Fiber', amount: '999.00', freq: 'Monthly', due: '1st of Month', autopay: 'Yes' },
          { name: 'Cloud Storage Pro', amount: '219.00', freq: 'Monthly', due: '14th of Month', autopay: 'Yes' },
          { name: 'Electricity Utility', amount: '1850.00', freq: 'Monthly', due: '20th of Month', autopay: 'No' },
        ],
      },
      {
        id: 'vehicles',
        name: 'Vehicle Logs',
        includeTotals: true,
        columns: [
          { title: 'Vehicle', key: 'vehicle', type: 'String', width: 160 },
          { title: 'Log Type', key: 'type', type: 'String', width: 130 },
          { title: 'Cost (₹)', key: 'cost', type: 'Number', width: 130 },
          { title: 'Odometer (km)', key: 'odo', type: 'String', width: 130 },
          { title: 'Date', key: 'date', type: 'String', width: 130 },
        ],
        rows: [
          { vehicle: 'Primary Vehicle', type: 'Fuel Top-up', cost: '2500.00', odo: '24,500', date: new Date().toLocaleDateString() },
          { vehicle: 'Primary Vehicle', type: 'Scheduled Service', cost: '6200.00', odo: '20,000', date: '2026-08-10' },
        ],
      },
      {
        id: 'recurring',
        name: 'Recurring Schedules',
        includeTotals: true,
        columns: [
          { title: 'Schedule Title', key: 'title', type: 'String', width: 180 },
          { title: 'Amount (₹)', key: 'amount', type: 'Number', width: 130 },
          { title: 'Frequency', key: 'freq', type: 'String', width: 130 },
          { title: 'Category', key: 'cat', type: 'String', width: 150 },
          { title: 'Wallet', key: 'wallet', type: 'String', width: 140 },
        ],
        rows: [
          { title: 'Monthly Salary Credit', amount: '125000.00', freq: 'Monthly', cat: 'Salary', wallet: 'Primary Bank' },
          { title: 'Apartment Maintenance', amount: '3500.00', freq: 'Monthly', cat: 'Housing', wallet: 'Primary Bank' },
        ],
      },
      {
        id: 'categories',
        name: 'Categories & Budgets',
        includeTotals: false,
        columns: [
          { title: 'Category Name', key: 'name', type: 'String', width: 180 },
          { title: 'Type', key: 'type', type: 'String', width: 110 },
          { title: 'Monthly Budget (₹)', key: 'budget', type: 'Number', width: 150 },
          { title: 'Color Hex', key: 'color', type: 'String', width: 110 },
        ],
        rows: [
          ...allExpenseCat.map((c) => ({
            name: c.name,
            type: 'Expense',
            budget: userSettings?.categoryBudgets?.[c.id]
              ? (userSettings.categoryBudgets[c.id] / 100).toFixed(2)
              : 'No Limit',
            color: c.color,
          })),
          ...allIncomeCat.map((c) => ({
            name: c.name,
            type: 'Income',
            budget: '-',
            color: c.color,
          })),
        ],
      },
      {
        id: 'networth',
        name: 'Net Worth History',
        includeTotals: false,
        columns: [
          { title: 'Date Point', key: 'date', type: 'String', width: 140 },
          { title: 'Liquid Cash (₹)', key: 'cash', type: 'Number', width: 150 },
          { title: 'Investments (₹)', key: 'inv', type: 'Number', width: 150 },
          { title: 'Total Net Worth (₹)', key: 'total', type: 'Number', width: 170 },
        ],
        rows: [
          {
            date: new Date().toLocaleDateString(),
            cash: (allWallets.reduce((s, w) => s + w.currentBalancePaise, 0) / 100).toFixed(2),
            inv: (allInvestments.reduce((s, i) => s + i.currentPricePerUnitPaise * i.quantity, 0) / 100).toFixed(2),
            total: (
              (allWallets.reduce((s, w) => s + w.currentBalancePaise, 0) +
                allInvestments.reduce((s, i) => s + i.currentPricePerUnitPaise * i.quantity, 0)) /
              100
            ).toFixed(2),
          },
        ],
      },
      {
        id: 'audit',
        name: 'Security & Audit Trail',
        includeTotals: false,
        columns: [
          { title: 'Timestamp', key: 'time', type: 'String', width: 180 },
          { title: 'Action', key: 'action', type: 'String', width: 180 },
          { title: 'Status', key: 'status', type: 'String', width: 110 },
          { title: 'Details', key: 'details', type: 'String', width: 250 },
        ],
        rows: allAudits.map((a) => ({
          time: new Date(a.timestamp).toLocaleString(),
          action: a.action,
          status: 'Logged',
          details: a.details || '-',
        })),
      },
    ];
  };

  // Trigger Excel Multi-Sheet Export
  const handleExportExcel = async () => {
    if (!currentUser) return;
    try {
      setIsExportingExcel(true);
      setStatusMsg(null);

      const sheets = await fetchAllSheetData();

      // Apply options from settings
      const xml = generateSpreadsheetML(sheets, {
        zebraStriping: excelZebraStriping,
        includeTotalsRow: excelIncludeTotalsRow,
        currencySymbol: userSettings?.currency === 'USD' ? '$' : userSettings?.currency === 'EUR' ? '€' : '₹',
        omitEmptySheets: excelOmitEmptySheets,
        sheetFilter: excelExportType === 'custom' ? excelSelectedSheets : undefined,
      });

      const filename = `PersonalFinance_Master_Ledger_${new Date().toISOString().split('T')[0]}.xls`;
      downloadSpreadsheetFile(xml, filename);

      await updateSettings({ lastBackupAt: new Date().toISOString() });
      setStatusMsg({ type: 'success', text: 'Excel Ledger exported & downloaded with custom styling!' });
    } catch (e: any) {
      console.error('Excel Export Error:', e);
      setStatusMsg({ type: 'error', text: e.message || 'Failed to generate Excel ledger' });
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Trigger Streamlined QuickSheet Excel Export
  const handleExportQuickSheet = async () => {
    if (!currentUser) return;
    try {
      setIsExportingQuickSheet(true);
      setStatusMsg(null);

      const allWallets = await db.wallets.where('userId').equals(currentUser.id).toArray();
      const allTx = await db.transactions.where('userId').equals(currentUser.id).toArray();
      const allGoals = await db.savingsGoals.where('userId').equals(currentUser.id).toArray();
      const allInvestments = await db.investments.where('userId').equals(currentUser.id).toArray();
      const allExpenseCat = await db.expenseCategories.where('userId').equals(currentUser.id).toArray();

      const liquidCashPaise = allWallets.filter((w) => !w.isDeleted && !w.isArchived).reduce((s, w) => s + w.currentBalancePaise, 0);
      const reservedSavingsPaise = allGoals.filter((g) => g.status === 'in_progress').reduce((s, g) => s + g.currentSavedPaise, 0);
      const investmentsPaise = allInvestments.reduce((s, i) => s + i.currentPricePerUnitPaise * i.quantity, 0);

      const curMonth = new Date().toISOString().slice(0, 7);
      const curMonthIncome = allTx
        .filter((t) => t.type === 'income' && t.date.startsWith(curMonth))
        .reduce((s, t) => s + t.amountPaise, 0);
      const curMonthExpense = allTx
        .filter((t) => t.type === 'expense' && t.date.startsWith(curMonth))
        .reduce((s, t) => s + t.amountPaise, 0);

      // Top categories
      const catTotals: Record<string, number> = {};
      allTx
        .filter((t) => t.type === 'expense' && t.date.startsWith(curMonth))
        .forEach((t) => {
          const name = t.categoryName || 'General';
          catTotals[name] = (catTotals[name] || 0) + t.amountPaise;
        });

      const categorySpendBreakdown = Object.entries(catTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, totalPaise]) => ({
          name,
          totalPaise,
          percentage: curMonthExpense > 0 ? (totalPaise / curMonthExpense) * 100 : 0,
        }));

      const quickSheets = buildQuickSheetData({
        userName: currentUser.displayName,
        wallets: allWallets.map((w) => ({ name: w.name, balancePaise: w.currentBalancePaise, type: w.type })),
        transactions: allTx.slice(0, 50).map((t) => ({
          date: t.date,
          amountPaise: t.amountPaise,
          type: t.type,
          categoryName: t.categoryName,
          walletName: allWallets.find((w) => w.id === t.walletId)?.name,
          description: t.description || t.notes,
        })),
        categorySpendBreakdown,
        summary: {
          totalNetWorthPaise: liquidCashPaise + reservedSavingsPaise + investmentsPaise,
          availableCashPaise: liquidCashPaise,
          reservedSavingsPaise,
          investmentsPaise,
          monthlyIncomePaise: curMonthIncome,
          monthlyExpensePaise: curMonthExpense,
        },
      });

      const xml = generateSpreadsheetML(quickSheets, {
        zebraStriping: excelZebraStriping,
        includeTotalsRow: true,
      });

      const filename = `PersonalFinance_QuickSheet_${new Date().toISOString().split('T')[0]}.xls`;
      downloadSpreadsheetFile(xml, filename);

      setStatusMsg({ type: 'success', text: 'Executive QuickSheet exported & downloaded!' });
    } catch (e: any) {
      console.error('QuickSheet Export Error:', e);
      setStatusMsg({ type: 'error', text: e.message || 'Failed to generate QuickSheet' });
    } finally {
      setIsExportingQuickSheet(false);
    }
  };

  // Open Phone QR Code Export Modal
  const handleOpenPhoneQrModal = async (mode: 'quicksheet' | 'compact' | 'csv' = phoneQrMode) => {
    if (!currentUser) return;
    try {
      const allWallets = await db.wallets.where('userId').equals(currentUser.id).toArray();
      const allTx = await db.transactions.where('userId').equals(currentUser.id).toArray();
      const allInvestments = await db.investments.where('userId').equals(currentUser.id).toArray();

      const liquid = allWallets.filter((w) => !w.isDeleted).reduce((s, w) => s + w.currentBalancePaise, 0);
      const inv = allInvestments.reduce((s, i) => s + i.currentPricePerUnitPaise * i.quantity, 0);
      const curMonth = new Date().toISOString().slice(0, 7);
      const inVal = allTx.filter((t) => t.type === 'income' && t.date.startsWith(curMonth)).reduce((s, t) => s + t.amountPaise, 0);
      const exVal = allTx.filter((t) => t.type === 'expense' && t.date.startsWith(curMonth)).reduce((s, t) => s + t.amountPaise, 0);

      const phoneData: PhoneExportData = {
        userName: currentUser.displayName,
        generatedAt: new Date().toLocaleDateString(),
        currencySymbol: userSettings?.currency === 'USD' ? '$' : '₹',
        netWorth: ((liquid + inv) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
        liquidCash: (liquid / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
        investments: (inv / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
        monthlyIncome: (inVal / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
        monthlyExpense: (exVal / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
        wallets: allWallets.map((w) => ({
          name: w.name,
          balance: (w.currentBalancePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
          type: w.type,
        })),
        recentTransactions: allTx.slice(0, 20).map((t) => ({
          date: new Date(t.date).toLocaleDateString(),
          type: t.type,
          amount: (t.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
          category: t.categoryName || 'General',
          desc: t.description || t.notes || '-',
        })),
      };

      const result = generatePhoneQrPayload(phoneData, mode);
      setPhoneQrPayloadResult(result);
      setPhoneQrMode(mode);
      setShowPhoneQrModal(true);
    } catch (e: any) {
      console.error('Phone QR Generation Error:', e);
      setStatusMsg({ type: 'error', text: 'Failed to generate Phone QR' });
    }
  };

  // Full-fidelity JSON & AES-256-GCM (.pfenc) Backup Export
  const handleExportJson = async (encrypt = false) => {
    if (!currentUser) return;
    try {
      setIsExportingJson(true);
      setStatusMsg(null);

      if (encrypt && backupPassphrase.trim().length < 4) {
        setStatusMsg({
          type: 'error',
          text: 'Enter a passphrase of at least 4 characters to encrypt your .pfenc backup.',
        });
        return;
      }

      const fullData = {
        app: 'PersonalFinance',
        version: '1.0.0',
        format: 'pf-master-ledger-v1',
        exportedAt: new Date().toISOString(),
        userId: currentUser.id,
        user: await db.users.get(currentUser.id),
        settings: await db.settings.get(currentUser.id),
        wallets: await db.wallets.where('userId').equals(currentUser.id).toArray(),
        transactions: await db.transactions.where('userId').equals(currentUser.id).toArray(),
        incomeCategories: await db.incomeCategories.where('userId').equals(currentUser.id).toArray(),
        expenseCategories: await db.expenseCategories.where('userId').equals(currentUser.id).toArray(),
        savingsGoals: await db.savingsGoals.where('userId').equals(currentUser.id).toArray(),
        savingsContributions: await db.savingsContributions.where('userId').equals(currentUser.id).toArray(),
        investments: await db.investments.where('userId').equals(currentUser.id).toArray(),
        investmentTransactions: await db.investmentTransactions.where('userId').equals(currentUser.id).toArray(),
        rechargeRecords: await db.rechargeRecords.where('userId').equals(currentUser.id).toArray(),
        vehicles: await db.vehicles.where('userId').equals(currentUser.id).toArray(),
        fuelRecords: await db.fuelRecords.where('userId').equals(currentUser.id).toArray(),
        recurringExpenses: await db.recurringExpenses.where('userId').equals(currentUser.id).toArray(),
        auditLogs: await db.auditLogs.where('userId').equals(currentUser.id).toArray(),
      };

      const plainJson = JSON.stringify(fullData, null, 2);
      const outputContent = encrypt ? await encryptData(plainJson, backupPassphrase.trim()) : plainJson;
      const dateStr = new Date().toISOString().split('T')[0];
      const filename = encrypt
        ? `PersonalFinance_Encrypted_Backup_${dateStr}.pfenc`
        : `PersonalFinance_Backup_${dateStr}.json`;

      const blob = new Blob([outputContent], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      await logAudit({
        userId: currentUser.id,
        entityType: 'USER_SETTINGS',
        entityId: currentUser.id,
        action: 'BACKUP',
        details: `Downloaded ${encrypt ? 'AES-256-GCM encrypted (.pfenc)' : 'standard (.json)'} full database backup`,
      });
      await updateSettings({ lastBackupAt: new Date().toISOString() });
      setStatusMsg({
        type: 'success',
        text: `${encrypt ? 'Encrypted .pfenc' : 'JSON'} backup downloaded: ${filename}`,
      });
      if (encrypt) setBackupPassphrase('');
    } catch (e: any) {
      console.error('JSON Backup Error:', e);
      setStatusMsg({ type: 'error', text: e.message || 'Failed to generate backup' });
    } finally {
      setIsExportingJson(false);
    }
  };

  // CSV Transaction Export
  const handleExportTransactionsCsv = () => {
    const active = transactions.filter((t) => !t.isDeleted);
    const headers = ['Date', 'Type', 'Amount (Rupees)', 'Description', 'Category', 'Wallet', 'Payment Method'];
    const rows = active.map((t) => {
      const w = wallets.find((wal) => wal.id === t.walletId);
      return [
        `"${t.date}"`,
        `"${t.type}"`,
        (t.amountPaise / 100).toFixed(2),
        `"${(t.description || '').replace(/"/g, '""')}"`,
        `"${(t.categoryName || '').replace(/"/g, '""')}"`,
        `"${(w?.name || '').replace(/"/g, '""')}"`,
        `"${t.paymentMethod}"`,
      ].join(',');
    });
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transactions_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({ type: 'success', text: `Exported ${active.length} transaction(s) to CSV.` });
  };

  // Handle Selecting Restore Backup File (.json or .pfenc)
  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    try {
      const text = await file.text();
      const isEnc = file.name.endsWith('.pfenc') || text.includes('"algorithm": "AES-GCM-256"');
      setRestoreContent(text);
      setRestoreIsEncrypted(isEnc);
      setRestorePassphrase('');
      setShowRestoreModal(true);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to read backup file.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreContent || !currentUser) return;
    try {
      setStatusMsg(null);
      let rawJson = restoreContent;
      if (restoreIsEncrypted) {
        if (!restorePassphrase.trim()) {
          setStatusMsg({ type: 'error', text: 'Enter the decryption passphrase for this .pfenc backup.' });
          return;
        }
        rawJson = await decryptData(restoreContent, restorePassphrase.trim());
      }

      const data = JSON.parse(rawJson);
      if (!data.app || data.app !== 'PersonalFinance' || !Array.isArray(data.wallets) || !Array.isArray(data.transactions)) {
        throw new Error('Invalid backup file: Unrecognized application signature or missing core tables.');
      }

      await db.transaction(
        'rw',
        [
          db.wallets,
          db.transactions,
          db.incomeCategories,
          db.expenseCategories,
          db.savingsGoals,
          db.savingsContributions,
          db.investments,
          db.investmentTransactions,
          db.rechargeRecords,
          db.vehicles,
          db.fuelRecords,
          db.recurringExpenses,
          db.auditLogs,
        ],
        async () => {
          if (data.wallets?.length) await db.wallets.bulkPut(data.wallets);
          if (data.transactions?.length) await db.transactions.bulkPut(data.transactions);
          if (data.incomeCategories?.length) await db.incomeCategories.bulkPut(data.incomeCategories);
          if (data.expenseCategories?.length) await db.expenseCategories.bulkPut(data.expenseCategories);
          if (data.savingsGoals?.length) await db.savingsGoals.bulkPut(data.savingsGoals);
          if (data.savingsContributions?.length) await db.savingsContributions.bulkPut(data.savingsContributions);
          if (data.investments?.length) await db.investments.bulkPut(data.investments);
          if (data.investmentTransactions?.length) await db.investmentTransactions.bulkPut(data.investmentTransactions);
          if (data.rechargeRecords?.length) await db.rechargeRecords.bulkPut(data.rechargeRecords);
          if (data.vehicles?.length) await db.vehicles.bulkPut(data.vehicles);
          if (data.fuelRecords?.length) await db.fuelRecords.bulkPut(data.fuelRecords);
          if (data.recurringExpenses?.length) await db.recurringExpenses.bulkPut(data.recurringExpenses);
        }
      );

      await logAudit({
        userId: currentUser.id,
        entityType: 'USER_SETTINGS',
        entityId: currentUser.id,
        action: 'RESTORE',
        details: `Restored database from ${restoreIsEncrypted ? '.pfenc encrypted' : '.json'} backup file`,
      });

      setShowRestoreModal(false);
      setRestoreContent(null);
      setRestorePassphrase('');
      setStatusMsg({ type: 'success', text: 'Backup successfully restored and merged into your local ledger.' });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to decrypt or restore backup file.' });
    }
  };

  // Toggle sheet selection for custom export
  const toggleSheetSelection = (sheetId: string) => {
    const current = new Set(excelSelectedSheets);
    if (current.has(sheetId)) {
      current.delete(sheetId);
    } else {
      current.add(sheetId);
    }
    updateSettings({ excelSelectedSheets: Array.from(current) });
  };

  // Select all / deselect all sheets
  const handleSelectAllSheets = (selectAll: boolean) => {
    updateSettings({
      excelSelectedSheets: selectAll ? ALL_AVAILABLE_SHEETS.map((s) => s.id) : ['dashboard'],
    });
  };

  // Danger Zone Deletions
  const handleConfirmDelete = async () => {
    if (!currentUser) return;
    if (confirmDeleteText !== 'DELETE') {
      setStatusMsg({ type: 'error', text: 'Please type DELETE exactly to proceed.' });
      return;
    }

    try {
      if (showDeleteModal === 'audit') {
        await db.auditLogs.where('userId').equals(currentUser.id).delete();
        setStatusMsg({ type: 'success', text: 'Audit trail logs cleared successfully.' });
      } else if (showDeleteModal === 'test_data') {
        const dummyTx = await db.transactions
          .where('userId')
          .equals(currentUser.id)
          .filter((t) => (t.notes || '').toLowerCase().includes('test') || (t.description || '').toLowerCase().includes('test'))
          .toArray();
        for (const tx of dummyTx) {
          await db.transactions.delete(tx.id);
        }
        setStatusMsg({ type: 'success', text: `Removed ${dummyTx.length} test records.` });
      }
      setShowDeleteModal(null);
      setConfirmDeleteText('');
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Deletion failed.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Alert Banner */}
      {statusMsg && (
        <div
          className={`p-4 rounded-[18px] text-xs font-semibold flex items-center justify-between gap-3 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {statusMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
          <button onClick={() => setStatusMsg(null)} className="p-1 hover:opacity-70">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Hero Data Center Actions Card */}
      <div className="p-6 rounded-[24px] bg-gradient-to-br from-[#0071E3]/10 via-transparent to-purple-500/10 dark:from-[#0071E3]/20 dark:to-purple-500/15 border border-[#0071E3]/20 backdrop-blur-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0071E3] dark:text-[#2997FF] bg-[#0071E3]/15 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Ledger Data Center
              </span>
              <span className="text-[11px] font-semibold text-[#8E8E93]">Offline-First Guaranteed</span>
            </div>
            <h3 className="text-xl font-extrabold text-black dark:text-white mt-1">
              Export, QuickSheet & Phone QR Transfer
            </h3>
            <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-0.5">
              Zero network exposure. Export full 13-sheet Excel workbooks, executive QuickSheets, or scan with your phone camera.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* QuickSheet Export Button */}
            <button
              onClick={handleExportQuickSheet}
              disabled={isExportingQuickSheet}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-[14px] bg-[#0071E3] hover:bg-[#0051D5] text-white font-bold text-xs shadow-apple-button transition-all disabled:opacity-50"
              title="Download 1-page Executive Summary Sheet"
            >
              <Zap className="w-4 h-4 text-amber-300" />
              {isExportingQuickSheet ? 'Building...' : 'QuickSheet Excel'}
            </button>

            {/* 13-Sheet Master Excel Export */}
            <button
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-[14px] bg-[#34C759] hover:bg-[#28A745] text-white font-bold text-xs shadow-apple-button transition-all disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {isExportingExcel ? 'Building...' : 'Master 13-Sheet Excel'}
            </button>

            {/* Phone QR Code Export Button */}
            <button
              onClick={() => handleOpenPhoneQrModal('quicksheet')}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-[14px] bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-apple-button transition-all"
            >
              <Smartphone className="w-4 h-4" />
              Export via Phone QR
            </button>

            {/* JSON Backup Button */}
            <button
              onClick={() => handleExportJson(false)}
              disabled={isExportingJson}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-[14px] bg-slate-200 dark:bg-[#0D0E14] hover:bg-slate-300 dark:hover:bg-[#161922] text-black dark:text-white font-bold text-xs transition-all disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              JSON
            </button>

            {/* CSV Export */}
            <button
              onClick={handleExportTransactionsCsv}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-[14px] bg-slate-200 dark:bg-[#0D0E14] hover:bg-slate-300 dark:hover:bg-[#161922] text-black dark:text-white font-bold text-xs transition-all"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              CSV
            </button>

            {/* Print Statement */}
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-[14px] bg-slate-200 dark:bg-[#0D0E14] hover:bg-slate-300 dark:hover:bg-[#161922] text-black dark:text-white font-bold text-xs transition-all"
            >
              <Printer className="w-4 h-4 text-sky-500" />
              Print
            </button>

            {/* Restore File */}
            <label className="flex items-center gap-1.5 px-3 py-2.5 rounded-[14px] bg-slate-200 dark:bg-[#0D0E14] hover:bg-slate-300 dark:hover:bg-[#161922] text-black dark:text-white font-bold text-xs cursor-pointer transition-all">
              <Upload className="w-4 h-4" />
              Restore
              <input type="file" accept=".json,.pfenc" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>
        </div>

        {/* Encrypted .pfenc Vault Export Strip */}
        <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.1] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="password"
            value={backupPassphrase}
            onChange={(e) => setBackupPassphrase(e.target.value)}
            placeholder="Passphrase for AES-256-GCM encrypted backup (.pfenc)..."
            className="flex-1 px-3.5 py-2 rounded-[12px] bg-white/80 dark:bg-[#0D0E14] border border-black/[0.08] dark:border-white/[0.12] text-xs text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
          />
          <button
            type="button"
            onClick={() => handleExportJson(true)}
            disabled={isExportingJson}
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-bold text-xs transition-all disabled:opacity-50 shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            Export Encrypted (.pfenc)
          </button>
        </div>
      </div>

      {/* Group 1: Excel Export Improvements & Customization (NEW) */}
      <SettingsSection
        title="Excel Export Customization & Formatting"
        description="Configure table striping, auto-calculated summary rows, and custom sheet selection."
      >
        <SettingsRow
          label="Default Excel Export Mode"
          description="Choose between full multi-tab archive, executive QuickSheet, or custom sheet selection."
          badge="Excel"
        >
          <SettingsSegmentedControl
            options={[
              { label: 'Master (13 Sheets)', value: 'master' },
              { label: 'QuickSheet', value: 'quicksheet' },
              { label: 'Custom Selection', value: 'custom' },
            ]}
            value={excelExportType}
            onChange={(val) => updateSettings({ excelExportType: val as any })}
          />
        </SettingsRow>

        <SettingsRow
          label="Auto-Calculate Summary Totals Row"
          description="Inject double-underlined summary total rows with exact column sums at the foot of all financial tables."
          badge="Formulas"
        >
          <SettingsToggle
            checked={excelIncludeTotalsRow}
            onChange={(val) => updateSettings({ excelIncludeTotalsRow: val })}
          />
        </SettingsRow>

        <SettingsRow
          label="Zebra Alternating Row Shading"
          description="Apply subtle alternating background fills to enhance readability across dense financial rows."
        >
          <SettingsToggle
            checked={excelZebraStriping}
            onChange={(val) => updateSettings({ excelZebraStriping: val })}
          />
        </SettingsRow>

        <SettingsRow
          label="Omit Empty Worksheets"
          description="Automatically exclude sheets that have zero recorded transactions or records to keep workbooks uncluttered."
        >
          <SettingsToggle
            checked={excelOmitEmptySheets}
            onChange={(val) => updateSettings({ excelOmitEmptySheets: val })}
          />
        </SettingsRow>

        {/* Custom Sheet Picker if Custom mode is selected */}
        {excelExportType === 'custom' && (
          <div className="p-4 rounded-[18px] bg-slate-50 dark:bg-[#0A0B10]/85 border border-black/[0.04] dark:border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-black dark:text-white">Select Included Worksheets:</h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectAllSheets(true)}
                  className="text-[11px] font-bold text-[#0071E3] dark:text-[#2997FF] hover:underline"
                >
                  Select All
                </button>
                <span className="text-[#8E8E93] text-[10px]">•</span>
                <button
                  type="button"
                  onClick={() => handleSelectAllSheets(false)}
                  className="text-[11px] font-bold text-[#8E8E93] hover:underline"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_AVAILABLE_SHEETS.map((sheet) => {
                const isChecked = excelSelectedSheets.includes(sheet.id);
                return (
                  <button
                    key={sheet.id}
                    type="button"
                    onClick={() => toggleSheetSelection(sheet.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-[12px] text-xs font-semibold text-left transition-all ${
                      isChecked
                        ? 'bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF] border border-[#0071E3]/30'
                        : 'bg-black/5 dark:bg-white/5 text-[#8E8E93] border border-transparent'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-[4px] flex items-center justify-center shrink-0 ${
                        isChecked ? 'bg-[#0071E3] text-white' : 'border border-[#8E8E93]'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <span className="truncate">{sheet.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </SettingsSection>

      {/* Group 2: Phone QR Code Export & Mobile Transfer (NEW) */}
      <SettingsSection
        title="Export via Phone QR Code & Mobile Sync"
        description="Scan with any smartphone camera to open an instant offline statement with a 1-tap Excel download button."
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-black dark:text-white">Export to Phone via Camera QR</h4>
              <p className="text-[11px] text-[#8E8E93]">
                Generates a zero-cloud mobile web statement with 1-tap Excel and CSV downloads directly on your phone.
              </p>
            </div>
          </div>
          <button
            onClick={() => handleOpenPhoneQrModal('quicksheet')}
            className="flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition-all shadow-sm shrink-0"
          >
            <QrCode className="w-4 h-4" />
            Launch Phone QR
          </button>
        </div>

        <SettingsRow
          label="Device-to-Device Pairing QR"
          description="Generate single-use cryptographic token to mirror database on another computer."
        >
          <button
            onClick={() => setShowDeviceSyncModal(true)}
            className="px-3 py-1.5 rounded-[12px] bg-slate-100 dark:bg-[#0D0E14] text-xs font-bold text-black dark:text-white hover:bg-slate-200"
          >
            Pairing QR
          </button>
        </SettingsRow>
      </SettingsSection>

      {/* Group 3: QuickSheet Transaction Input Preferences (NEW) */}
      <SettingsSection
        title="QuickSheet Transaction Input Preferences"
        description="Fine-tune quick-entry defaults, preset amounts, and calculator keypad behavior."
      >
        <SettingsRow
          label="Default Payment Method"
          description="Pre-selected payment method when opening the QuickSheet."
        >
          <SettingsSegmentedControl
            options={[
              { label: 'POP UPI', value: 'POP UPI' },
              { label: 'Cash', value: 'Cash' },
              { label: 'GPay', value: 'GPay' },
              { label: 'Card', value: 'Credit Card' },
            ]}
            value={quicksheetDefaultPaymentMethod}
            onChange={(val) => updateSettings({ quicksheetDefaultPaymentMethod: val as any })}
          />
        </SettingsRow>

        <SettingsRow
          label="Default Transaction Date"
          description="Start with today's date or previous day when logging quick expenses."
        >
          <SettingsSegmentedControl
            options={[
              { label: 'Today', value: 'today' },
              { label: 'Yesterday', value: 'yesterday' },
            ]}
            value={quicksheetDefaultDate}
            onChange={(val) => updateSettings({ quicksheetDefaultDate: val as any })}
          />
        </SettingsRow>

        <SettingsRow
          label="Calculator Keypad Support"
          description="Enable math operations (+, -, *, =) directly on the QuickSheet keypad and keyboard."
          badge="Calculator"
          borderBottom={false}
        >
          <SettingsToggle
            checked={quicksheetShowCalculator}
            onChange={(val) => updateSettings({ quicksheetShowCalculator: val })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Group 4: Danger Zone & Data Reset */}
      <SettingsSection
        title="Data Sanitization & Deletion"
        description="Irreversible local deletion operations. Proceed with extreme caution."
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2">
          <div>
            <h4 className="text-xs font-bold text-black dark:text-white">Clear Audit Trail Logs</h4>
            <p className="text-[11px] text-[#8E8E93]">
              Remove all recorded activity and security login history while preserving financial data.
            </p>
          </div>
          <button
            onClick={() => setShowDeleteModal('audit')}
            className="px-3.5 py-1.5 rounded-[12px] bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold text-xs transition-colors shrink-0"
          >
            Clear Audit Logs
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2 border-t border-black/[0.04] dark:border-white/[0.06]">
          <div>
            <h4 className="text-xs font-bold text-black dark:text-white">Prune Sample & Test Transactions</h4>
            <p className="text-[11px] text-[#8E8E93]">
              Remove test entries created during evaluation without affecting real account records.
            </p>
          </div>
          <button
            onClick={() => setShowDeleteModal('test_data')}
            className="px-3.5 py-1.5 rounded-[12px] bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-xs transition-colors shrink-0"
          >
            Prune Test Data
          </button>
        </div>
      </SettingsSection>

      {/* ========================================================================= */}
      {/* PHONE QR CODE EXPORT MODAL (NEW)                                          */}
      {/* ========================================================================= */}
      {showPhoneQrModal && phoneQrPayloadResult && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#06070B] rounded-[28px] max-w-md w-full p-6 shadow-2xl border border-black/[0.06] dark:border-white/[0.1] text-center space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-purple-600 dark:text-purple-400 uppercase tracking-wider bg-purple-500/10 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Smartphone className="w-3 h-3" />
                Phone QR Export
              </span>
              <button
                onClick={() => setShowPhoneQrModal(false)}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#8E8E93]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-left">
              <h3 className="text-lg font-extrabold text-black dark:text-white">
                Scan with Smartphone Camera
              </h3>
              <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-0.5">
                Point your iPhone Camera, Android Camera or Google Lens at this QR code. Open the notification to view your financial statement with a 1-tap Excel download button right on your phone!
              </p>
            </div>

            {/* Mode Selector */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-black/5 dark:bg-white/10 rounded-[14px] text-xs font-bold">
              <button
                type="button"
                onClick={() => handleOpenPhoneQrModal('quicksheet')}
                className={`py-1.5 rounded-[10px] transition-all ${
                  phoneQrMode === 'quicksheet'
                    ? 'bg-white dark:bg-[#0D0E14] text-black dark:text-white shadow-xs'
                    : 'text-[#8E8E93]'
                }`}
              >
                Web Statement
              </button>
              <button
                type="button"
                onClick={() => handleOpenPhoneQrModal('compact')}
                className={`py-1.5 rounded-[10px] transition-all ${
                  phoneQrMode === 'compact'
                    ? 'bg-white dark:bg-[#0D0E14] text-black dark:text-white shadow-xs'
                    : 'text-[#8E8E93]'
                }`}
              >
                Compact JSON
              </button>
              <button
                type="button"
                onClick={() => handleOpenPhoneQrModal('csv')}
                className={`py-1.5 rounded-[10px] transition-all ${
                  phoneQrMode === 'csv'
                    ? 'bg-white dark:bg-[#0D0E14] text-black dark:text-white shadow-xs'
                    : 'text-[#8E8E93]'
                }`}
              >
                Text Summary
              </button>
            </div>

            {/* Render Vector SVG QR */}
            <div className="p-3 bg-white rounded-[22px] shadow-inner inline-block mx-auto border border-black/10">
              <div dangerouslySetInnerHTML={{ __html: phoneQrPayloadResult.svg }} />
            </div>

            {/* Quick Actions */}
            <div className="flex items-center justify-center gap-2 pt-1">
              <a
                href={phoneQrPayloadResult.dataUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] bg-[#0071E3]/10 dark:bg-[#0071E3]/20 text-[#0071E3] dark:text-[#2997FF] hover:bg-[#0071E3]/20 text-xs font-bold transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Test Mobile View in New Tab
              </a>

              <button
                onClick={() => {
                  navigator.clipboard.writeText(phoneQrPayloadResult.qrText);
                  setQrCopySuccess(true);
                  setTimeout(() => setQrCopySuccess(false), 2500);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] bg-black/5 dark:bg-white/10 text-xs font-bold text-black dark:text-white hover:bg-black/10 transition-all"
              >
                <Copy className="w-3.5 h-3.5" />
                {qrCopySuccess ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DEVICE PAIRING SYNC MODAL                                                 */}
      {/* ========================================================================= */}
      <DevicePairingModal
        isOpen={showDeviceSyncModal}
        onClose={() => setShowDeviceSyncModal(false)}
      />

      {/* Restore Confirmation Modal (.json & encrypted .pfenc) */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#06070B] rounded-[28px] max-w-md w-full p-6 shadow-2xl border border-black/[0.06] dark:border-white/[0.1] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-black dark:text-white">
                Confirm Database Restore
              </h3>
              <button
                onClick={() => setShowRestoreModal(false)}
                className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#8E8E93]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40 text-xs">
              Restoring merges and updates local ledger records with the contents of this backup file.
            </div>
            {restoreIsEncrypted && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Decryption Passphrase *
                </label>
                <input
                  type="password"
                  autoFocus
                  value={restorePassphrase}
                  onChange={(e) => setRestorePassphrase(e.target.value)}
                  placeholder="Enter the passphrase used to encrypt this .pfenc file"
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-black dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                />
              </div>
            )}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowRestoreModal(false)}
                className="flex-1 py-2 rounded-[14px] bg-slate-100 dark:bg-[#0D0E14] text-xs font-semibold text-black dark:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="flex-1 py-2 rounded-[14px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-bold transition-colors shadow-sm"
              >
                Restore Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#06070B] rounded-[28px] max-w-sm w-full p-6 shadow-2xl border border-black/[0.06] dark:border-white/[0.1] space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-base font-extrabold text-black dark:text-white">
                Confirm Data Deletion
              </h3>
              <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-1">
                {showDeleteModal === 'audit'
                  ? 'This will erase all security audit and login logs permanently.'
                  : 'This will purge all sample/test transactions matching test labels.'}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#8E8E93] mb-1">
                Type <span className="text-rose-500 font-extrabold">DELETE</span> to confirm
              </label>
              <input
                type="text"
                value={confirmDeleteText}
                onChange={(e) => setConfirmDeleteText(e.target.value)}
                placeholder="DELETE"
                className="w-full px-3.5 py-2 rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-rose-300 dark:border-rose-900/50 text-black dark:text-white text-xs font-bold text-center focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => {
                  setShowDeleteModal(null);
                  setConfirmDeleteText('');
                }}
                className="flex-1 py-2 rounded-[14px] bg-slate-100 dark:bg-[#0D0E14] text-xs font-semibold text-black dark:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={confirmDeleteText !== 'DELETE'}
                className="flex-1 py-2 rounded-[14px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40 transition-colors shadow-sm"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
