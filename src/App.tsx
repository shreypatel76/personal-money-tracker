import React, { Suspense, lazy, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import { useFinance } from './context/FinanceContext';
import { Sidebar, type NavigationTab } from './components/Sidebar';
import { Header } from './components/Header';
import { MobileTabBar } from './components/MobileTabBar';
import { AddIncomeModal } from './components/modals/AddIncomeModal';
import {
  playExpenseAddedSound,
  playIncomeAddedSound,
  playNavigationSound,
} from './utils/soundEffects';
import { AddExpenseModal } from './components/modals/AddExpenseModal';
import { TransferModal } from './components/modals/TransferModal';
import { InvestmentModal } from './components/modals/InvestmentModal';
import { IncomingPairModal } from './components/modals/IncomingPairModal';
import { AuthModalDrawer } from './components/modals/AuthModalDrawer';
import { GuestMigrationModal } from './components/modals/GuestMigrationModal';
import type { GuestMigrationSummary } from './services/guestMigration';
import {
  parsePairingFragment,
  resolveEffectiveRelayUrl,
  getSessionVaultSecret,
  PLACEHOLDER_CLOUD_RELAY,
  type ParsedPairingPayload,
} from './services/vaultManager';
import {
  countPendingLocalChanges,
  executeSync,
  subscribeSameOriginSync,
} from './services/syncEngine';
import { db } from './db';
import type { SettingsCategoryId } from './components/settings/settingsConfig';
import { AuthScreen } from './pages/AuthScreen';
import { LandingPage } from './pages/LandingPage';
import { LockScreen } from './pages/LockScreen';
import {
  CommandPalette,
  QuickAddSheet,
  IsoIcon,
  useHotkeys,
  useToast,
  Splash,
  PageTransition,
  InstallPrompt,
  type Command,
  type QuickAddDraft,
  type QuickAddFromText,
} from './ui';
import {
  LayoutDashboard,
  Wallet as WalletIcon,
  ArrowDownLeft,
  ArrowUpRight,
  TrendingUp,
  Target,
  Smartphone,
  Car,
  Repeat,
  PieChart,
  Search,
  Calendar,
  History,
  Trash2,
  Database,
  Settings,
  Plus,
} from 'lucide-react';

// Code-split authenticated route views so unauthenticated visitors & mobile users stay ultra-lightweight
const DashboardView = lazy(() => import('./pages/DashboardView').then((m) => ({ default: m.DashboardView })));
const WalletsView = lazy(() => import('./pages/WalletsView').then((m) => ({ default: m.WalletsView })));
const IncomeView = lazy(() => import('./pages/IncomeView').then((m) => ({ default: m.IncomeView })));
const ExpenseView = lazy(() => import('./pages/ExpenseView').then((m) => ({ default: m.ExpenseView })));
const InvestmentsView = lazy(() => import('./pages/InvestmentsView').then((m) => ({ default: m.InvestmentsView })));
const SavingsGoalsView = lazy(() => import('./pages/SavingsGoalsView').then((m) => ({ default: m.SavingsGoalsView })));
const RechargeView = lazy(() => import('./pages/RechargeView').then((m) => ({ default: m.RechargeView })));
const VehiclesView = lazy(() => import('./pages/VehiclesView').then((m) => ({ default: m.VehiclesView })));
const RecurringView = lazy(() => import('./pages/RecurringView').then((m) => ({ default: m.RecurringView })));
const AnalyticsView = lazy(() => import('./pages/AnalyticsView').then((m) => ({ default: m.AnalyticsView })));
const SearchView = lazy(() => import('./pages/SearchView').then((m) => ({ default: m.SearchView })));
const CalendarView = lazy(() => import('./pages/CalendarView').then((m) => ({ default: m.CalendarView })));
const AuditView = lazy(() => import('./pages/AuditView').then((m) => ({ default: m.AuditView })));
const RecycleBinView = lazy(() => import('./pages/RecycleBinView').then((m) => ({ default: m.RecycleBinView })));
const SettingsView = lazy(() => import('./pages/SettingsView').then((m) => ({ default: m.SettingsView })));

const ViewLoadingFallback = () => (
  <div className="space-y-4 py-4 animate-pulse">
    <div className="h-28 rounded-[24px] bg-[var(--surface)] border border-[var(--border-subtle)]" />
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="h-24 rounded-[20px] bg-[var(--surface)] border border-[var(--border-subtle)]" />
      <div className="h-24 rounded-[20px] bg-[var(--surface)] border border-[var(--border-subtle)]" />
      <div className="h-24 rounded-[20px] bg-[var(--surface)] border border-[var(--border-subtle)]" />
    </div>
  </div>
);

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error) {
    console.error('[Personal Finance ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-slate-50 dark:bg-[#000000] text-slate-900 dark:text-white">
          <div className="max-w-md w-full rounded-[24px] p-6 bg-white dark:bg-[#07080D] border border-black/[0.08] dark:border-white/[0.12] shadow-2xl space-y-4 text-center">
            <h2 className="text-lg font-extrabold tracking-tight">Something went wrong</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your local IndexedDB ledger is safe. Reload to restore the view.
            </p>
            {this.state.message && (
              <pre className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#0D0E14] text-[11px] font-mono text-rose-500 dark:text-rose-300 overflow-x-auto text-left">
                {this.state.message}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const TAB_ORDER: NavigationTab[] = [
  'dashboard',
  'reports',
  'search',
  'calendar',
  'income',
  'expense',
  'wallets',
  'investments',
  'savings_goals',
  'recharge',
  'vehicles',
  'recurring',
  'audit',
  'recycle_bin',
  'backup',
  'settings',
];

export const App: React.FC = () => {
  const {
    currentUser,
    userSettings,
    isLoading,
    isLocked,
    reloadUserSettings,
    enterGuestMode,
    checkGuestMigrationCandidate,
    migrateGuestToCurrentAccount,
    discardGuestProfile,
    pendingRecoveryInfo,
    dismissPendingRecoveryInfo,
  } = useAuth();
  const { wallets, transactions, expenseCategories, incomeCategories, addExpense, addIncome } = useFinance();
  const toast = useToast();
  const lastAutoSyncAtRef = useRef<number>(0);
  const lastRemotePullAtRef = useRef<number>(0);
  const mountedLocalWatchRef = useRef<boolean>(false);

  const [currentTab, setCurrentTab] = useState<NavigationTab>('dashboard');
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategoryId>('profile');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [incomingPairPayload, setIncomingPairPayload] = useState<ParsedPairingPayload | null>(null);
  const [authModalState, setAuthModalState] = useState<{ open: boolean; mode: 'signup' | 'login' }>({
    open: false,
    mode: 'signup',
  });
  const [guestMigration, setGuestMigration] = useState<GuestMigrationSummary | null>(null);
  const [recoveryCopied, setRecoveryCopied] = useState(false);
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const hasPairHash = Boolean(parsePairingFragment(window.location.hash));
    const hasActionParam = new URLSearchParams(window.location.search).has('action');
    if (hasPairHash || hasActionParam) return false;
    return window.sessionStorage.getItem('pf-entered-app') !== '1';
  });
  const [authStartWithPair, setAuthStartWithPair] = useState(false);

  // Return cleanly to combined Landing+Login page when user signs out
  const prevUserRef = React.useRef<string | null>(currentUser?.id ?? null);
  useEffect(() => {
    const prevId = prevUserRef.current;
    const nextId = currentUser?.id ?? null;
    if (prevId && !nextId) {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('pf-entered-app');
      }
      setShowLanding(true);
    }
    prevUserRef.current = nextId;
  }, [currentUser]);

  // Detect unsynced local Guest financial data after signing into / registering an account
  useEffect(() => {
    if (!currentUser || currentUser.isGuest || isLocked) {
      setGuestMigration(null);
      return;
    }
    let active = true;
    void checkGuestMigrationCandidate(currentUser.id).then((summary) => {
      if (active && summary) {
        setGuestMigration(summary);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser, isLocked, checkGuestMigrationCandidate]);

  useEffect(() => {
    const checkHash = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash;
      const parsed = parsePairingFragment(hash);
      if (parsed) {
        setIncomingPairPayload(parsed);
      }
    };

    const checkShortcutAction = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const action = params.get('action');
      if (action === 'pair') {
        setSettingsCategory('offline');
        setCurrentTab('settings');
      } else if (action === 'expense') {
        setPrefill({ type: 'expense' });
        setAddOpen(true);
      } else if (action === 'income') {
        setPrefill({ type: 'income' });
        setAddOpen(true);
      }
    };

    checkHash();
    checkShortcutAction();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Vercel Free-Tier Friendly Background Sync (event-driven push + 5m poll + 2m focus cooldown)
  const MIN_AUTO_SYNC_GAP_MS = 120_000;
  const BACKGROUND_POLL_INTERVAL_MS = 300_000;

  const runBackgroundSync = useCallback(
    async (opts?: { onlyIfPending?: boolean; forceCooldownBypass?: boolean }) => {
      if (!currentUser || isLocked || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      if (userSettings?.offlineSyncMode === 'manual') return;

      const now = Date.now();
      if (!opts?.forceCooldownBypass && now - lastAutoSyncAtRef.current < MIN_AUTO_SYNC_GAP_MS) {
        return;
      }

      try {
        const vault = await db.syncVaults.where('userId').equals(currentUser.id).first();
        const secret = getSessionVaultSecret(currentUser.id);
        if (!vault || !secret) return;

        const isPaired = Boolean(vault.lastSyncedAt || (vault.pairedDevices && vault.pairedDevices.length > 1));
        if (!isPaired) return;

        const effectiveRelay = resolveEffectiveRelayUrl(vault.remoteUrl);
        if (!effectiveRelay || effectiveRelay === PLACEHOLDER_CLOUD_RELAY) return;

        if (opts?.onlyIfPending) {
          const pending = await countPendingLocalChanges(vault);
          if (pending === 0) return;
        }

        lastAutoSyncAtRef.current = now;
        const res = await executeSync({ vault, secret, isBackground: true });
        if (res.success && (res.pulledCount > 0 || res.pushedCount > 0)) {
          if (res.pulledCount > 0) {
            lastRemotePullAtRef.current = Date.now();
          }
          window.dispatchEvent(new CustomEvent('pf-sync-completed', { detail: res }));
          if (res.pulledCount > 0) {
            await reloadUserSettings();
            toast({ message: `Synced ${res.pulledCount} update(s) from paired device` });
          }
        }
      } catch {
        // Best-effort background sync; manual Sync Now surfaces explicit errors
      }
    },
    [currentUser, isLocked, userSettings?.offlineSyncMode, reloadUserSettings, toast]
  );

  useEffect(() => {
    if (!currentUser || userSettings?.offlineSyncMode === 'manual') return;

    const initialTimer = setTimeout(() => {
      void runBackgroundSync({ forceCooldownBypass: true });
    }, 1500);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runBackgroundSync();
      }
    };
    const handleOnline = () => {
      void runBackgroundSync({ forceCooldownBypass: true });
    };
    const handleFocus = () => {
      void runBackgroundSync();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runBackgroundSync();
      }
    }, BACKGROUND_POLL_INTERVAL_MS);

    const unsubscribeTabs = subscribeSameOriginSync(() => {
      window.dispatchEvent(new CustomEvent('pf-sync-completed'));
      void reloadUserSettings();
    });

    return () => {
      clearTimeout(initialTimer);
      clearInterval(pollInterval);
      unsubscribeTabs();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [currentUser, userSettings?.offlineSyncMode, runBackgroundSync, reloadUserSettings]);

  // Debounced push when local financial data changes (0 polling overhead when idle)
  useEffect(() => {
    if (!currentUser || isLocked || userSettings?.offlineSyncMode === 'manual') return;
    if (!mountedLocalWatchRef.current) {
      mountedLocalWatchRef.current = true;
      return;
    }
    if (Date.now() - lastRemotePullAtRef.current < 4000) {
      return;
    }

    const pushTimer = setTimeout(() => {
      void runBackgroundSync({ onlyIfPending: true, forceCooldownBypass: true });
    }, 8000);

    return () => clearTimeout(pushTimer);
  }, [
    currentUser,
    isLocked,
    userSettings?.offlineSyncMode,
    wallets,
    transactions,
    runBackgroundSync,
  ]);

  // Command Palette & Quick Add Sheet states
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [investmentModalOpen, setInvestmentModalOpen] = useState(false);
  const [prefill, setPrefill] = useState<{ type?: 'expense' | 'income'; amountPaise?: number; note?: string }>();

  // Global Keyboard Shortcuts
  useHotkeys({
    'mod+k': (e) => {
      e.preventDefault();
      setPaletteOpen(true);
    },
    '/': (e) => {
      e.preventDefault();
      setPaletteOpen(true);
    },
    n: () => {
      setPrefill(undefined);
      setAddOpen(true);
    },
  });

  const activeWallets = useMemo(
    () => wallets.filter((w) => !w.isArchived && !w.isDeleted),
    [wallets]
  );

  // Build command palette navigation items
  const commands = useMemo<Command[]>(() => {
    return [
      // Quick Actions
      {
        id: 'new-expense',
        group: 'Actions',
        label: 'New Expense',
        hint: 'N',
        keywords: 'add spend cost buy bill pay',
        icon: <IsoIcon icon={Plus} theme="iso-red" size="xs" variant="filled" glow={true} />,
        run: () => {
          setPrefill({ type: 'expense' });
          setAddOpen(true);
        },
      },
      {
        id: 'new-income',
        group: 'Actions',
        label: 'New Income',
        keywords: 'add salary credit earn deposit',
        icon: <IsoIcon icon={Plus} theme="iso-green" size="xs" variant="filled" glow={true} />,
        run: () => {
          setPrefill({ type: 'income' });
          setAddOpen(true);
        },
      },
      // Navigation
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        label: 'Dashboard',
        keywords: 'home overview balance savings summary',
        icon: <IsoIcon icon={LayoutDashboard} theme="iso-blue" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('dashboard'),
      },
      {
        id: 'nav-wallets',
        group: 'Navigation',
        label: 'Wallets & Accounts',
        keywords: 'accounts cash bank fampay balance achieve',
        icon: <IsoIcon icon={WalletIcon} theme="iso-indigo" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('wallets'),
      },
      {
        id: 'nav-income',
        group: 'Navigation',
        label: 'Income Streams',
        keywords: 'salary credit freelancing earn revenue',
        icon: <IsoIcon icon={ArrowDownLeft} theme="iso-green" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('income'),
      },
      {
        id: 'nav-expense',
        group: 'Navigation',
        label: 'Expenses & Spending',
        keywords: 'spending debit costs food groceries shopping',
        icon: <IsoIcon icon={ArrowUpRight} theme="iso-red" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('expense'),
      },
      {
        id: 'nav-investments',
        group: 'Navigation',
        label: 'Investment Portfolio',
        keywords: 'stocks mutual funds gold crypto returns profit',
        icon: <IsoIcon icon={TrendingUp} theme="iso-amber" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('investments'),
      },
      {
        id: 'nav-goals',
        group: 'Navigation',
        label: 'Savings Goals',
        keywords: 'targets wishlist laptop emergency fund progress allocation',
        icon: <IsoIcon icon={Target} theme="iso-pink" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('savings_goals'),
      },
      {
        id: 'nav-recharge',
        group: 'Navigation',
        label: 'Recharge & Bills',
        keywords: 'mobile prepaid postpaid electricity wifi broadband utility',
        icon: <IsoIcon icon={Smartphone} theme="iso-teal" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('recharge'),
      },
      {
        id: 'nav-vehicles',
        group: 'Navigation',
        label: 'Vehicles & Fuel',
        keywords: 'car bike petrol diesel mileage odometer log',
        icon: <IsoIcon icon={Car} theme="iso-orange" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('vehicles'),
      },
      {
        id: 'nav-recurring',
        group: 'Navigation',
        label: 'Recurring Payments',
        keywords: 'subscriptions rent wifi emi auto pay recurring',
        icon: <IsoIcon icon={Repeat} theme="iso-blue" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('recurring'),
      },
      {
        id: 'nav-reports',
        group: 'Navigation',
        label: 'Analytics & Reports',
        keywords: 'charts stats analysis trends breakdown monthly yearly',
        icon: <IsoIcon icon={PieChart} theme="iso-cyan" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('reports'),
      },
      {
        id: 'nav-search',
        group: 'Navigation',
        label: 'Search Transactions',
        keywords: 'find filter query records history date amount',
        icon: <IsoIcon icon={Search} theme="iso-purple" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('search'),
      },
      {
        id: 'nav-calendar',
        group: 'Navigation',
        label: 'Financial Calendar',
        keywords: 'schedule dates upcoming due payments month calendar',
        icon: <IsoIcon icon={Calendar} theme="iso-coral" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('calendar'),
      },
      {
        id: 'nav-audit',
        group: 'Navigation',
        label: 'Audit History',
        keywords: 'tamper evidence compliance security logs timeline',
        icon: <IsoIcon icon={History} theme="iso-amber" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('audit'),
      },
      {
        id: 'nav-recycle-bin',
        group: 'Navigation',
        label: 'Recycle Bin',
        keywords: 'trash deleted restored permanent erase recovery',
        icon: <IsoIcon icon={Trash2} theme="iso-red" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('recycle_bin'),
      },
      {
        id: 'nav-backup',
        group: 'Navigation',
        label: 'Backup & Data Center',
        keywords: 'export import json pfenc csv excel download restore backup',
        icon: <IsoIcon icon={Database} theme="iso-cyan" size="xs" variant="filled" glow={true} />,
        run: () => {
          setSettingsCategory('backup');
          setCurrentTab('settings');
        },
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Settings & Security',
        keywords: 'pin password lock theme appearance auto-lock accent',
        icon: <IsoIcon icon={Settings} theme="iso-slate" size="xs" variant="filled" glow={true} />,
        run: () => setCurrentTab('settings'),
      },
    ];
  }, []);

  // Quick categories tagged by transaction type
  const quickCategories = useMemo(() => {
    return [
      ...expenseCategories.map((c) => ({ id: c.id, name: c.name, type: 'expense' as const })),
      ...incomeCategories.map((c) => ({ id: c.id, name: c.name, type: 'income' as const })),
    ];
  }, [expenseCategories, incomeCategories]);

  // Handle Quick Add Submit
  const handleQuickAddSubmit = async (draft: QuickAddDraft) => {
    const txDate = draft.date || new Date().toISOString().split('T')[0];
    const txPaymentMethod = draft.paymentMethod || 'POP UPI';
    try {
      if (draft.type === 'income') {
        const cat = incomeCategories.find((c) => c.id === draft.categoryId);
        await addIncome({
          amountPaise: draft.amountPaise,
          date: txDate,
          categoryId: draft.categoryId,
          categoryName: cat?.name || 'Income',
          walletId: draft.walletId,
          paymentMethod: txPaymentMethod,
          description: draft.note || 'Quick Income',
        });
        playIncomeAddedSound();
        toast({ message: `Income of ₹${(draft.amountPaise / 100).toFixed(2)} recorded` });
      } else {
        const cat = expenseCategories.find((c) => c.id === draft.categoryId);
        await addExpense({
          amountPaise: draft.amountPaise,
          date: txDate,
          categoryId: draft.categoryId,
          categoryName: cat?.name || 'Expense',
          subCategoryName: 'General',
          walletId: draft.walletId,
          paymentMethod: txPaymentMethod,
          description: draft.note || 'Quick Expense',
        });
        playExpenseAddedSound();
        toast({ message: `Expense of ₹${(draft.amountPaise / 100).toFixed(2)} recorded` });
      }
    } catch (err: unknown) {
      toast({ message: (err as Error).message || 'Failed to record transaction' });
    }
  };

  const handleQuickAddFromText = (draft: QuickAddFromText) => {
    setPrefill({
      type: draft.type,
      amountPaise: draft.amountPaise,
      note: draft.note,
    });
    setAddOpen(true);
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--bg)]">
        <Splash isReady={false} />
      </div>
    );
  }

  return (
    <AppErrorBoundary>
      <>
      {showLanding && !(currentUser && isLocked) ? (
        <React.Fragment key="landing-view">
          <Splash isReady={true} />
          <LandingPage
            onEnterApp={(targetTab, settingsSection) => {
              if (settingsSection) setSettingsCategory(settingsSection);
              if (targetTab) setCurrentTab(targetTab);
              if (typeof window !== 'undefined') {
                window.sessionStorage.setItem('pf-entered-app', '1');
              }
              setShowLanding(false);
            }}
            onEnterGuest={async (targetTab) => {
              const res = await enterGuestMode();
              if (!res.success) {
                toast({ message: res.error || 'Could not start guest session.' });
                return;
              }
              if (targetTab) setCurrentTab(targetTab);
              if (typeof window !== 'undefined') {
                window.sessionStorage.setItem('pf-entered-app', '1');
              }
              setShowLanding(false);
              toast({ message: 'Exploring in Guest Mode — sign up anytime to save & sync across devices.' });
            }}
            onOpenPairingPayload={(payload) => setIncomingPairPayload(payload)}
          />
        </React.Fragment>
      ) : !currentUser ? (
        <React.Fragment key="auth-view">
          <Splash isReady={true} />
          <div className="animate-fade-in">
            <AuthScreen
              initialShowPair={authStartWithPair}
              onBackToLanding={() => {
                setAuthStartWithPair(false);
                setShowLanding(true);
              }}
              onEnterGuest={async () => {
                const res = await enterGuestMode();
                if (res.success && typeof window !== 'undefined') {
                  window.sessionStorage.setItem('pf-entered-app', '1');
                  setShowLanding(false);
                }
              }}
              onOpenPairingPayload={(payload) => setIncomingPairPayload(payload)}
            />
          </div>
        </React.Fragment>
      ) : (
        <div
          key="main-view"
          className="min-h-[100dvh] flex bg-[var(--bg)] text-[var(--text)] font-sans selection:bg-primary-100 selection:text-primary-700"
        >
          {/* Brand Splash Exit Coordinator */}
          <Splash isReady={true} />

          {/* Inactivity lock screen overlay */}
          {isLocked && <LockScreen />}

          {/* Command Palette */}
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            commands={commands}
            onQuickAdd={handleQuickAddFromText}
          />

          {/* Quick Add Bottom Sheet / Card */}
          <QuickAddSheet
            open={addOpen}
            onClose={() => setAddOpen(false)}
            onSubmit={handleQuickAddSubmit}
            categories={quickCategories}
            wallets={activeWallets}
            initial={prefill}
            defaultWalletId={userSettings?.defaultWalletId || activeWallets[0]?.id}
            defaultPaymentMethod={userSettings?.quicksheetDefaultPaymentMethod || 'POP UPI'}
          />

          {/* Global Header Action Modals */}
          <AddIncomeModal isOpen={incomeModalOpen} onClose={() => setIncomeModalOpen(false)} />
          <AddExpenseModal isOpen={expenseModalOpen} onClose={() => setExpenseModalOpen(false)} />
          <TransferModal isOpen={transferModalOpen} onClose={() => setTransferModalOpen(false)} />
          <InvestmentModal isOpen={investmentModalOpen} onClose={() => setInvestmentModalOpen(false)} />

          {/* Desktop Persistent Collapsible Sidebar & Mobile Drawer */}
          <Sidebar
            currentTab={currentTab}
            onSelectTab={(tab) => {
              playNavigationSound();
              if (tab === 'backup') {
                setSettingsCategory('backup');
                setCurrentTab('settings');
                return;
              }
              setCurrentTab(tab);
            }}
            onOpenLanding={() => setShowLanding(true)}
            isOpenMobile={isMobileMenuOpen}
            onCloseMobile={() => setIsMobileMenuOpen(false)}
          />

          {/* Main Content Area */}
          <div className="flex-1 min-w-0 flex flex-col h-[100dvh] overflow-y-auto overflow-x-hidden px-3.5 sm:px-6 lg:px-7 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-6">
            <div className="w-full max-w-[1600px] mx-auto flex-1 flex flex-col">
              {currentTab === 'dashboard' && (
                <Header
                  currentTab={currentTab}
                  onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
                  onNavigateSettings={() => setCurrentTab('settings')}
                  onOpenLanding={() => setShowLanding(true)}
                  onOpenPalette={() => setPaletteOpen(true)}
                  onOpenQuickAdd={() => {
                    setPrefill(undefined);
                    setAddOpen(true);
                  }}
                  onOpenAddIncome={() => setIncomeModalOpen(true)}
                  onOpenAddExpense={() => setExpenseModalOpen(true)}
                  onOpenAddInvestment={() => setInvestmentModalOpen(true)}
                  onOpenTransfer={() => setTransferModalOpen(true)}
                  onOpenAuthModal={(mode) => setAuthModalState({ open: true, mode })}
                  onOpenLinkGmail={() => {
                    setSettingsCategory('profile');
                    setCurrentTab('settings');
                  }}
                />
              )}

              {currentUser.isGuest && (
                <div className="mb-3 mt-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-amber-700 dark:text-amber-300">
                      Guest Mode Active
                    </span>
                    <span className="text-[var(--text-secondary)] ml-1.5">
                      Sign up or log in to save &amp; sync your financial records across devices. Your guest entries stay safe.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setAuthModalState({ open: true, mode: 'signup' })}
                      className="px-3 py-1.5 min-h-[34px] rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white font-bold text-xs shadow-xs"
                    >
                      Sign Up
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthModalState({ open: true, mode: 'login' })}
                      className="px-3 py-1.5 min-h-[34px] rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] font-semibold text-xs hover:bg-[var(--elevated)]"
                    >
                      Log In
                    </button>
                  </div>
                </div>
              )}

              {pendingRecoveryInfo && (
                <div className="mb-3 mt-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      Save Your Account Recovery Key ({pendingRecoveryInfo.email})
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      Keep this code in a safe place so you can still unlock encrypted cloud data if you ever reset your password:
                    </p>
                    <code className="inline-block px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-mono font-bold text-[11px] text-[var(--text)] break-all select-all">
                      {pendingRecoveryInfo.recoveryCode}
                    </code>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(pendingRecoveryInfo.recoveryCode).catch(() => {});
                        setRecoveryCopied(true);
                        toast({ message: 'Recovery key copied to clipboard' });
                      }}
                      className="px-3 py-1.5 min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                    >
                      {recoveryCopied ? 'Copied' : 'Copy Key'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryCopied(false);
                        dismissPendingRecoveryInfo();
                      }}
                      className="px-3 py-1.5 min-h-[36px] rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] font-semibold"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              <main className={`flex-1 ${currentTab !== 'dashboard' ? 'pt-4 sm:pt-6' : ''}`}>
                <PageTransition currentKey={currentTab} tabOrder={TAB_ORDER}>
                  <Suspense fallback={<ViewLoadingFallback />}>
                    {currentTab === 'dashboard' && <DashboardView onNavigate={(tab) => setCurrentTab(tab)} />}
                    {currentTab === 'wallets' && <WalletsView />}
                    {currentTab === 'income' && <IncomeView />}
                    {currentTab === 'expense' && <ExpenseView />}
                    {currentTab === 'investments' && <InvestmentsView />}
                    {currentTab === 'savings_goals' && <SavingsGoalsView />}
                    {currentTab === 'recharge' && <RechargeView />}
                    {currentTab === 'vehicles' && <VehiclesView />}
                    {currentTab === 'recurring' && <RecurringView />}
                    {currentTab === 'reports' && <AnalyticsView />}
                    {currentTab === 'search' && <SearchView />}
                    {currentTab === 'calendar' && <CalendarView />}
                    {currentTab === 'audit' && <AuditView onNavigate={(tab) => setCurrentTab(tab)} />}
                    {currentTab === 'recycle_bin' && <RecycleBinView />}
                    {currentTab === 'settings' && <SettingsView initialCategory={settingsCategory} />}
                  </Suspense>
                </PageTransition>
              </main>
            </div>
          </div>

          {/* Mobile Bottom Navigation */}
          <MobileTabBar
            currentTab={currentTab}
            onSelectTab={(tab) => {
              if (tab !== currentTab) playNavigationSound();
              setCurrentTab(tab);
            }}
            onOpenMore={() => setIsMobileMenuOpen(true)}
          />

          {/* PWA Install Banner */}
          <InstallPrompt />

          <AuthModalDrawer
            isOpen={authModalState.open}
            initialMode={authModalState.mode}
            isGuestSession={Boolean(currentUser.isGuest)}
            onClose={() => setAuthModalState((prev) => ({ ...prev, open: false }))}
            onOpenPairingPayload={(payload) => setIncomingPairPayload(payload)}
          />

          <GuestMigrationModal
            summary={guestMigration}
            targetEmailOrName={currentUser.email || currentUser.displayName}
            onMigrate={async (guestId) => {
              const { migratedCount } = await migrateGuestToCurrentAccount(guestId);
              setGuestMigration(null);
              toast({
                message: `Safely merged ${migratedCount} guest record(s) into your account.`,
              });
            }}
            onSkipKeepSeparate={() => setGuestMigration(null)}
            onDiscardGuest={async (guestId) => {
              await discardGuestProfile(guestId);
              setGuestMigration(null);
              toast({ message: 'Removed temporary guest data.' });
            }}
          />
        </div>
      )}

      {/* Incoming Device Pairing Modal kept outside auth split so state survives onboarding */}
      {incomingPairPayload && (
        <IncomingPairModal
          key="incoming-pair-modal"
          payload={incomingPairPayload}
          onClose={() => setIncomingPairPayload(null)}
          onSuccess={() => {
            if (typeof window !== 'undefined') {
              window.sessionStorage.setItem('pf-entered-app', '1');
            }
            setShowLanding(false);
            setCurrentTab('dashboard');
            setIncomingPairPayload(null);
          }}
        />
      )}
      </>
    </AppErrorBoundary>
  );
};
