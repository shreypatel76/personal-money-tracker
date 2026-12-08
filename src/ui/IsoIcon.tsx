import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type IsoTheme =
  | 'iso-blue'
  | 'iso-green'
  | 'iso-red'
  | 'iso-purple'
  | 'iso-orange'
  | 'iso-coral'
  | 'iso-teal'
  | 'iso-cyan'
  | 'iso-amber'
  | 'iso-pink'
  | 'iso-slate'
  | 'iso-security'
  | 'iso-indigo';

export type IsoIconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

interface IsoIconProps {
  icon?: LucideIcon | React.ComponentType<{ className?: string }>;
  theme?: IsoTheme;
  size?: IsoIconSize;
  className?: string;
  iconClassName?: string;
  variant?: 'filled' | 'subtle' | 'glass';
  floating?: boolean;
  glow?: boolean;
  interactive?: boolean;
  children?: React.ReactNode;
}

interface ThemeConfig {
  filled: string;
  subtle: string;
  glass: string;
  text: string;
  glowColor: string;
}

const themeStyles: Record<string, ThemeConfig> = {
  'iso-blue': {
    filled: 'bg-gradient-to-br from-[#2997FF] via-[#0071E3] to-[#0051D5] text-white',
    subtle: 'bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF]',
    glass: 'bg-gradient-to-br from-[#2997FF]/25 to-[#0051D5]/20 text-[#2997FF] backdrop-blur-md border border-[#2997FF]/35',
    text: 'text-[#0071E3]',
    glowColor: 'rgba(41, 151, 255, 0.45)',
  },
  'iso-green': {
    filled: 'bg-gradient-to-br from-[#30D158] via-[#34C759] to-[#248A3D] text-white',
    subtle: 'bg-[#34C759]/15 text-[#34C759] dark:text-[#30D158]',
    glass: 'bg-gradient-to-br from-[#30D158]/25 to-[#248A3D]/20 text-[#30D158] backdrop-blur-md border border-[#30D158]/35',
    text: 'text-[#34C759]',
    glowColor: 'rgba(52, 199, 89, 0.45)',
  },
  'iso-red': {
    filled: 'bg-gradient-to-br from-[#FF453A] via-[#FF3B30] to-[#D70015] text-white',
    subtle: 'bg-[#FF3B30]/15 text-[#FF3B30] dark:text-[#FF453A]',
    glass: 'bg-gradient-to-br from-[#FF453A]/25 to-[#D70015]/20 text-[#FF453A] backdrop-blur-md border border-[#FF453A]/35',
    text: 'text-[#FF3B30]',
    glowColor: 'rgba(255, 59, 48, 0.45)',
  },
  'iso-purple': {
    filled: 'bg-gradient-to-br from-[#BF5AF2] via-[#AF52DE] to-[#8944AB] text-white',
    subtle: 'bg-[#AF52DE]/15 text-[#AF52DE] dark:text-[#BF5AF2]',
    glass: 'bg-gradient-to-br from-[#BF5AF2]/25 to-[#8944AB]/20 text-[#BF5AF2] backdrop-blur-md border border-[#BF5AF2]/35',
    text: 'text-[#AF52DE]',
    glowColor: 'rgba(175, 82, 222, 0.45)',
  },
  'iso-orange': {
    filled: 'bg-gradient-to-br from-[#FF9F0A] via-[#FF9500] to-[#C93400] text-white',
    subtle: 'bg-[#FF9500]/15 text-[#FF9500] dark:text-[#FF9F0A]',
    glass: 'bg-gradient-to-br from-[#FF9F0A]/25 to-[#C93400]/20 text-[#FF9F0A] backdrop-blur-md border border-[#FF9F0A]/35',
    text: 'text-[#FF9500]',
    glowColor: 'rgba(255, 149, 0, 0.45)',
  },
  'iso-coral': {
    filled: 'bg-gradient-to-br from-[#FF6482] via-[#FF375F] to-[#D70015] text-white',
    subtle: 'bg-[#FF375F]/15 text-[#FF375F] dark:text-[#FF6482]',
    glass: 'bg-gradient-to-br from-[#FF6482]/25 to-[#D70015]/20 text-[#FF6482] backdrop-blur-md border border-[#FF6482]/35',
    text: 'text-[#FF375F]',
    glowColor: 'rgba(255, 55, 95, 0.45)',
  },
  'iso-teal': {
    filled: 'bg-gradient-to-br from-[#40C8E0] via-[#30B0C7] to-[#008299] text-white',
    subtle: 'bg-[#30B0C7]/15 text-[#30B0C7] dark:text-[#40C8E0]',
    glass: 'bg-gradient-to-br from-[#40C8E0]/25 to-[#008299]/20 text-[#40C8E0] backdrop-blur-md border border-[#40C8E0]/35',
    text: 'text-[#30B0C7]',
    glowColor: 'rgba(48, 176, 199, 0.45)',
  },
  'iso-cyan': {
    filled: 'bg-gradient-to-br from-[#64D2FF] via-[#5AC8FA] to-[#0071E3] text-white',
    subtle: 'bg-[#5AC8FA]/15 text-[#5AC8FA] dark:text-[#64D2FF]',
    glass: 'bg-gradient-to-br from-[#64D2FF]/25 to-[#0071E3]/20 text-[#64D2FF] backdrop-blur-md border border-[#64D2FF]/35',
    text: 'text-[#5AC8FA]',
    glowColor: 'rgba(90, 200, 250, 0.45)',
  },
  'iso-amber': {
    filled: 'bg-gradient-to-br from-[#FFD60A] via-[#FFCC00] to-[#D79A00] text-white',
    subtle: 'bg-[#FFCC00]/15 text-[#FFCC00] dark:text-[#FFD60A]',
    glass: 'bg-gradient-to-br from-[#FFD60A]/25 to-[#D79A00]/20 text-[#FFD60A] backdrop-blur-md border border-[#FFD60A]/35',
    text: 'text-[#FFCC00]',
    glowColor: 'rgba(255, 204, 0, 0.45)',
  },
  'iso-pink': {
    filled: 'bg-gradient-to-br from-[#FF375F] via-[#FF2D55] to-[#B00030] text-white',
    subtle: 'bg-[#FF2D55]/15 text-[#FF2D55] dark:text-[#FF375F]',
    glass: 'bg-gradient-to-br from-[#FF375F]/25 to-[#B00030]/20 text-[#FF375F] backdrop-blur-md border border-[#FF375F]/35',
    text: 'text-[#FF2D55]',
    glowColor: 'rgba(255, 45, 85, 0.45)',
  },
  'iso-slate': {
    filled: 'bg-gradient-to-br from-[#8E8E93] via-[#636366] to-[#3A3A3C] text-white',
    subtle: 'bg-[#636366]/15 text-[#636366] dark:text-[#AEAEB2]',
    glass: 'bg-gradient-to-br from-[#8E8E93]/25 to-[#3A3A3C]/20 text-[#AEAEB2] backdrop-blur-md border border-white/20',
    text: 'text-[#8E8E93]',
    glowColor: 'rgba(142, 142, 147, 0.35)',
  },
  'iso-security': {
    filled: 'bg-gradient-to-br from-[#5E5CE6] via-[#0A84FF] to-[#0040DD] text-white',
    subtle: 'bg-[#0A84FF]/15 text-[#0A84FF] dark:text-[#5E5CE6]',
    glass: 'bg-gradient-to-br from-[#5E5CE6]/25 to-[#0040DD]/20 text-[#5E5CE6] backdrop-blur-md border border-[#5E5CE6]/35',
    text: 'text-[#0A84FF]',
    glowColor: 'rgba(94, 92, 230, 0.5)',
  },
  'iso-indigo': {
    filled: 'bg-gradient-to-br from-[#5E5CE6] via-[#5856D6] to-[#3634A3] text-white',
    subtle: 'bg-[#5856D6]/15 text-[#5856D6] dark:text-[#5E5CE6]',
    glass: 'bg-gradient-to-br from-[#5E5CE6]/25 to-[#3634A3]/20 text-[#5E5CE6] backdrop-blur-md border border-[#5E5CE6]/35',
    text: 'text-[#5856D6]',
    glowColor: 'rgba(88, 86, 214, 0.45)',
  },
};

