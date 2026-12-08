import React from 'react';

export interface NavIconProps {
  className?: string;
}

/**
 * Custom two-tone SF-inspired geometric SVG icons for Sidebar, MobileTabBar,
 * and Landing navigation bar. Secondary layers use currentColor with subtle opacity
 * so they adapt seamlessly inside filled tiles, frosted tabs, and light/dark surfaces.
 */

export const NavDashboardIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="3" y="3" width="8.2" height="9.5" rx="2.4" fill="currentColor" />
    <rect x="12.8" y="3" width="8.2" height="6.2" rx="2.2" fill="currentColor" fillOpacity="0.4" />
    <rect x="3" y="14.2" width="8.2" height="6.8" rx="2.2" fill="currentColor" fillOpacity="0.4" />
    <rect x="12.8" y="11" width="8.2" height="10" rx="2.4" fill="currentColor" />
  </svg>
);

export const NavIncomeIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    {/* Collector tray + downward inflow vault */}
    <rect x="3.5" y="13.5" width="17" height="7" rx="2.5" fill="currentColor" fillOpacity="0.32" />
    <path
      d="M4.5 14.5v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.5"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path
      d="M12 3.5v10m0 0-3.6-3.6M12 13.5l3.6-3.6"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const NavExpenseIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    {/* Card / receipt body with outward spend arrow */}
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="currentColor" fillOpacity="0.3" />
    <path
      d="M8.5 15.5 15.5 8.5m0 0h-5.2m5.2 0v5.2"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x="6" y="15.5" width="4" height="1.6" rx="0.8" fill="currentColor" />
  </svg>
);

export const NavWalletIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    {/* Back stacked cards */}
    <rect x="4.5" y="4" width="15" height="6" rx="2.2" fill="currentColor" fillOpacity="0.35" />
    <rect x="3.5" y="6.8" width="17" height="6" rx="2.2" fill="currentColor" fillOpacity="0.58" />
    {/* Front wallet card */}
    <rect x="2.5" y="9.5" width="19" height="11" rx="2.8" fill="currentColor" />
    <circle cx="17" cy="15" r="1.6" fill="#FFFFFF" fillOpacity="0.85" />
  </svg>
);

export const NavInvestIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M4 17.5 9.2 12.2l3.8 3.1 6.5-7.3V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19v-1.5Z"
      fill="currentColor"
      fillOpacity="0.32"
    />
    <path
      d="M4 16.5 9.2 11.2l3.8 3.1 6.5-7.3"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15.8 7h3.7v3.7"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const NavGoalIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.24" />
    <circle cx="12" cy="12" r="5.5" stroke="currentColor" strokeWidth="1.9" />
    <circle cx="12" cy="12" r="2.4" fill="currentColor" />
  </svg>
);

export const NavAnalyticsIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="4" y="12.5" width="4" height="8" rx="1.5" fill="currentColor" fillOpacity="0.45" />
    <rect x="10" y="7.5" width="4" height="13" rx="1.5" fill="currentColor" fillOpacity="0.72" />
    <rect x="16" y="4" width="4" height="16.5" rx="1.5" fill="currentColor" />
  </svg>
);

export const NavCalendarIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="currentColor" fillOpacity="0.26" />
    <path d="M3.5 8a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v2.2h-17V8Z" fill="currentColor" />
    <rect x="7.2" y="13" width="3" height="3" rx="0.9" fill="currentColor" />
    <rect x="13.8" y="13" width="3" height="3" rx="0.9" fill="currentColor" fillOpacity="0.65" />
  </svg>
);

export const NavSearchIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="10.8" cy="10.8" r="6.8" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="2.1" />
    <path d="m16 16 4.2 4.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const NavBillsIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="6" y="2.8" width="12" height="18.4" rx="2.8" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12.7 7.5 9.5 12.2h2.8l-.8 4.3 3.3-4.7h-2.8l.7-4.3Z" fill="currentColor" />
  </svg>
);

export const NavVehicleIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="13" r="8" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.9" />
    <path d="M12 13 15.5 9.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="12" cy="13" r="1.7" fill="currentColor" />
  </svg>
);

export const NavRecurringIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M4.5 11.5A7.5 7.5 0 0 1 17 6l1.5 1.5M19.5 12.5A7.5 7.5 0 0 1 7 18l-1.5-1.5"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <path d="M15.2 7.5h3.5V4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="2.3" fill="currentColor" fillOpacity="0.55" />
  </svg>
);

export const NavAuditIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M12 3 4.8 6.2v5.6c0 4.6 3 8.3 7.2 9.4 4.2-1.1 7.2-4.8 7.2-9.4V6.2L12 3Z"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path d="m9 12.2 2.1 2.1 4-4.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const NavTrashIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M5.5 7.5h13l-1 11.8a2 2 0 0 1-2 1.8h-7a2 2 0 0 1-2-1.8l-1-11.8Z" fill="currentColor" fillOpacity="0.34" />
    <path d="M4 7.2h16M9.5 4.2h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const NavBackupIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M7.5 18.5h9.5a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7 9.8a4.2 4.2 0 0 0 .5 8.7Z"
      fill="currentColor"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path d="M12 10.5v5m0 0-2-2m2 2 2-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const NavSettingsIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="2" strokeDasharray="3.2 2.4" />
    <circle cx="12" cy="12" r="3.2" fill="currentColor" />
  </svg>
);

export const NavPairIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="1.7" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="1.7" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="1.7" />
    <rect x="14.5" y="14.5" width="5" height="5" rx="1.2" fill="currentColor" />
  </svg>
);

export const NavMoreGridIcon: React.FC<NavIconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="6.5" cy="12" r="2" fill="currentColor" fillOpacity="0.5" />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
    <circle cx="17.5" cy="12" r="2" fill="currentColor" fillOpacity="0.5" />
  </svg>
);
