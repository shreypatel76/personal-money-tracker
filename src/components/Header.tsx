import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PrivacyToggle, IsoIcon, OfflineIndicator, type IsoTheme } from '../ui';
import type { NavigationTab } from './Sidebar';
import {
  Menu,
  Lock,
  Sun,
  Moon,
  Laptop,
  User,
  LogOut,
  ChevronDown,
  ShieldAlert,
  Search,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  TrendingUp,
  Zap,
  Waves,
  LayoutDashboard,
  Calendar,
  Wallet as WalletIcon,
  Target,
  Repeat,
  PieChart,
  Smartphone,
  Mail,
  Car,
  History,
  Trash2,
  Database,
  Settings,
  type LucideIcon,
} from 'lucide-react';

interface HeaderProps {
  currentTab?: NavigationTab;
  onOpenMobileMenu: () => void;
  onNavigateSettings?: () => void;
  onOpenLanding?: () => void;
  onOpenPalette?: () => void;
  onOpenQuickAdd?: () => void;
  onOpenAddIncome?: () => void;
  onOpenAddExpense?: () => void;
  onOpenTransfer?: () => void;
  onOpenAddInvestment?: () => void;
  onOpenAuthModal?: (mode: 'signup' | 'login') => void;
  onOpenLinkGmail?: () => void;
}

const tabTitles: Record<NavigationTab, { title: string; subtitle: string }> = {
  dashboard: { title: 'Wealth Overview', subtitle: 'Private wealth, clearer decisions' },
  reports: { title: 'Analytics & Reports', subtitle: 'Cash flow, trends & category breakdown' },
  search: { title: 'Global Search', subtitle: 'Find transactions, wallets & bills' },
  calendar: { title: 'Financial Calendar', subtitle: 'Daily activity & upcoming due dates' },
  income: { title: 'Income Streams', subtitle: 'Track salary, freelance & returns' },
  expense: { title: 'Expenses', subtitle: 'Monitor spending across categories' },
  wallets: { title: 'Wallets & Accounts', subtitle: 'Bank, UPI, cash & transfers' },
  investments: { title: 'Investment Portfolio', subtitle: 'Holdings, valuations & returns' },
  savings_goals: { title: 'Savings Goals', subtitle: 'Track milestones & allocations' },
  recharge: { title: 'Bills & Recharge', subtitle: 'Mobile, fiber, electricity & utilities' },
  vehicles: { title: 'Vehicles & Fuel', subtitle: 'Mileage, fuel logs & ownership cost' },
  recurring: { title: 'Recurring Payments', subtitle: 'Subscriptions, EMIs & schedules' },
  audit: { title: 'Audit History', subtitle: 'Tamper-evident local activity log' },
  recycle_bin: { title: 'Recycle Bin', subtitle: 'Recoverable deleted records' },
  backup: { title: 'Backup & Export', subtitle: 'Encrypted JSON, CSV & restore' },
  settings: { title: 'Settings & Security', subtitle: 'Preferences, currency & encryption' },
};

const tabVisuals: Record<NavigationTab, { icon: LucideIcon; theme: IsoTheme }> = {
  dashboard: { icon: LayoutDashboard, theme: 'iso-blue' },
  reports: { icon: PieChart, theme: 'iso-cyan' },
  search: { icon: Search, theme: 'iso-purple' },
  calendar: { icon: Calendar, theme: 'iso-coral' },
  income: { icon: ArrowDownLeft, theme: 'iso-green' },
  expense: { icon: ArrowUpRight, theme: 'iso-red' },
  wallets: { icon: WalletIcon, theme: 'iso-indigo' },
  investments: { icon: TrendingUp, theme: 'iso-amber' },
  savings_goals: { icon: Target, theme: 'iso-pink' },
  recharge: { icon: Smartphone, theme: 'iso-teal' },
  vehicles: { icon: Car, theme: 'iso-orange' },
  recurring: { icon: Repeat, theme: 'iso-teal' },
  audit: { icon: History, theme: 'iso-amber' },
  recycle_bin: { icon: Trash2, theme: 'iso-red' },
  backup: { icon: Database, theme: 'iso-cyan' },
  settings: { icon: Settings, theme: 'iso-slate' },
};

