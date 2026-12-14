import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Pencil,
  Sparkles,
  Archive,
  ArrowUpRight,
  Layers,
  Volume2,
  VolumeX,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { formatCurrency } from '../services/currency';
import { useReducedMotion } from '../ui';
import {
  isSoundEnabled,
  playWalletSwipeSound,
  setSoundEnabled,
} from '../utils/soundEffects';
import type { Wallet } from '../types';

export interface WalletCardStackProps {
  wallets: Wallet[];
  selectedWalletId: string | null;
  onSelectWallet: (walletId: string | null) => void;
  variant?: 'full' | 'compact';
  onEditWallet?: (wallet: Wallet) => void;
  onInspectWallet?: (wallet: Wallet) => void;
  showSoundToggle?: boolean;
}

type BrandKey =
  | 'sbi'
  | 'hdfc'
  | 'icici'
  | 'axis'
  | 'kotak'
  | 'hsbc'
  | 'dbs'
  | 'citi'
  | 'amex'
  | 'phonepe'
  | 'gpay'
  | 'paytm'
  | 'fampay'
  | 'amazon'
  | 'pop'
  | 'apple'
  | 'cash'
  | 'bank'
  | 'wallet'
  | 'other';

interface BrandSkin {
  brandLabel: string;
  networkLabel: string;
  defaultHex: string;
  gradient: string;
  accentHex: string;
  isLight?: boolean;
  pattern: 'waves' | 'prism' | 'circuit' | 'flora' | 'rings' | 'none';
}