const sizeStyles: Record<IsoIconSize, { container: string; icon: string }> = {
  xs: { container: 'w-6 h-6 rounded-[7.5px]', icon: 'w-3.5 h-3.5 stroke-[2.2]' },
  sm: { container: 'w-8 h-8 rounded-[9.5px]', icon: 'w-4 h-4 stroke-[2.2]' },
  md: { container: 'w-10 h-10 rounded-[12px]', icon: 'w-5 h-5 stroke-[2.3]' },
  lg: { container: 'w-12 h-12 rounded-[14.5px]', icon: 'w-6 h-6 stroke-[2.3]' },
  xl: { container: 'w-14 h-14 rounded-[17px]', icon: 'w-7 h-7 stroke-[2.4]' },
  '2xl': { container: 'w-16 h-16 rounded-[19.5px]', icon: 'w-8 h-8 stroke-[2.4]' },
};

/**
 * High-End Animated ISO 27.2 / iOS 27.2 Icon Component
 * Incorporates continuous superellipse corners, Apple specular rim highlight,
 * luminous sheen reflections, and fluid micro-spring physics.
 */
export const IsoIcon: React.FC<IsoIconProps> = ({
  icon: Icon,
  theme = 'iso-blue',
  size = 'md',
  className = '',
  iconClassName = '',
  variant = 'filled',
  floating = false,
  glow = false,
  interactive = true,
  children,
}) => {
  const currentTheme = themeStyles[theme] || themeStyles['iso-blue'];
  const currentSize = sizeStyles[size] || sizeStyles.md;

  let baseStyle = currentTheme.filled;
  if (variant === 'subtle') baseStyle = currentTheme.subtle;
  if (variant === 'glass') baseStyle = currentTheme.glass;

  return (
    <div
      className={`group/iso relative inline-flex items-center justify-center flex-shrink-0 select-none overflow-hidden ${currentSize.container} ${baseStyle} ${
        interactive
          ? 'transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:scale-105 active:scale-92 active:translate-y-0 cursor-pointer'
          : ''
      } ${floating ? 'animate-iso-float' : ''} ${className}`}
      style={{
        borderRadius: '22.5%',
        boxShadow:
          variant === 'filled'
            ? `0 6px 18px -3px ${currentTheme.glowColor}, inset 0 1.5px 1.5px 0 rgba(255, 255, 255, 0.45)`
            : glow
            ? `0 0 16px 2px ${currentTheme.glowColor}`
            : undefined,
      }}
    >
      {/* Specular Ambient Glass Sheen overlay */}
      <span
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] bg-gradient-to-b from-white/30 via-white/10 to-transparent opacity-85"
        aria-hidden="true"
      />

      {/* Dynamic Laser Light Sweep on Hover */}
      <span
        className="pointer-events-none absolute -inset-full z-20 block -translate-x-full -skew-x-12 bg-gradient-to-r from-transparent via-white/40 to-transparent transition-transform duration-700 ease-in-out group-hover/iso:translate-x-full"
        aria-hidden="true"
      />

      {/* Micro-Kinetic Inner Icon */}
      {Icon && (
        <span className="relative z-10 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/iso:scale-110 group-hover/iso:rotate-3">
          <Icon className={`${currentSize.icon} ${iconClassName}`} />
        </span>
      )}

      {children && <span className="relative z-10">{children}</span>}
    </div>
  );
};