export const Header: React.FC<HeaderProps> = ({
  currentTab = 'dashboard',
  onOpenMobileMenu,
  onNavigateSettings,
  onOpenLanding,
  onOpenPalette,
  onOpenQuickAdd,
  onOpenAddIncome,
  onOpenAddExpense,
  onOpenTransfer,
  onOpenAddInvestment,
  onOpenAuthModal,
  onOpenLinkGmail,
}) => {
  const { currentUser, lockApp, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleTheme = () => {
    if (theme === 'light') setTheme('dark');
    else if (theme === 'dark') setTheme('system');
    else setTheme('light');
  };

  const pageMeta = tabTitles[currentTab] || tabTitles.dashboard;
  const pageVisual = tabVisuals[currentTab] || tabVisuals.dashboard;
  const PageIcon = pageVisual.icon;

  return (
    <header className="sticky top-0 z-20 -mx-3.5 sm:-mx-6 lg:-mx-7 px-3.5 sm:px-6 lg:px-7 py-2.5 sm:py-3 mb-4 bg-[#F4F6FA]/90 dark:bg-[#000000]/90 backdrop-blur-2xl border-b border-black/[0.07] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2 transition-colors duration-200">
      {/* Left: Mobile Menu + Contextual Page Title */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="md:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text)] active:scale-90 transition-transform shadow-xs shrink-0"
        >
          <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <IsoIcon
            key={currentTab}
            icon={PageIcon}
            theme={pageVisual.theme}
            size="sm"
            variant="filled"
            className="animate-pop shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-[17px] sm:text-[21px] font-extrabold tracking-tight text-[var(--text)] leading-tight truncate">
              {pageMeta.title}
            </h1>
            <p className="text-[11px] sm:text-[12px] text-[var(--text-secondary)] font-medium truncate">
              {pageMeta.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {currentUser && !currentUser.isGuest && !currentUser.serverUserId && onOpenLinkGmail && (
          <button
            type="button"
            onClick={onOpenLinkGmail}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-600 dark:text-sky-300 hover:bg-sky-500/25 text-xs font-bold transition-all"
            title="Link your Gmail ID to access your account from any device at any time"
          >
            <Mail className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Link Gmail</span>
          </button>
        )}

        {currentUser?.isGuest && onOpenAuthModal && (
          <button
            type="button"
            onClick={() => onOpenAuthModal('signup')}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25 text-xs font-bold transition-all"
            title="Guest mode: Sign up or log in to save & sync across devices"
          >
            <span>Guest</span>
            <span className="hidden sm:inline">• Sign Up to Save</span>
          </button>
        )}

        {/* Global Search / Command Palette */}
        {onOpenPalette && (
          <button
            onClick={onOpenPalette}
            title="Command Palette (Ctrl+K or /)"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-[var(--border)] hover:bg-[var(--elevated)] active:scale-95 text-[var(--text-secondary)] text-xs font-medium transition-all shadow-xs"
          >
            <Search className="w-3.5 h-3.5 text-primary-500" />
            <span className="hidden md:inline">Search...</span>
            <kbd className="hidden sm:inline text-[10px] bg-[var(--elevated)] px-1.5 py-0.5 rounded font-mono text-[var(--text-tertiary)] border border-[var(--border-subtle)]">
              ⌘K
            </kbd>
          </button>
        )}

        {/* Compact Add Action Menu */}
        <div className="relative" ref={addMenuRef}>
          <button
            onClick={() => {
              if (onOpenAddIncome || onOpenAddExpense || onOpenTransfer || onOpenAddInvestment) {
                setAddMenuOpen(!addMenuOpen);
              } else if (onOpenQuickAdd) {
                onOpenQuickAdd();
              }
            }}
            title="Add Transaction (N)"
            className="group relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#2997FF] to-[#0071E3] text-white text-xs font-semibold shadow-sm shadow-[#0071E3]/25 hover:shadow-md hover:shadow-[#0071E3]/35 hover:scale-[1.02] active:scale-95 transition-all duration-150 overflow-hidden"
          >
            <span className="pointer-events-none absolute -inset-full z-10 block -translate-x-full -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full" />
            <Plus className={`w-3.5 h-3.5 stroke-[2.5] relative z-20 transition-transform duration-200 ${addMenuOpen ? 'rotate-45' : 'group-hover:rotate-90'}`} />
            <span className="hidden sm:inline relative z-20">Add New</span>
          </button>

          {addMenuOpen && (
            <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-dialog py-1.5 z-50 animate-dialog-in">
              {onOpenAddIncome && (
                <button
                  onClick={() => {
                    setAddMenuOpen(false);
                    onOpenAddIncome();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--elevated)] flex items-center gap-2.5 transition-colors"
                >
                  <IsoIcon icon={ArrowDownLeft} theme="iso-green" size="xs" variant="filled" />
                  <span>Add Income</span>
                </button>
              )}
              {onOpenAddExpense && (
                <button
                  onClick={() => {
                    setAddMenuOpen(false);
                    onOpenAddExpense();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--elevated)] flex items-center gap-2.5 transition-colors"
                >
                  <IsoIcon icon={ArrowUpRight} theme="iso-red" size="xs" variant="filled" />
                  <span>Add Expense</span>
                </button>
              )}
              {onOpenAddInvestment && (
                <button
                  onClick={() => {
                    setAddMenuOpen(false);
                    onOpenAddInvestment();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--elevated)] flex items-center gap-2.5 transition-colors"
                >
                  <IsoIcon icon={TrendingUp} theme="iso-amber" size="xs" variant="filled" />
                  <span>Add Investment</span>
                </button>
              )}
              {onOpenTransfer && (
                <button
                  onClick={() => {
                    setAddMenuOpen(false);
                    onOpenTransfer();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--elevated)] flex items-center gap-2.5 transition-colors"
                >
                  <IsoIcon icon={ArrowLeftRight} theme="iso-indigo" size="xs" variant="filled" />
                  <span>Transfer Money</span>
                </button>
              )}
              {onOpenQuickAdd && (
                <>
                  <div className="h-[1px] bg-[var(--border-subtle)] my-1 mx-2" />
                  <button
                    onClick={() => {
                      setAddMenuOpen(false);
                      onOpenQuickAdd();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--text)] flex items-center justify-between transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Zap className="w-3.5 h-3.5 text-primary-500" />
                      Quick Sheet
                    </span>
                    <kbd className="text-[10px] bg-[var(--elevated)] px-1.5 py-0.5 rounded font-mono border border-[var(--border-subtle)]">
                      N
                    </kbd>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Overview / Landing Page Shortcut */}
        {onOpenLanding && (
          <button
            onClick={onOpenLanding}
            title="View Ocean Overview / Home"
            aria-label="Open landing overview"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:bg-[var(--elevated)] active:scale-95 text-[var(--text-secondary)] hover:text-primary text-xs font-semibold transition-all shadow-xs"
          >
            <Waves className="w-3.5 h-3.5 text-primary" />
            <span className="hidden xl:inline">Overview</span>
          </button>
        )}

        {/* Privacy Mode */}
        <PrivacyToggle />

        {/* Offline-first indicator */}
        <div className="hidden md:inline-flex">
          <OfflineIndicator />
        </div>

        {/* Theme Switcher with Sun/Moon morph transition */}
        <button
          onClick={toggleTheme}
          title={`Theme: ${theme}`}
          className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--elevated)] active:scale-90 transition-all shadow-xs overflow-hidden group"
        >
          <div className="transition-transform duration-300 ease-spring group-hover:rotate-45 motion-gpu">
            {theme === 'light' && <Sun className="w-4 h-4 text-amber-500 animate-scale-in" />}
            {theme === 'dark' && <Moon className="w-4 h-4 text-purple-400 animate-scale-in" />}
            {theme === 'system' && <Laptop className="w-4 h-4 text-slate-500 dark:text-slate-400 animate-scale-in" />}
          </div>
        </button>

        {/* Lock Screen */}
        <button
          onClick={lockApp}
          title="Lock Screen"
          className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-expense hover:border-expense/30 active:scale-90 transition-all shadow-xs"
        >
          <Lock className="w-4 h-4" />
        </button>

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:bg-[var(--elevated)] active:scale-95 transition-all shadow-xs"
          >
            <div
              className="w-7 h-7 bg-gradient-to-br from-[#2997FF] to-[#0071E3] text-white font-bold flex items-center justify-center text-xs shadow-sm"
              style={{ borderRadius: '26%' }}
            >
              {currentUser?.displayName?.[0]?.toUpperCase() || 'U'}
            </div>
            <span className="text-xs font-semibold text-[var(--text)] hidden sm:inline max-w-[100px] truncate">
              {currentUser?.displayName || 'User'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
          </button>

          {profileDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setProfileDropdownOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-dialog py-2 z-40 animate-dialog-in">
                <div className="px-4 py-2.5 border-b border-[var(--border-subtle)]">
                  <p className="text-xs font-bold text-[var(--text)] truncate">
                    {currentUser?.displayName}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    @{currentUser?.username}
                  </p>
                </div>

                <div className="py-1">
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      onNavigateSettings?.();
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--elevated)] flex items-center gap-2.5 transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-primary-500" />
                    Settings & Profile
                  </button>

                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      lockApp();
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--elevated)] flex items-center gap-2.5 transition-colors"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-warn" />
                    Lock Application
                  </button>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-1">
                  <button
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      logout();
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-expense hover:bg-expense/10 flex items-center gap-2.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};