const BRAND_SKINS: Record<BrandKey, BrandSkin> = {
  sbi: {
    brandLabel: 'SBI YONO',
    networkLabel: 'RuPay',
    defaultHex: '#00539C',
    gradient: 'linear-gradient(135deg, #102A43 0%, #1C4E80 54%, #0B69C7 100%)',
    accentHex: '#38BDF8',
    pattern: 'waves',
  },
  hdfc: {
    brandLabel: 'HDFC',
    networkLabel: 'VISA',
    defaultHex: '#0F2557',
    gradient: 'linear-gradient(135deg, #0D1B3E 0%, #1A3673 56%, #2563EB 100%)',
    accentHex: '#E11D48',
    pattern: 'prism',
  },
  icici: {
    brandLabel: 'ICICI',
    networkLabel: 'VISA',
    defaultHex: '#B44214',
    gradient: 'linear-gradient(135deg, #43180B 0%, #8C3414 55%, #C2511B 100%)',
    accentHex: '#FBBF24',
    pattern: 'waves',
  },
  axis: {
    brandLabel: 'AXIS',
    networkLabel: 'VISA',
    defaultHex: '#86143A',
    gradient: 'linear-gradient(135deg, #3D0819 0%, #781739 55%, #A3224E 100%)',
    accentHex: '#FDA4AF',
    pattern: 'prism',
  },
  kotak: {
    brandLabel: 'KOTAK',
    networkLabel: 'RuPay',
    defaultHex: '#B91C1C',
    gradient: 'linear-gradient(135deg, #1C1926 0%, #7F1D1D 56%, #B91C1C 100%)',
    accentHex: '#F87171',
    pattern: 'rings',
  },
  hsbc: {
    brandLabel: 'HSBC',
    networkLabel: 'VISA',
    defaultHex: '#1F242D',
    gradient: 'linear-gradient(135deg, #15181E 0%, #262B35 58%, #1E222B 100%)',
    accentHex: '#EF4444',
    pattern: 'prism',
  },
  dbs: {
    brandLabel: 'DBS',
    networkLabel: 'VISA',
    defaultHex: '#B8A382',
    gradient: 'linear-gradient(135deg, #C7B393 0%, #DFCFAF 50%, #A58F6F 100%)',
    accentHex: '#44392B',
    isLight: true,
    pattern: 'flora',
  },
  citi: {
    brandLabel: 'citi',
    networkLabel: 'MASTERCARD',
    defaultHex: '#0369A1',
    gradient: 'linear-gradient(135deg, #062849 0%, #0C578A 55%, #0284C7 100%)',
    accentHex: '#38BDF8',
    pattern: 'rings',
  },
  amex: {
    brandLabel: 'AMEX',
    networkLabel: 'PLATINUM',
    defaultHex: '#94A3B8',
    gradient: 'linear-gradient(135deg, #A3B0C0 0%, #CFD8E3 52%, #8796A8 100%)',
    accentHex: '#1E293B',
    isLight: true,
    pattern: 'circuit',
  },
  phonepe: {
    brandLabel: 'PhonePe',
    networkLabel: 'UPI',
    defaultHex: '#5F259F',
    gradient: 'linear-gradient(135deg, #2D1154 0%, #52238E 56%, #6D28D9 100%)',
    accentHex: '#C084FC',
    pattern: 'rings',
  },
  gpay: {
    brandLabel: 'Google Pay',
    networkLabel: 'UPI',
    defaultHex: '#4285F4',
    gradient: 'linear-gradient(135deg, #171D2B 0%, #222C42 54%, #2563EB 100%)',
    accentHex: '#60A5FA',
    pattern: 'waves',
  },
  paytm: {
    brandLabel: 'Paytm',
    networkLabel: 'UPI',
    defaultHex: '#00BAF2',
    gradient: 'linear-gradient(135deg, #032B66 0%, #055E9E 52%, #0EA5E9 100%)',
    accentHex: '#7DD3FC',
    pattern: 'waves',
  },
  fampay: {
    brandLabel: 'FamPay',
    networkLabel: 'FamX',
    defaultHex: '#FFB800',
    gradient: 'linear-gradient(135deg, #141417 0%, #262218 62%, #47360B 100%)',
    accentHex: '#FBBF24',
    pattern: 'circuit',
  },
  amazon: {
    brandLabel: 'Amazon Pay',
    networkLabel: 'UPI',
    defaultHex: '#232F3E',
    gradient: 'linear-gradient(135deg, #161C24 0%, #253242 58%, #344459 100%)',
    accentHex: '#FF9900',
    pattern: 'waves',
  },
  pop: {
    brandLabel: 'POP UPI',
    networkLabel: 'UPI',
    defaultHex: '#BE185D',
    gradient: 'linear-gradient(135deg, #1C1921 0%, #441530 58%, #9D174D 100%)',
    accentHex: '#FB7185',
    pattern: 'rings',
  },
  apple: {
    brandLabel: 'Apple Card',
    networkLabel: 'PAY',
    defaultHex: '#E5E7EB',
    gradient: 'linear-gradient(135deg, #E2E5EC 0%, #F5F6F8 52%, #CED4DF 100%)',
    accentHex: '#0F172A',
    isLight: true,
    pattern: 'none',
  },
  cash: {
    brandLabel: 'CASH',
    networkLabel: 'INR',
    defaultHex: '#10B981',
    gradient: 'linear-gradient(135deg, #083D2F 0%, #0B6148 54%, #10956E 100%)',
    accentHex: '#6EE7B7',
    pattern: 'flora',
  },
  bank: {
    brandLabel: 'BANK',
    networkLabel: 'VISA',
    defaultHex: '#6366F1',
    gradient: 'linear-gradient(135deg, #1D2247 0%, #373A8C 55%, #4F46E5 100%)',
    accentHex: '#A5B4FC',
    pattern: 'prism',
  },
  wallet: {
    brandLabel: 'WALLET',
    networkLabel: 'UPI',
    defaultHex: '#06B6D4',
    gradient: 'linear-gradient(135deg, #144354 0%, #0E6982 55%, #0891B2 100%)',
    accentHex: '#67E8F9',
    pattern: 'waves',
  },
  other: {
    brandLabel: 'ACCOUNT',
    networkLabel: 'CARD',
    defaultHex: '#64748B',
    gradient: 'linear-gradient(135deg, #1E2430 0%, #333C4D 55%, #475569 100%)',
    accentHex: '#94A3B8',
    pattern: 'prism',
  },
};

function parseHex(hex?: string): [number, number, number] | null {
  if (!hex) return null;
  const clean = hex.trim().replace('#', '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function shadeRgb([r, g, b]: [number, number, number], delta: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (delta < 0) {
    const f = 1 + delta;
    return `rgb(${clamp(r * f)}, ${clamp(g * f)}, ${clamp(b * f)})`;
  }
  return `rgb(${clamp(r + (255 - r) * delta)}, ${clamp(g + (255 - g) * delta)}, ${clamp(b + (255 - b) * delta)})`;
}

function isLightRgb([r, g, b]: [number, number, number]): boolean {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 175;
}

