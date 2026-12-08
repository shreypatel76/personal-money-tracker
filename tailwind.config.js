/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        mono: ["'JetBrains Mono'", 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        // User-selectable accent from CSS variable
        accent: 'rgb(var(--accent) / <alpha-value>)',

        // Semantic financial colours
        income:     { DEFAULT: '#16A34A', light: '#DCFCE7', dark: '#14532D' },
        expense:    { DEFAULT: '#DC2626', light: '#FEE2E2', dark: '#7F1D1D' },
        primary:    { DEFAULT: '#3B82F6', light: '#DBEAFE', dark: '#1E3A5F',
                      50: '#EFF6FF', 100: '#DBEAFE', 200: '#BFDBFE', 300: '#93C5FD',
                      400: '#60A5FA', 500: '#3B82F6', 600: '#2563EB', 700: '#1D4ED8' },
        invest:     { DEFAULT: '#8B5CF6', light: '#EDE9FE', dark: '#4C1D95' },
        warn:       { DEFAULT: '#F59E0B', light: '#FEF3C7', dark: '#78350F' },

        // Dark theme surfaces (OLED Night Black)
        d: {
          bg:       '#000000',
          surface:  '#06070A',
          elevated: '#0E1016',
          card:     '#08090E',
          border:   'rgba(255, 255, 255, 0.13)',
          'border-subtle': 'rgba(255, 255, 255, 0.08)',
          text:     '#FFFFFF',
          muted:    '#A1A9B8',
          dim:      '#6B7280',
        },
        // Light theme surfaces
        l: {
          bg:       '#F5F6F8',
          surface:  '#FFFFFF',
          elevated: '#EEF1F5',
          card:     '#FFFFFF',
          border:   '#DDE2E9',
          'border-subtle': '#E8ECF0',
          text:     '#0F172A',
          muted:    '#64748B',
          dim:      '#94A3B8',
        },
      },

      boxShadow: {
        'card':      '0 0 0 1px rgba(0,0,0,0.03), 0 1px 3px rgba(0,0,0,0.06)',
        'card-hover':'0 0 0 1px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.1)',
        'elevated':  '0 4px 6px -1px rgba(0,0,0,0.08), 0 2px 4px -2px rgba(0,0,0,0.05)',
        'dialog':    '0 16px 48px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.06)',
        'glow-primary': '0 0 20px rgba(59,130,246,0.25)',
        'glow-income':  '0 0 20px rgba(22,163,74,0.25)',
        'glow-expense': '0 0 20px rgba(220,38,38,0.25)',
        'glow-invest':  '0 0 20px rgba(139,92,246,0.25)',
        // Keep old aliases for backward compat during migration
        'apple-card': '0 0 0 1px rgba(0,0,0,0.03), 0 1px 3px rgba(0,0,0,0.06)',
        'apple-hover': '0 0 0 1px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.1)',
        'soft-card':  '0 0 0 1px rgba(0,0,0,0.03), 0 1px 3px rgba(0,0,0,0.06)',
      },

      borderRadius: {
        'sm-token':  '8px',
        'md-token':  '12px',
        'lg-token':  '16px',
        'xl-token':  '20px',
        'hero':      '24px',
        // Keep old aliases
        '2xl': '14px',
        '3xl': '18px',
        '4xl': '22px',
      },

      spacing: {
        '4.5': '18px',
        '13':  '52px',
        '15':  '60px',
        '18':  '72px',
        'sidebar': '240px',
        'sidebar-collapsed': '72px',
        'header': '64px',
        'mobile-nav': '68px',
      },

      maxWidth: {
        'content': '1440px',
      },

      fontSize: {
        'hero':    ['48px', { lineHeight: '1.1', fontWeight: '800', letterSpacing: '-0.04em' }],
        'display': ['36px', { lineHeight: '1.15', fontWeight: '800', letterSpacing: '-0.03em' }],
        'h1':      ['28px', { lineHeight: '1.2', fontWeight: '700', letterSpacing: '-0.02em' }],
        'h2':      ['22px', { lineHeight: '1.25', fontWeight: '700', letterSpacing: '-0.015em' }],
        'h3':      ['18px', { lineHeight: '1.35', fontWeight: '600', letterSpacing: '-0.01em' }],
        'body':    ['14px', { lineHeight: '1.5' }],
        'body-sm': ['13px', { lineHeight: '1.5' }],
        'label':   ['12px', { lineHeight: '1.4', fontWeight: '600', letterSpacing: '0.02em' }],
        'caption': ['11px', { lineHeight: '1.3', fontWeight: '500', letterSpacing: '0.03em' }],
      },

      transitionDuration: {
        'fast': '150ms',
        'base': '250ms',
        'slow': '350ms',
        'splash': '800ms',
      },

      transitionTimingFunction: {
        'spring': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        'smooth': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'emphasized': 'cubic-bezier(0.2, 0, 0, 1)',
        'exit': 'cubic-bezier(0.4, 0, 1, 1)',
      },

      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-down': {
          from: { opacity: '0', transform: 'translateY(-8px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.95)' },
          to:   { opacity: '1', transform: 'scale(1)' },
        },
        'dialog-in': {
          from: { opacity: '0', transform: 'scale(0.96) translateY(8px)' },
          to:   { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'sheet-up': {
          from: { opacity: '0', transform: 'translateY(100%)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(14px) scale(0.96)' },
          to:   { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'toast-out': {
          from: { opacity: '1', transform: 'translateY(0) scale(1)' },
          to:   { opacity: '0', transform: 'translateY(10px) scale(0.96)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%':      { opacity: '0.6' },
        },
        'shimmer': {
          '0%':   { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'spin-slow': {
          from: { transform: 'rotate(0deg)' },
          to:   { transform: 'rotate(360deg)' },
        },
        'bounce-subtle': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%':      { transform: 'translateY(-3px)' },
        },
        'shake-ios': {
          '0%, 100%': { transform: 'translateX(0)' },
          '15%, 45%, 75%': { transform: 'translateX(-8px)' },
          '30%, 60%, 90%': { transform: 'translateX(8px)' },
        },
        'stroke-draw': {
          '0%': { strokeDashoffset: '200' },
          '100%': { strokeDashoffset: '0' },
        },
        'coin-drop-1': {
          '0%': { opacity: '0', transform: 'translateY(-24px) scale(0.6)' },
          '60%': { opacity: '1', transform: 'translateY(2px) scale(1.05)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'coin-drop-2': {
          '0%': { opacity: '0', transform: 'translateY(-28px) scale(0.6)' },
          '65%': { opacity: '1', transform: 'translateY(3px) scale(1.06)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'glow-pulse': {
          '0%, 100%': { opacity: '0.3', transform: 'scale(0.92)' },
          '50%': { opacity: '0.8', transform: 'scale(1.08)' },
        },
        'page-push-in': {
          from: { opacity: '0', transform: 'translateX(24px)' },
          to:   { opacity: '1', transform: 'translateX(0)' },
        },
        'page-pop-in': {
          from: { opacity: '0', transform: 'translateX(-24px)' },
          to:   { opacity: '1', transform: 'translateX(0)' },
        },
        'page-fade-scale': {
          from: { opacity: '0', transform: 'scale(0.985)' },
          to:   { opacity: '1', transform: 'scale(1)' },
        },
      },

      animation: {
        'fade-in':    'fade-in 150ms ease-out',
        'fade-up':    'fade-up 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-up':   'slide-up 250ms cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-down': 'slide-down 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        'scale-in':   'scale-in 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        'dialog-in':  'dialog-in 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        'sheet-up':   'sheet-up 300ms cubic-bezier(0.16, 1, 0.3, 1)',
        'toast-in':   'toast-in 250ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'toast-out':  'toast-out 180ms cubic-bezier(0.4, 0, 1, 1)',
        'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
        'shimmer':    'shimmer 1.5s ease-in-out infinite',
        'spin-slow':  'spin-slow 3s linear infinite',
        'bounce-subtle': 'bounce-subtle 2s ease-in-out infinite',
        'shake-ios':  'shake-ios 400ms cubic-bezier(0.36, 0.07, 0.19, 0.97)',
        'glow-pulse': 'glow-pulse 2.4s ease-in-out infinite',
        'page-push':  'page-push-in 240ms cubic-bezier(0.16, 1, 0.3, 1)',
        'page-pop':   'page-pop-in 240ms cubic-bezier(0.16, 1, 0.3, 1)',
        'page-fade':  'page-fade-scale 200ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
}