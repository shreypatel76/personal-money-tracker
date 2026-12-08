import type { IsoTheme } from '../../ui';
import {
  User,
  Palette,
  Coins,
  LayoutDashboard,
  Receipt,
  Tag,
  Bell,
  ShieldCheck,
  WifiOff,
  HardDrive,
  Eye,
  Info,
} from 'lucide-react';

export type SettingsCategoryId =
  | 'profile'
  | 'appearance'
  | 'currency'
  | 'dashboard'
  | 'transactions'
  | 'categories'
  | 'notifications'
  | 'privacy'
  | 'offline'
  | 'backup'
  | 'accessibility'
  | 'about';

export interface SettingsCategoryMeta {
  id: SettingsCategoryId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  theme: IsoTheme;
  keywords: string;
}

export interface SettingsGroup {
  name: string;
  categories: SettingsCategoryMeta[];
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    name: 'GENERAL',
    categories: [
      {
        id: 'profile',
        title: 'Profile & Account',
        subtitle: 'Display name, avatar, email & credentials',
        icon: User,
        theme: 'iso-blue',
        keywords: 'profile user avatar photo display name email account password sign out',
      },
      {
        id: 'appearance',
        title: 'Appearance',
        subtitle: 'Theme, accent tint, density & font scaling',
        icon: Palette,
        theme: 'iso-purple',
        keywords: 'theme dark light system accent color density font size sidebar animations',
      },
      {
        id: 'currency',
        title: 'Currency & Regional',
        subtitle: 'Currency, numbering, date format & decimals',
        icon: Coins,
        theme: 'iso-amber',
        keywords: 'currency inr usd eur gbp placement number format date week decimals paise',
      },
      {
        id: 'dashboard',
        title: 'Dashboard',
        subtitle: 'Widgets, layout, periods & insights',
        icon: LayoutDashboard,
        theme: 'iso-cyan',
        keywords: 'dashboard layout widgets net worth periods insights cards visibility',
      },
    ],
  },
  {
    name: 'FINANCIAL',
    categories: [
      {
        id: 'transactions',
        title: 'Transactions',
        subtitle: 'Default wallet, category, payment method & alerts',
        icon: Receipt,
        theme: 'iso-red',
        keywords: 'transaction default wallet payment method confirmation duplicate warning',
      },
      {
        id: 'categories',
        title: 'Categories & Budgets',
        subtitle: 'Custom categories, budget limits & warnings',
        icon: Tag,
        theme: 'iso-green',
        keywords: 'categories budgets income expense subcategories threshold limit',
      },
    ],
  },
  {
    name: 'ALERTS',
    categories: [
      {
        id: 'notifications',
        title: 'Notifications',
        subtitle: 'Bill reminders, goal milestones & security alerts',
        icon: Bell,
        theme: 'iso-coral',
        keywords: 'notifications reminders bills recurring goals budget alerts',
      },
    ],
  },
  {
    name: 'SECURITY',
    categories: [
      {
        id: 'privacy',
        title: 'Privacy & Security',
        subtitle: 'Passphrase, Quick PIN, auto-lock & blur',
        icon: ShieldCheck,
        theme: 'iso-security',
        keywords: 'privacy security pin auto-lock password blur amounts history',
      },
      {
        id: 'offline',
        title: 'Offline & Synchronization',
        subtitle: 'Local-first status, conflict policy & sync queue',
        icon: WifiOff,
        theme: 'iso-teal',
        keywords: 'offline sync status queue conflict local database network',
      },
      {
        id: 'backup',
        title: 'Backup & Data Management',
        subtitle: 'Data Center, Excel, JSON, QR transfer & history',
        icon: HardDrive,
        theme: 'iso-indigo',
        keywords: 'backup data center excel export csv json qr transfer restore history delete',
      },
    ],
  },
  {
    name: 'SYSTEM',
    categories: [
      {
        id: 'accessibility',
        title: 'Accessibility',
        subtitle: 'Reduced motion, high contrast & touch targets',
        icon: Eye,
        theme: 'iso-pink',
        keywords: 'accessibility motion contrast screen reader touch targets labels',
      },
      {
        id: 'about',
        title: 'About & Support',
        subtitle: 'Version metadata, docs & privacy terms',
        icon: Info,
        theme: 'iso-slate',
        keywords: 'about version build documentation feedback privacy policy support',
      },
    ],
  },
];