function detectBrandKey(wallet: Wallet): BrandKey {
  const n = wallet.name.toLowerCase();
  if (n.includes('hsbc')) return 'hsbc';
  if (n.includes('hdfc')) return 'hdfc';
  if (n.includes('icici')) return 'icici';
  if (n.includes('axis')) return 'axis';
  if (n.includes('kotak')) return 'kotak';
  if (n.includes('dbs') || n.includes('posb')) return 'dbs';
  if (n.includes('citi')) return 'citi';
  if (n.includes('amex') || n.includes('american express')) return 'amex';
  if (n.includes('sbi') || n.includes('yono')) return 'sbi';
  if (n.includes('phonepe') || n.includes('phone pe')) return 'phonepe';
  if (n.includes('gpay') || n.includes('google pay')) return 'gpay';
  if (n.includes('paytm')) return 'paytm';
  if (n.includes('fam')) return 'fampay';
  if (n.includes('amazon')) return 'amazon';
  if (n.includes('pop')) return 'pop';
  if (n.includes('apple')) return 'apple';

  switch (wallet.type) {
    case 'sbiyono':
      return 'sbi';
    case 'phonepe':
      return 'phonepe';
    case 'gpay':
      return 'gpay';
    case 'paytm':
      return 'paytm';
    case 'fampay':
      return 'fampay';
    case 'cash':
      return 'cash';
    case 'wallet':
      return 'wallet';
    case 'bank':
      return 'bank';
    default:
      return 'other';
  }
}

function resolveCardDesign(wallet: Wallet): {
  brandKey: BrandKey;
  brandLabel: string;
  networkLabel: string;
  background: string;
  accentHex: string;
  isLight: boolean;
  pattern: BrandSkin['pattern'];
} {
  const brandKey = detectBrandKey(wallet);
  const skin = BRAND_SKINS[brandKey];

  const userHex = wallet.color?.trim().toLowerCase();
  const skinDefaultHex = skin.defaultHex.toLowerCase();
  const rgb = parseHex(wallet.color);

  const isCustomColor =
    !!rgb &&
    userHex !== skinDefaultHex &&
    (brandKey === 'bank' ||
      brandKey === 'wallet' ||
      brandKey === 'other' ||
      userHex !== '#6366f1');

  if (rgb && isCustomColor) {
    const light = isLightRgb(rgb);
    return {
      brandKey,
      brandLabel:
        brandKey === 'bank' || brandKey === 'wallet' || brandKey === 'other'
          ? wallet.type.toUpperCase()
          : skin.brandLabel,
      networkLabel: skin.networkLabel,
      background: `linear-gradient(135deg, ${shadeRgb(rgb, -0.42)} 0%, ${shadeRgb(rgb, -0.05)} 56%, ${shadeRgb(rgb, 0.16)} 100%)`,
      accentHex: light ? '#0F172A' : '#FFFFFF',
      isLight: light,
      pattern: skin.pattern,
    };
  }

  return {
    brandKey,
    brandLabel: skin.brandLabel,
    networkLabel: skin.networkLabel,
    background: skin.gradient,
    accentHex: skin.accentHex,
    isLight: !!skin.isLight,
    pattern: skin.pattern,
  };
}

function compactDigits(wallet: Wallet): string {
  if (wallet.accountNumberMask?.trim()) {
    const trimmed = wallet.accountNumberMask.trim();
    const last4 = trimmed.slice(-4);
    return trimmed.length > 6 ? `•••• ${last4}` : trimmed;
  }
  if (wallet.type === 'cash') return 'CASH VAULT';
  const digits = wallet.id.replace(/[^0-9]/g, '');
  return `•••• ${(digits + '4829').slice(0, 4)}`;
}

