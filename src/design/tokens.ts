/**
 * Personal Finance — Design System Tokens
 * Centralized design language: colours, spacing, radii, shadows, motion.
 * Everything references these tokens — never hard-code raw values in components.
 */

// ─── Colour Palette ─────────────────────────────────────────────────────────

export const palette = {
  // Dark theme surfaces (OLED Night Black)
  dark: {
    bg:       '#000000',
    surface:  '#06070A',
    elevated: '#0E1016',
    card:     '#08090E',
    border:   'rgba(255, 255, 255, 0.13)',
    borderSubtle: 'rgba(255, 255, 255, 0.08)',
    text:     '#FFFFFF',
    textSecondary: '#A1A9B8',
    textTertiary:  '#6B7280',
  },
  // Light theme surfaces
  light: {
    bg:       '#F5F6F8',
    surface:  '#FFFFFF',
    elevated: '#EEF1F5',
    card:     '#FFFFFF',
    border:   '#DDE2E9',
    borderSubtle: '#E8ECF0',
    text:     '#0F172A',
    textSecondary: '#64748B',
    textTertiary:  '#94A3B8',
  },
  // Semantic — constant across themes
  income:     '#16A34A',
  incomeSoft: '#16A34A1A',  // 10% opacity
  expense:    '#DC2626',
  expenseSoft:'#DC26261A',
  primary:    '#3B82F6',
  primarySoft:'#3B82F61A',
  investment: '#8B5CF6',
  investmentSoft:'#8B5CF61A',
  warning:    '#F59E0B',
  warningSoft:'#F59E0B1A',
  info:       '#0EA5E9',
  infoSoft:   '#0EA5E91A',
} as const;

// ─── Spacing (8-point grid) ─────────────────────────────────────────────────

export const spacing = {
  px: '1px',
  0.5: '2px',
  1:   '4px',
  1.5: '6px',
  2:   '8px',
  2.5: '10px',
  3:   '12px',
  4:   '16px',
  5:   '20px',
  6:   '24px',
  7:   '28px',
  8:   '32px',
  10:  '40px',
  12:  '48px',
  16:  '64px',
  20:  '80px',
} as const;

// ─── Border Radius ──────────────────────────────────────────────────────────

export const radius = {
  sm:   '8px',
  md:   '12px',
  lg:   '16px',
  xl:   '20px',
  hero: '24px',
  full: '9999px',
} as const;

// ─── Shadows ────────────────────────────────────────────────────────────────

export const shadows = {
  xs:   '0 1px 2px rgba(0,0,0,0.05)',
  sm:   '0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)',
  md:   '0 4px 6px -1px rgba(0,0,0,0.08), 0 2px 4px -2px rgba(0,0,0,0.05)',
  lg:   '0 10px 15px -3px rgba(0,0,0,0.08), 0 4px 6px -4px rgba(0,0,0,0.04)',
  xl:   '0 20px 25px -5px rgba(0,0,0,0.08), 0 8px 10px -6px rgba(0,0,0,0.04)',
  card: '0 0 0 1px rgba(0,0,0,0.03), 0 1px 3px rgba(0,0,0,0.06)',
  cardHover: '0 0 0 1px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.1)',
  glow: (color: string, alpha = 0.25) => `0 0 20px ${color}${Math.round(alpha*255).toString(16).padStart(2,'0')}`,
} as const;

// ─── Typography Scale ───────────────────────────────────────────────────────

export const typography = {
  hero:    { size: '48px', lineHeight: '1.1', weight: '800', tracking: '-0.04em' },
  display: { size: '36px', lineHeight: '1.15', weight: '800', tracking: '-0.03em' },
  h1:      { size: '28px', lineHeight: '1.2', weight: '700', tracking: '-0.02em' },
  h2:      { size: '22px', lineHeight: '1.25', weight: '700', tracking: '-0.015em' },
  h3:      { size: '18px', lineHeight: '1.35', weight: '600', tracking: '-0.01em' },
  body:    { size: '14px', lineHeight: '1.5', weight: '400', tracking: '0' },
  bodySm:  { size: '13px', lineHeight: '1.5', weight: '400', tracking: '0' },
  label:   { size: '12px', lineHeight: '1.4', weight: '600', tracking: '0.02em' },
  caption: { size: '11px', lineHeight: '1.3', weight: '500', tracking: '0.03em' },
  mono:    { size: '13px', lineHeight: '1.4', weight: '500', tracking: '0', family: "'JetBrains Mono', ui-monospace, monospace" },
} as const;

// ─── Motion ─────────────────────────────────────────────────────────────────

export const motion = {
  // Durations
  instant:  '50ms',
  fast:     '100ms',
  normal:   '150ms',
  moderate: '200ms',
  slow:     '300ms',
  dialog:   '220ms',
  page:     '250ms',
  chart:    '400ms',

  // Easings
  ease:     'cubic-bezier(0.25, 0.1, 0.25, 1)',
  easeIn:   'cubic-bezier(0.42, 0, 1, 1)',
  easeOut:  'cubic-bezier(0, 0, 0.58, 1)',
  spring:   'cubic-bezier(0.34, 1.56, 0.64, 1)',
  bounce:   'cubic-bezier(0.22, 1.2, 0.36, 1)',
  smooth:   'cubic-bezier(0.16, 1, 0.3, 1)',
} as const;

// ─── Layout ─────────────────────────────────────────────────────────────────

export const layout = {
  sidebar: {
    expanded: 240,
    collapsed: 72,
  },
  header: {
    height: 64,
  },
  mobileNav: {
    height: 68,
  },
  content: {
    maxWidth: 1440,
    padding: 24,
    paddingMobile: 16,
  },
  breakpoints: {
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
  },
} as const;

// ─── Sidebar Navigation Structure ───────────────────────────────────────────

export type NavSection = {
  title: string;
  items: { id: string; label: string; icon: string; badge?: string }[];
};

export const navSections: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: 'LayoutDashboard' },
      { id: 'reports',   label: 'Analytics',  icon: 'PieChart' },
      { id: 'search',    label: 'Search',     icon: 'Search' },
      { id: 'calendar',  label: 'Calendar',   icon: 'Calendar' },
    ],
  },
  {
    title: 'Money',
    items: [
      { id: 'income',    label: 'Income',      icon: 'ArrowDownLeft' },
      { id: 'expense',   label: 'Expenses',    icon: 'ArrowUpRight' },
      { id: 'wallets',   label: 'Wallets',     icon: 'Wallet' },
    ],
  },
  {
    title: 'Wealth',
    items: [
      { id: 'investments',   label: 'Investments',   icon: 'TrendingUp' },
      { id: 'savings_goals', label: 'Savings Goals',  icon: 'Target' },
    ],
  },
  {
    title: 'Payments',
    items: [
      { id: 'recharge',  label: 'Bills & Recharge', icon: 'Smartphone' },
      { id: 'vehicles',  label: 'Vehicles & Fuel',  icon: 'Car' },
      { id: 'recurring', label: 'Recurring',        icon: 'Repeat' },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'audit',       label: 'Audit Log',       icon: 'History' },
      { id: 'recycle_bin',  label: 'Recycle Bin',      icon: 'Trash2' },
      { id: 'backup',      label: 'Backup & Export',  icon: 'HardDrive' },
      { id: 'settings',    label: 'Settings',         icon: 'Settings' },
    ],
  },
];