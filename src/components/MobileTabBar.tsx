import React from 'react';
import {
  NavDashboardIcon,
  NavIncomeIcon,
  NavExpenseIcon,
  NavWalletIcon,
  NavMoreGridIcon,
} from '../ui';
import type { NavigationTab } from './Sidebar';

interface MobileTabBarProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  onOpenMore: () => void;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({
  currentTab,
  onSelectTab,
  onOpenMore,
}) => {
  const tabs: {
    id: NavigationTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    activeTint: string;
    pillBg: string;
  }[] = [
    {
      id: 'dashboard',
      label: 'Home',
      icon: NavDashboardIcon,
      activeTint: 'text-primary-600 dark:text-primary-400',
      pillBg: 'bg-primary-500/15 dark:bg-primary-400/20',
    },
    {
      id: 'income',
      label: 'Income',
      icon: NavIncomeIcon,
      activeTint: 'text-emerald-600 dark:text-emerald-400',
      pillBg: 'bg-emerald-500/15 dark:bg-emerald-400/20',
    },
    {
      id: 'expense',
      label: 'Expenses',
      icon: NavExpenseIcon,
      activeTint: 'text-rose-600 dark:text-rose-400',
      pillBg: 'bg-rose-500/15 dark:bg-rose-400/20',
    },
    {
      id: 'wallets',
      label: 'Wallets',
      icon: NavWalletIcon,
      activeTint: 'text-indigo-600 dark:text-indigo-400',
      pillBg: 'bg-indigo-500/15 dark:bg-indigo-400/20',
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 min-h-[64px] h-[calc(64px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] px-1.5 bg-white/90 dark:bg-[#050609]/95 backdrop-blur-2xl border-t border-[var(--border-subtle)] flex items-center justify-around shadow-[0_-4px_24px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.5)]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = currentTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectTab(tab.id)}
            className={`relative flex flex-col items-center justify-center w-16 h-12 rounded-2xl transition-all duration-200 active:scale-90 ${
              isActive
                ? tab.activeTint
                : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
          >
            {isActive && (
              <span className={`absolute inset-x-2 top-1 bottom-1 rounded-xl ${tab.pillBg} animate-scale-in pointer-events-none`} />
            )}
            <Icon className={`w-5 h-5 relative z-10 transition-transform duration-200 ${isActive ? 'scale-110' : ''}`} />
            <span className={`text-[10px] mt-0.5 relative z-10 ${isActive ? 'font-bold' : 'font-medium'}`}>
              {tab.label}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onOpenMore}
        className="flex flex-col items-center justify-center w-16 h-12 rounded-2xl text-[var(--text-secondary)] hover:text-[var(--text)] transition-all duration-200 active:scale-90"
      >
        <NavMoreGridIcon className="w-5 h-5" />
        <span className="text-[10px] mt-0.5 font-medium">More</span>
      </button>
    </nav>
  );
};