const CardTexture: React.FC<{ pattern: BrandSkin['pattern']; isLight: boolean }> = ({
  pattern,
  isLight,
}) => {
  const stroke = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.09)';
  const fill = isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.05)';

  if (pattern === 'none') return null;

  if (pattern === 'prism') {
    return (
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 400 220"
      >
        <polygon points="235,0 400,0 400,175 160,220" fill={fill} />
        <polygon points="300,0 400,55 400,220 225,220" fill={fill} />
        <line x1="160" y1="220" x2="400" y2="0" stroke={stroke} strokeWidth="1" />
      </svg>
    );
  }

  if (pattern === 'rings') {
    return (
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 400 220"
      >
        <circle cx="335" cy="135" r="130" fill="none" stroke={stroke} strokeWidth="22" />
        <circle cx="335" cy="135" r="80" fill="none" stroke={stroke} strokeWidth="14" />
      </svg>
    );
  }

  if (pattern === 'flora') {
    return (
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 400 220"
      >
        <path d="M0 165 Q95 120 195 160 T400 142" fill="none" stroke={stroke} strokeWidth="1.8" />
        <path d="M0 188 Q110 145 215 185 T400 172" fill="none" stroke={stroke} strokeWidth="1.4" />
        <circle cx="330" cy="64" r="48" fill={fill} />
      </svg>
    );
  }

  if (pattern === 'circuit') {
    return (
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 400 220"
      >
        <path
          d="M250 0 L250 65 L315 98 L400 98 M295 220 L295 148 L350 125"
          fill="none"
          stroke={stroke}
          strokeWidth="1.4"
        />
        <circle cx="315" cy="98" r="3.5" fill={stroke} />
        <circle cx="350" cy="125" r="3.5" fill={stroke} />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      preserveAspectRatio="none"
      viewBox="0 0 400 220"
    >
      <path d="M-20 155 C95 98, 190 195, 420 105 L420 230 L-20 230 Z" fill={fill} />
    </svg>
  );
};

