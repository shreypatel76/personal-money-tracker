import React, { useState } from 'react';
import { X, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import {
  IsoIcon,
  IsoAppLogo,
  IsoSecurityBadge,
  NavDashboardIcon,
  NavAnalyticsIcon,
  NavSearchIcon,
  NavCalendarIcon,
  NavIncomeIcon,
  NavExpenseIcon,
  NavWalletIcon,
  NavInvestIcon,
  NavGoalIcon,
  NavBillsIcon,
  NavVehicleIcon,
  NavRecurringIcon,
  NavAuditIcon,
  NavTrashIcon,
  NavBackupIcon,
  NavSettingsIcon,
  type IsoTheme,
} from '../ui';

export type NavigationTab =
  | 'dashboard'
  | 'income'
  | 'expense'
  | 'wallets'
  | 'investments'
  | 'savings_goals'
  | 'reports'
  | 'search'
  | 'calendar'
  | 'recharge'
  | 'vehicles'
  | 'recurring'
  | 'audit'
  | 'recycle_bin'
  | 'backup'
  | 'settings';

interface SidebarProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  onOpenLanding?: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: NavigationTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  theme: IsoTheme;
}

const navSections: { label: string; items: NavItem[] }[] = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: NavDashboardIcon, theme: 'iso-blue' },
      { id: 'reports', label: 'Analytics', icon: NavAnalyticsIcon, theme: 'iso-cyan' },
      { id: 'search', label: 'Global Search', icon: NavSearchIcon, theme: 'iso-purple' },
      { id: 'calendar', label: 'Calendar', icon: NavCalendarIcon, theme: 'iso-coral' },
    ],
  },
  {
    label: 'MONEY',
    items: [
      { id: 'income', label: 'Income', icon: NavIncomeIcon, theme: 'iso-green' },
      { id: 'expense', label: 'Expenses', icon: NavExpenseIcon, theme: 'iso-red' },
      { id: 'wallets', label: 'Wallets', icon: NavWalletIcon, theme: 'iso-indigo' },
    ],
  },
  {
    label: 'WEALTH',
    items: [
      { id: 'investments', label: 'Investments', icon: NavInvestIcon, theme: 'iso-amber' },
      { id: 'savings_goals', label: 'Savings Goals', icon: NavGoalIcon, theme: 'iso-pink' },
    ],
  },
  {
    label: 'PAYMENTS',
    items: [
      { id: 'recharge', label: 'Bills & Recharge', icon: NavBillsIcon, theme: 'iso-teal' },
      { id: 'vehicles', label: 'Vehicles & Fuel', icon: NavVehicleIcon, theme: 'iso-orange' },
      { id: 'recurring', label: 'Recurring', icon: NavRecurringIcon, theme: 'iso-blue' },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { id: 'audit', label: 'Audit History', icon: NavAuditIcon, theme: 'iso-amber' },
      { id: 'recycle_bin', label: 'Recycle Bin', icon: NavTrashIcon, theme: 'iso-red' },
      { id: 'backup', label: 'Backup & Export', icon: NavBackupIcon, theme: 'iso-cyan' },
      { id: 'settings', label: 'Settings', icon: NavSettingsIcon, theme: 'iso-slate' },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  onOpenLanding,
  isOpenMobile,
  onCloseMobile,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('sidebar_collapsed') === 'true';
  });

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('sidebar_collapsed', String(next));
      return next;
    });
  };

  const handleNavClick = (tabId: NavigationTab) => {
    onSelectTab(tabId);
    onCloseMobile();
  };

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => {
    const isRail = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full py-5 select-none">
        {/* Top Brand + Collapse Toggle */}
        <div
          className={`flex items-center mb-6 transition-all duration-300 ${
            isRail
              ? 'justify-center px-2'
              : isMobile
              ? 'justify-between px-4'
              : 'md:justify-center md:px-2 lg:justify-between lg:px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onOpenLanding?.();
              onCloseMobile();
            }}
            title="Open Ocean Landing Overview"
            className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity"
          >
            <IsoAppLogo size={38} className="flex-shrink-0" />
            {!isRail && (
              <div className={`min-w-0 animate-fade-in ${isMobile ? '' : 'md:hidden lg:block'}`}>
                <h2 className="text-[14px] font-extrabold tracking-tight text-[var(--text)] leading-tight truncate">
                  Personal Finance
                </h2>
                <p className="text-[10px] font-bold text-primary-600 dark:text-primary-400 tracking-wide truncate">
                  Private Wealth
                </p>
              </div>
            )}
          </button>

          {isMobile ? (
            <button
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="w-8 h-8 rounded-full bg-[var(--elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            !isRail && (
              <button
                onClick={toggleCollapse}
                title="Collapse sidebar"
                className="hidden lg:flex w-7 h-7 rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] items-center justify-center transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed */}
        {isRail && (
          <div className="flex justify-center mb-4">
            <button
              onClick={toggleCollapse}
              title="Expand sidebar"
              className="w-9 h-9 rounded-xl text-[var(--text-tertiary)] hover:text-[var(--text)] hover:bg-[var(--sidebar-hover)] flex items-center justify-center transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Nav Sections */}
        <div className="flex-1 overflow-y-auto space-y-4 sm:space-y-5 thin-scrollbar px-2 sm:px-2.5">
          {navSections.map((section) => (
            <div key={section.label} className="space-y-1">
              {!isRail ? (
                <h3
                  className={`px-2.5 text-[10px] font-bold uppercase tracking-widest text-[var(--text-tertiary)] mb-1.5 ${
                    isMobile ? '' : 'md:hidden lg:block'
                  }`}
                >
                  {section.label}
                </h3>
              ) : (
                <div className="h-[1px] bg-[var(--border-subtle)] mx-2 my-2" />
              )}

              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const isActive = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavClick(item.id)}
                      title={item.label}
                      className={`w-full group flex items-center rounded-xl transition-all duration-150 active:scale-[0.97] relative ${
                        isRail
                          ? 'justify-center p-2'
                          : isMobile
                          ? 'gap-3 px-2.5 py-2 text-left'
                          : 'md:justify-center md:p-2 lg:justify-start lg:gap-3 lg:px-2.5 lg:py-2 lg:text-left'
                      } ${
                        isActive
                          ? 'bg-[var(--sidebar-active)] text-[var(--sidebar-active-text)] font-semibold shadow-xs'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text)] font-medium'
                      }`}
                    >
                      {/* Active Vertical Pill Indicator */}
                      {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-primary-600 dark:bg-primary-400 animate-scale-in" />
                      )}

                      <IsoIcon
                        icon={item.icon}
                        theme={item.theme}
                        size="xs"
                        variant={isActive ? 'filled' : 'subtle'}
                        glow={isActive}
                        interactive={true}
                      />

                      {!isRail && (
                        <span
                          className={`text-[13px] truncate transition-transform duration-150 group-hover:translate-x-0.5 ${
                            isMobile ? '' : 'md:hidden lg:inline'
                          }`}
                        >
                          {item.label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Status Badge */}
        {!isRail && (
          <div className={`mt-4 pt-3 border-t border-[var(--sidebar-border)] px-3 ${isMobile ? '' : 'md:hidden lg:block'}`}>
            <IsoSecurityBadge />
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Tablet Icon Rail (md) + Laptop Collapsible Sidebar (lg+) */}
      <aside
        className={`hidden md:block flex-shrink-0 border-r border-[var(--sidebar-border)] bg-[#FAFBFD]/95 dark:bg-[#020305]/95 backdrop-blur-xl sticky top-0 h-[100dvh] transition-all duration-300 ease-smooth z-30 ${
          collapsed ? 'w-[72px]' : 'md:w-[72px] lg:w-[224px]'
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/50 backdrop-blur-sm animate-fade-in"
          onClick={onCloseMobile}
        >
          <aside
            className="w-[270px] h-full bg-[var(--surface)] border-r border-[var(--border)] shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <SidebarContent isMobile={true} />
          </aside>
        </div>
      )}
    </>
  );
};