/**
 * Next-Gen Futuristic Wallet App Logo
 * Featuring iridescent metallic titanium layers, laser chip, and dynamic animated sheen.
 */
export const IsoAppLogo: React.FC<{ size?: number; className?: string }> = ({
  size = 40,
  className = '',
}) => {
  return (
    <div
      className={`group/logo relative flex items-center justify-center flex-shrink-0 select-none overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-108 active:scale-95 cursor-pointer ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: `${size * 0.225}px`,
        background: 'linear-gradient(135deg, #0A84FF 0%, #0071E3 40%, #5856D6 80%, #AF52DE 100%)',
        boxShadow: '0 8px 24px -4px rgba(10, 132, 255, 0.5), inset 0 1.5px 2px rgba(255, 255, 255, 0.65)',
      }}
    >
      {/* Specular gloss top light */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-black/15" />

      {/* Animated Light Sweep Reflection */}
      <span
        className="pointer-events-none absolute -inset-full z-20 block -translate-x-full -skew-x-12 bg-gradient-to-r from-transparent via-white/50 to-transparent transition-transform duration-1000 ease-out group-hover/logo:translate-x-full"
      />

      {/* Isometric 3D Layered Cards SVG */}
      <svg
        viewBox="0 0 48 48"
        width={Math.round(size * 0.68)}
        height={Math.round(size * 0.68)}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 transition-transform duration-300 group-hover/logo:scale-105"
      >
        <defs>
          <linearGradient id="isoCard1" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="1" stopColor="#E5E5EA" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="isoCard2" x1="8" y1="12" x2="42" y2="38" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#F2F2F7" />
          </linearGradient>
          <linearGradient id="isoChip" x1="12" y1="18" x2="22" y2="28" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFD60A" />
            <stop offset="1" stopColor="#FF9F0A" />
          </linearGradient>
        </defs>

        {/* Back Card with 3D tilt */}
        <rect
          x="6"
          y="8"
          width="34"
          height="23"
          rx="5"
          transform="rotate(-7 6 8)"
          fill="url(#isoCard1)"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="0.8"
        />

        {/* Front Glassmorphic Card */}
        <g filter="drop-shadow(0 4px 8px rgba(0,0,0,0.22))">
          <rect
            x="8"
            y="14"
            width="33"
            height="23"
            rx="5.5"
            fill="url(#isoCard2)"
          />
          {/* Gold Apple Chip */}
          <rect x="13" y="19" width="7" height="5" rx="1.5" fill="url(#isoChip)" />
          {/* Holographic Waves */}
          <path d="M25 20C28 22 28 24 25 26" stroke="#0071E3" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M29 18C33 21 33 25 29 28" stroke="#0071E3" strokeWidth="1.6" strokeLinecap="round" opacity="0.6" />
          {/* Card Number Accent Lines */}
          <rect x="13" y="29" width="14" height="2" rx="1" fill="#8E8E93" opacity="0.6" />
          <rect x="13" y="32.5" width="8" height="1.5" rx="0.75" fill="#8E8E93" opacity="0.4" />
          {/* Master Emblems */}
          <circle cx="34" cy="30.5" r="2.8" fill="#FF3B30" opacity="0.85" />
          <circle cx="37" cy="30.5" r="2.8" fill="#FF9500" opacity="0.85" />
        </g>
      </svg>
    </div>
  );
};

/**
 * Secure Enclave Security Badge with pulsing shield glow
 */
export const IsoSecurityBadge: React.FC<{
  text?: string;
  subtitle?: string;
  className?: string;
}> = ({
  text = 'Secure Enclave',
  subtitle = 'Encrypted & Offline-First',
  className = '',
}) => {
  return (
    <div
      className={`group/badge flex items-center gap-3 p-3 rounded-[16px] bg-white/70 dark:bg-[#07080D]/90 backdrop-blur-xl border border-white/40 dark:border-white/10 shadow-sm transition-all duration-300 hover:shadow-md hover:border-[#0A84FF]/30 ${className}`}
    >
      <div
        className="relative flex items-center justify-center w-8 h-8 rounded-[9.5px] bg-gradient-to-br from-[#0A84FF] to-[#5856D6] text-white flex-shrink-0 shadow-sm transition-transform duration-300 group-hover/badge:scale-108 group-hover/badge:rotate-3"
        style={{
          boxShadow: '0 4px 12px rgba(10, 132, 255, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.6)',
        }}
      >
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" stroke="#30D158" strokeWidth="2.4" />
        </svg>
      </div>
      <div className="text-left">
        <p className="text-[12px] font-bold text-black dark:text-white leading-tight flex items-center gap-1.5">
          {text}
        </p>
        <p className="text-[11px] text-[#8E8E93] leading-tight mt-0.5">
          {subtitle}
        </p>
      </div>
    </div>
  );
};