const WalletBrandLogo: React.FC<{ brandKey: BrandKey; isLight: boolean }> = ({
  brandKey,
  isLight,
}) => {
  const ink = isLight ? '#0F172A' : '#FFFFFF';
  const badgeBg = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.16)';

  const renderGlyph = () => {
    switch (brandKey) {
      case 'sbi':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <circle cx="12" cy="12" r="9.5" fill="#00B5EF" />
            <circle cx="12" cy="10.2" r="2.3" fill="#00356B" />
            <rect x="10.9" y="11.5" width="2.2" height="9" rx="1" fill="#00356B" />
          </svg>
        );
      case 'hsbc':
        return (
          <svg viewBox="0 0 28 18" className="h-3 w-4">
            <polygon points="7,2 21,2 21,16 7,16" fill="#FFFFFF" />
            <polygon points="1,9 7,2 7,16" fill="#DB0011" />
            <polygon points="27,9 21,2 21,16" fill="#DB0011" />
            <polygon points="7,2 21,2 14,9" fill="#DB0011" />
            <polygon points="7,16 21,16 14,9" fill="#DB0011" />
          </svg>
        );
      case 'hdfc':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <rect x="3" y="3" width="18" height="18" rx="2.5" fill="#ED232A" />
            <rect x="7" y="7" width="10" height="10" fill="#FFFFFF" />
            <rect x="10.5" y="3" width="3" height="18" fill="#ED232A" />
            <rect x="3" y="10.5" width="18" height="3" fill="#ED232A" />
            <rect x="10" y="10" width="4" height="4" fill="#004C8F" />
          </svg>
        );
      case 'icici':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <circle cx="12" cy="12" r="9" fill="#F37E20" />
            <path d="M12 6.5 C15 6.5 16.5 9.2 14.2 12 C12.5 14.1 12.2 15.8 12.2 17.5" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" />
            <circle cx="10.2" cy="8.2" r="1.4" fill="#FFFFFF" />
          </svg>
        );
      case 'axis':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <polygon points="12,3 21,19 16,19 12,11.5 8,19 3,19" fill="#FFFFFF" />
            <polygon points="12,13 15.2,19 8.8,19" fill="#FB7185" />
          </svg>
        );
      case 'kotak':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <path
              d="M6.5 15.5C4.5 15.5 3.5 13.8 3.5 12C3.5 10.2 4.5 8.5 6.5 8.5C9.5 8.5 14.5 15.5 17.5 15.5C19.5 15.5 20.5 13.8 20.5 12C20.5 10.2 19.5 8.5 17.5 8.5C14.5 8.5 9.5 15.5 6.5 15.5Z"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'dbs':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <path d="M12 3 L14.6 9.4 L21 12 L14.6 14.6 L12 21 L9.4 14.6 L3 12 L9.4 9.4 Z" fill="#E11D48" />
            <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" />
          </svg>
        );
      case 'citi':
        return (
          <svg viewBox="0 0 28 20" className="h-3.5 w-4.5" fill="none">
            <path d="M7 7 C11 2 17 2 21 7" stroke="#EF4444" strokeWidth="2.5" strokeLinecap="round" />
            <text x="5" y="16" fill="#FFFFFF" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">citi</text>
          </svg>
        );
      case 'phonepe':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <circle cx="12" cy="12" r="9.5" fill="#FFFFFF" />
            <text x="12" y="16" textAnchor="middle" fill="#5F259F" fontSize="12.5" fontWeight="800" fontFamily="sans-serif">
              पे
            </text>
          </svg>
        );
      case 'gpay':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <path d="M20.2 12.2c0-.6-.1-1.2-.2-1.7H12v3.3h4.6c-.2 1.1-.8 2-1.7 2.6v2.1h2.8c1.6-1.5 2.5-3.7 2.5-6.3z" fill="#4285F4" />
            <path d="M12 20.5c2.3 0 4.2-.8 5.6-2.1l-2.8-2.1c-.8.5-1.7.8-2.8.8-2.2 0-4-1.5-4.7-3.5H4.4v2.2c1.4 2.8 4.3 4.7 7.6 4.7z" fill="#34A853" />
            <path d="M7.3 13.6c-.2-.5-.3-1.1-.3-1.6s.1-1.1.3-1.6V8.2H4.4C3.8 9.4 3.5 10.6 3.5 12s.3 2.6.9 3.8l2.9-2.2z" fill="#FBBC05" />
            <path d="M12 6.9c1.2 0 2.4.4 3.2 1.3l2.4-2.4C16.2 4.4 14.3 3.5 12 3.5 8.7 3.5 5.8 5.4 4.4 8.2l2.9 2.2c.7-2 2.5-3.5 4.7-3.5z" fill="#EA4335" />
          </svg>
        );
      case 'paytm':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <rect x="3" y="6" width="18" height="12" rx="3.5" fill="#FFFFFF" />
            <circle cx="9.5" cy="12" r="2.6" fill="#002970" />
            <circle cx="14.5" cy="12" r="2.6" fill="#00BAF2" />
          </svg>
        );
      case 'fampay':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <path d="M13.5 3L5.5 13.5H11.5L10.5 21L18.5 10.5H12.5L13.5 3Z" fill="#FFB800" />
          </svg>
        );
      case 'amazon':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <text x="6.5" y="13.5" fill="#FFFFFF" fontSize="11.5" fontWeight="800" fontFamily="sans-serif">a</text>
            <path d="M5 16.5C8.5 19.2 14.5 19.2 18.5 16.5" stroke="#FF9900" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M16.8 15.2L19 16.4L17.6 18.5" stroke="#FF9900" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'apple':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5">
            <path
              d="M16.4 12.6c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.1.8s-1.6-.8-2.7-.7c-1.4 0-2.7.8-3.4 2.1-1.5 2.5-.4 6.2 1 8.3.7 1 1.5 2.1 2.6 2.1 1 0 1.4-.7 2.7-.7 1.3 0 1.6.7 2.7.7 1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3-.1-.1-2.2-.9-2.2-3.4zM14.3 6.3c.6-.7 1-1.7.9-2.7-.8 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 1.9-.5 2.5-1.2z"
              fill={ink}
            />
          </svg>
        );
      case 'cash':
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <rect x="3" y="6" width="18" height="12" rx="2.5" stroke="#FFFFFF" strokeWidth="1.8" />
            <circle cx="12" cy="12" r="3" fill="#A7F3D0" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
            <rect x="3.5" y="6" width="17" height="12" rx="2.5" stroke={ink} strokeWidth="1.9" />
            <path d="M3.5 10H20.5" stroke={ink} strokeWidth="1.8" />
          </svg>
        );
    }
  };

  return (
    <span
      className="inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[7px] shadow-xs backdrop-blur-sm"
      style={{ backgroundColor: badgeBg }}
    >
      {renderGlyph()}
    </span>
  );
};

const EmvChip: React.FC<{ isLight: boolean }> = ({ isLight }) => {
  const gradId = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 42 30" className="h-5 w-7 flex-shrink-0 rounded-[4px] shadow-xs">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isLight ? '#CBD5E1' : '#FDE68A'} />
          <stop offset="50%" stopColor={isLight ? '#E2E8F0' : '#F59E0B'} />
          <stop offset="100%" stopColor={isLight ? '#94A3B8' : '#D97706'} />
        </linearGradient>
      </defs>
      <rect width="42" height="30" rx="5" fill={`url(#${gradId})`} />
      <path
        d="M14 0V30M28 0V30M0 10H14M28 10H42M0 20H14M28 20H42M14 15H28"
        stroke={isLight ? 'rgba(15,23,42,0.35)' : 'rgba(120,53,15,0.45)'}
        strokeWidth="1.1"
      />
    </svg>
  );
};

const ContactlessGlyph: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none">
    <path d="M7.5 15.5a5 5 0 0 0 0-7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M11 17.5a8.5 8.5 0 0 0 0-11" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M14.5 19.5a12 12 0 0 0 0-15" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

export const WalletCardStack: React.FC<WalletCardStackProps> = ({
  wallets,
  selectedWalletId,
  onSelectWallet,
  variant = 'full',
  onEditWallet,
  onInspectWallet,
  showSoundToggle = true,
}) => {
  const isReduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  const [containerWidth, setContainerWidth] = useState<number>(variant === 'compact' ? 328 : 352);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [glintId, setGlintId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    const syncSound = () => setSoundOn(isSoundEnabled());
    window.addEventListener('pf-sound-changed', syncSound);
    return () => window.removeEventListener('pf-sound-changed', syncSound);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 120) setContainerWidth(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compact responsive sizing comfortable on phone, tablet, laptop, and desktop
  const peekHeight =
    variant === 'compact'
      ? wallets.length > 5
        ? 34
        : 38
      : wallets.length > 6
      ? 38
      : 42;

  const minCardH = variant === 'compact' ? 142 : 154;
  const maxCardH = variant === 'compact' ? 172 : 192;
  const aspectDivisor = variant === 'compact' ? 1.82 : 1.72;
  const cardHeight = Math.round(
    Math.min(Math.max(containerWidth / aspectDivisor, minCardH), maxCardH)
  );
  const openGap = variant === 'compact' ? 10 : 12;

  const selectedIdx = useMemo(
    () => (selectedWalletId ? wallets.findIndex((w) => w.id === selectedWalletId) : -1),
    [wallets, selectedWalletId]
  );

  const positions = useMemo(() => {
    const offsets: number[] = [];
    for (let i = 0; i < wallets.length; i++) {
      if (selectedIdx === -1 || i <= selectedIdx) {
        offsets.push(i * peekHeight);
      } else {
        offsets.push(
          selectedIdx * peekHeight + cardHeight + openGap + (i - selectedIdx - 1) * peekHeight
        );
      }
    }
    return offsets;
  }, [wallets.length, selectedIdx, peekHeight, cardHeight, openGap]);

  const stackTotalHeight =
    wallets.length === 0 ? 0 : (positions[wallets.length - 1] ?? 0) + cardHeight;

  const selectWalletWithFeedback = (
    nextId: string | null,
    soundMode: 'focus' | 'collapse' | 'cycle'
  ) => {
    playWalletSwipeSound(soundMode);
    if (nextId) {
      setGlintId(nextId);
      window.setTimeout(() => {
        setGlintId((prev) => (prev === nextId ? null : prev));
      }, 720);
    }
    onSelectWallet(nextId);
  };

  const handleCardClick = (walletId: string) => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    const isAlreadySelected = walletId === selectedWalletId;
    selectWalletWithFeedback(isAlreadySelected ? null : walletId, isAlreadySelected ? 'collapse' : 'focus');
  };

  const cycleSelection = (step: 1 | -1) => {
    if (wallets.length === 0) return;
    const baseIdx = selectedIdx === -1 ? wallets.length - 1 : selectedIdx;
    const nextIdx = (baseIdx + step + wallets.length) % wallets.length;
    selectWalletWithFeedback(wallets[nextIdx].id, 'cycle');
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
    didSwipeRef.current = false;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;

    if (Math.abs(dy) >= 28 || Math.abs(dx) >= 34) {
      didSwipeRef.current = true;
      const forward = Math.abs(dy) >= Math.abs(dx) ? dy > 0 : dx < 0;
      cycleSelection(forward ? 1 : -1);
    }
  };

  if (wallets.length === 0) {
    return null;
  }

  return (
    <div
      className={`w-full mx-auto ${
        variant === 'compact' ? 'max-w-[340px] sm:max-w-[355px]' : 'max-w-[368px]'
      }`}
    >
      {/* Compact Deck Utility Bar */}
      {(wallets.length > 1 || selectedIdx !== -1 || showSoundToggle) && (
        <div className="mb-2 flex items-center justify-between gap-2 px-0.5 min-h-[26px]">
          {selectedIdx !== -1 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
              <Layers className="h-3 w-3" />
              Card {selectedIdx + 1}/{wallets.length} in focus
            </span>
          ) : (
            <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
              Tap, swipe, or swap cards
            </span>
          )}

          <div className="flex items-center gap-1.5">
            {wallets.length > 1 && (
              <div className="inline-flex items-center rounded-full bg-[var(--elevated)] border border-[var(--border-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => cycleSelection(-1)}
                  title="Swap to previous wallet card"
                  aria-label="Swap to previous wallet card"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[var(--text-secondary)] hover:text-primary hover:bg-[var(--surface)] active:scale-90 transition-all"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => cycleSelection(1)}
                  title="Swap to next wallet card"
                  aria-label="Swap to next wallet card"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[var(--text-secondary)] hover:text-primary hover:bg-[var(--surface)] active:scale-90 transition-all"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {selectedIdx !== -1 && (
              <button
                type="button"
                onClick={() => selectWalletWithFeedback(null, 'collapse')}
                className="px-1.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-primary transition-colors"
              >
                Collapse
              </button>
            )}
            {showSoundToggle && (
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundOn)}
                title={soundOn ? 'Mute swipe sound' : 'Enable swipe sound'}
                aria-label={soundOn ? 'Mute card swipe sound' : 'Enable card swipe sound'}
                className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[var(--elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-primary transition-colors"
              >
                {soundOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3 opacity-70" />}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Glossy-Matte Overlapping Card Stack */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          swipeStartRef.current = null;
        }}
        className="relative w-full select-none touch-pan-y"
        style={{
          height: `${stackTotalHeight}px`,
          transition: isReduced ? 'none' : 'height 360ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {wallets.map((wallet, idx) => {
          const design = resolveCardDesign(wallet);
          const isSelected = wallet.id === selectedWalletId;
          const isFrontBottom = idx === wallets.length - 1;
          const isUncovered = isSelected || (selectedIdx === -1 && isFrontBottom);
          const isHovered = hoveredId === wallet.id;
          const showGlint = !isReduced && glintId === wallet.id;

          const baseY = positions[idx] ?? 0;
          const hoverOffset = !isReduced && isHovered && !isUncovered ? -5 : 0;
          const depthScale = isSelected
            ? 1.01
            : selectedIdx === -1 && isFrontBottom
            ? 1
            : 1 - Math.min((wallets.length - 1 - idx) * 0.008, 0.036);

          const textPrimary = design.isLight ? 'text-slate-900' : 'text-white';
          const textMuted = design.isLight ? 'text-slate-700/85' : 'text-white/75';
          const pillBg = design.isLight
            ? 'bg-slate-900/10 text-slate-900 border-slate-900/[0.12]'
            : 'bg-white/15 text-white border-white/20';

          return (
            <div
              key={wallet.id}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${wallet.name} wallet card, balance ${formatCurrency(wallet.currentBalancePaise)}`}
              onClick={() => handleCardClick(wallet.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleCardClick(wallet.id);
                } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  cycleSelection(1);
                } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  cycleSelection(-1);
                }
              }}
              onMouseEnter={() => setHoveredId(wallet.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === wallet.id ? null : prev))}
              style={{
                height: `${cardHeight}px`,
                transform: `translate3d(0, ${baseY + hoverOffset}px, 0) scale(${depthScale})`,
                transformOrigin: 'top center',
                zIndex: idx + 1,
                background: design.background,
                transition: isReduced
                  ? 'none'
                  : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 240ms ease',
                boxShadow: isSelected
                  ? '0 -8px 22px -6px rgba(0, 0, 0, 0.34), 0 14px 28px -10px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.36), inset 0 -1px 0 rgba(0, 0, 0, 0.28)'
                  : '0 -6px 16px -6px rgba(0, 0, 0, 0.28), 0 6px 14px -6px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -1px 0 rgba(0, 0, 0, 0.22)',
              }}
              className={`group absolute left-0 right-0 top-0 overflow-hidden rounded-[17px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0381FE] ${
                isSelected
                  ? 'ring-2 ring-[#0381FE] ring-offset-2 ring-offset-[var(--bg)]'
                  : 'border border-black/15 dark:border-white/[0.12]'
              }`}
            >
              {/* Glossy-Matte Artwork Pattern */}
              <CardTexture pattern={design.pattern} isLight={design.isLight} />

              {/* Dual-layer Glossy-Matte Satin Optical Finish */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(126deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 34%, rgba(0,0,0,0.06) 68%, rgba(0,0,0,0.20) 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1/2 opacity-40"
                style={{
                  background:
                    'radial-gradient(120% 80% at 15% 0%, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0) 65%)',
                }}
              />

              {/* Animated Specular Glint on Card Focus */}
              {showGlint && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-glint-once"
                />
              )}

              {/* Subtle Brand Accent Trim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 bottom-0 w-[3px] opacity-85"
                style={{ backgroundColor: design.accentHex }}
              />

              {/* Compact Inner Card Content */}
              <div className={`relative z-10 flex h-full flex-col justify-between p-3.5 sm:p-4 ${textPrimary}`}>
                {/* TOP PEEK HEADER STRIP — crisp even while tucked in the stack */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <WalletBrandLogo brandKey={design.brandKey} isLight={design.isLight} />
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="truncate text-[12.5px] sm:text-[13px] font-bold tracking-tight">
                        {wallet.name}
                      </span>
                      {wallet.isAchieved && (
                        <Sparkles className="h-3 w-3 flex-shrink-0 text-amber-300" />
                      )}
                      {wallet.isArchived && (
                        <Archive className="h-3 w-3 flex-shrink-0 opacity-75" />
                      )}
                    </div>
                  </div>

                  {/* Top-Right Strip: Balance when tucked, Contactless + Primary/Network when open */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {!isUncovered ? (
                      <span
                        className={`pf-amount text-[12px] font-bold tabular-nums px-2 py-0.5 rounded-full border backdrop-blur-md ${pillBg}`}
                      >
                        {formatCurrency(wallet.currentBalancePaise, { showPaise: false })}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <ContactlessGlyph className={`h-3.5 w-3.5 ${textMuted}`} />
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md ${pillBg}`}
                        >
                          {isFrontBottom && selectedIdx === -1 ? 'Primary' : design.networkLabel}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* MIDDLE / CHIP & ACCOUNT SUBTITLE */}
                <div className="flex items-center justify-between gap-2 my-auto">
                  <div>
                    <span className={`block text-[9.5px] font-semibold uppercase tracking-widest ${textMuted}`}>
                      {design.brandLabel}
                    </span>
                    <span className={`block font-mono text-[11px] font-semibold tracking-wider mt-0.5 ${textPrimary} opacity-90`}>
                      {compactDigits(wallet)}
                    </span>
                  </div>
                  <EmvChip isLight={design.isLight} />
                </div>

                {/* FOOTER ROW — Action Pills on Left, Crisp Balance on Right */}
                <div className="flex items-end justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {onEditWallet && isSelected && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditWallet(wallet);
                        }}
                        title={`Edit ${wallet.name}`}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold backdrop-blur-md transition-transform active:scale-95 ${pillBg}`}
                      >
                        <Pencil className="h-2.5 w-2.5" />
                        Edit
                      </button>
                    )}

                    {onInspectWallet && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectWallet(wallet);
                        }}
                        title={`Open ${wallet.name} details`}
                        className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold backdrop-blur-md transition-transform active:scale-95 ${pillBg}`}
                      >
                        Open
                        <ArrowUpRight className="h-2.5 w-2.5" />
                      </button>
                    )}

                    {!onEditWallet && !onInspectWallet && (
                      <span className={`text-[10px] font-semibold uppercase tracking-wider ${textMuted}`}>
                        {wallet.type}
                      </span>
                    )}
                  </div>

                  <div className="text-right leading-none flex-shrink-0">
                    <span className={`block text-[9px] font-semibold uppercase tracking-wider mb-0.5 ${textMuted}`}>
                      Balance
                    </span>
                    <div className="pf-amount text-lg sm:text-[21px] font-extrabold tracking-tight tabular-nums">
                      {formatCurrency(wallet.currentBalancePaise)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
