import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Lock,
  LogOut,
  ShieldCheck,
  UserPlus,
  Volume2,
  VolumeX,
  Eye,
  KeyRound,
} from 'lucide-react';
import { formatCurrency } from '../services/currency';
import {
  IsoAppLogo,
  useReducedMotion,
  NavDashboardIcon,
  NavIncomeIcon,
  NavExpenseIcon,
  NavWalletIcon,
  NavInvestIcon,
  NavCalendarIcon,
  NavAnalyticsIcon,
  NavPairIcon,
} from '../ui';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { AuthScreen } from './AuthScreen';
import {
  isSoundEnabled,
  playConfirmationSound,
  playOceanEnterSound,
  setSoundEnabled,
} from '../utils/soundEffects';
import type { NavigationTab } from '../components/Sidebar';
import type { ParsedPairingPayload } from '../services/vaultManager';

export interface LandingPageProps {
  onEnterApp: (targetTab?: NavigationTab, settingsSection?: 'offline') => void;
  onEnterGuest?: (targetTab?: NavigationTab) => void;
  onOpenPairingPayload?: (payload: ParsedPairingPayload) => void;
}

/**
 * Counts smoothly from 0 to targetPaise once triggered (when showcase reveals).
 */
function useAnimatedPaise(
  targetPaise: number,
  active: boolean,
  isReduced: boolean,
  durationMs = 1350
): number {
  const [displayPaise, setDisplayPaise] = useState<number>(isReduced ? targetPaise : 0);

  useEffect(() => {
    if (isReduced) {
      setDisplayPaise(targetPaise);
      return;
    }
    if (!active) {
      setDisplayPaise(0);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const initial = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayPaise(Math.round(initial + (targetPaise - initial) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetPaise, active, isReduced, durationMs]);

  return displayPaise;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

interface BackdropRefs {
  topArcRef: React.RefObject<HTMLDivElement>;
  bottomArcRef: React.RefObject<HTMLDivElement>;
  bloomRef: React.RefObject<HTMLDivElement>;
  horizonWaveRef: React.RefObject<SVGSVGElement>;
  auraRef: React.RefObject<HTMLDivElement>;
}

/**
 * Scroll-Choreographed Night-Black Horizon Backdrop:
 * - At scroll = 0: Upper and lower half-circle domes overlap and MERGE in center into one luminous eclipse sphere.
 * - As user scrolls down: The 2 half-circles smoothly UNMERGE apart (top glides up, bottom glides down),
 *   opening a deep night-black cosmic ocean stage for the financial showcase between them.
 */
const EclipseHorizonBackdrop: React.FC<{ isReduced: boolean; refs: BackdropRefs }> = ({
  isReduced,
  refs,
}) => {
  const initialTopTransform = isReduced
    ? 'translate3d(-50%, -22vh, 0) scale(1.04)'
    : 'translate3d(-50%, 11vh, 0) scale(0.94)';
  const initialBottomTransform = isReduced
    ? 'translate3d(-50%, 22vh, 0) scale(1.04)'
    : 'translate3d(-50%, -11vh, 0) scale(0.94)';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#000000]"
    >
      {/* Pure Night-Black Deep Cosmic Stage */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 54%, rgba(23, 37, 84, 0.24) 0%, rgba(7, 9, 20, 0.22) 52%, rgba(0, 0, 0, 1) 100%)',
        }}
      />

      {/* UPPER LUMINOUS HALF-CIRCLE DOME (merged center at 0 -> glides upward on scroll) */}
      <div
        ref={refs.topArcRef}
        className="absolute left-1/2 bottom-[50%] w-[150vw] sm:w-[126vw] lg:w-[104vw] max-w-[1500px] h-[54vw] sm:h-[48vw] lg:h-[42vw] min-h-[300px] rounded-[50%] will-change-transform"
        style={{
          transform: initialTopTransform,
          background:
            'radial-gradient(ellipse 72% 48% at 50% 96%, rgba(254, 249, 255, 0.96) 0%, rgba(232, 121, 249, 0.72) 10%, rgba(126, 34, 206, 0.44) 28%, rgba(46, 16, 101, 0.24) 50%, rgba(2, 3, 8, 0.92) 76%, rgba(0, 0, 0, 1) 100%)',
          boxShadow:
            'inset 0 -32px 72px -10px rgba(250, 212, 255, 0.88), inset 0 -86px 140px -24px rgba(192, 38, 211, 0.56), 0 24px 86px -14px rgba(217, 70, 239, 0.44)',
        }}
      >
        <div
          className={`${isReduced ? '' : 'animate-eclipse-breathe'} h-full w-full rounded-[50%]`}
          style={{
            borderBottom: '1.5px solid rgba(253, 244, 255, 0.85)',
          }}
        />
      </div>

      {/* LOWER ELECTRIC-BLUE HALF-CIRCLE DOME (merged center at 0 -> glides downward on scroll) */}
      <div
        ref={refs.bottomArcRef}
        className="absolute left-1/2 top-[50%] w-[150vw] sm:w-[126vw] lg:w-[104vw] max-w-[1500px] h-[54vw] sm:h-[48vw] lg:h-[42vw] min-h-[300px] rounded-[50%] will-change-transform"
        style={{
          transform: initialBottomTransform,
          background:
            'radial-gradient(ellipse 72% 50% at 50% 4%, rgba(255, 255, 255, 0.98) 0%, rgba(191, 219, 254, 0.92) 9%, rgba(59, 130, 246, 0.82) 26%, rgba(29, 78, 216, 0.48) 50%, rgba(10, 18, 48, 0.22) 74%, rgba(0, 0, 0, 0) 94%)',
          boxShadow:
            '0 -26px 88px -10px rgba(96, 165, 250, 0.62), inset 0 26px 64px -10px rgba(239, 246, 255, 0.9)',
        }}
      >
        <div
          className={`${isReduced ? '' : 'animate-eclipse-breathe-alt'} h-full w-full rounded-[50%]`}
          style={{
            borderTop: '1.5px solid rgba(224, 242, 254, 0.85)',
          }}
        />
      </div>

      {/* CENTRAL MERGED ECLIPSE COLLISION BLOOM (intense at start, softens as orbs part) */}
      <div
        ref={refs.bloomRef}
        className="absolute left-1/2 top-1/2 w-[82vw] max-w-[780px] h-36 rounded-full blur-3xl will-change-transform"
        style={{
          transform: 'translate3d(-50%, -50%, 0) scale(1)',
          opacity: isReduced ? 0.24 : 0.92,
          background:
            'radial-gradient(ellipse at center, rgba(255, 255, 255, 0.52) 0%, rgba(216, 180, 254, 0.42) 32%, rgba(59, 130, 246, 0.34) 60%, transparent 82%)',
        }}
      />

      {/* Live Flowing Specular Light Shimmer Across the Horizon */}
      <svg
        ref={refs.horizonWaveRef}
        className={`absolute left-0 right-0 top-[50%] -translate-y-1/2 w-full h-36 will-change-transform ${
          isReduced ? '' : 'animate-ocean-swell'
        }`}
        style={{ opacity: isReduced ? 0.22 : 0.42 }}
        viewBox="0 0 1200 140"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="pfHorizonFlow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(192,132,252,0)" />
            <stop offset="35%" stopColor="rgba(240,171,252,0.65)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.9)" />
            <stop offset="65%" stopColor="rgba(96,165,250,0.65)" />
            <stop offset="100%" stopColor="rgba(59,130,246,0)" />
          </linearGradient>
        </defs>
        <path
          d="M0 72 Q300 48 600 72 T1200 72"
          fill="none"
          stroke="url(#pfHorizonFlow)"
          strokeWidth="1.7"
        />
        <path
          d="M0 84 Q340 104 680 80 T1200 84"
          fill="none"
          stroke="url(#pfHorizonFlow)"
          strokeWidth="1.15"
          strokeOpacity="0.65"
        />
      </svg>

      {/* Interactive Cursor Ambient Spotlight */}
      <div ref={refs.auraRef} className="absolute inset-0 transition-opacity duration-300" />
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterApp,
  onEnterGuest,
  onOpenPairingPayload,
}) => {
  const { currentUser, usersList, lockApp, logout, updateSettings } = useAuth();
  const { summary, wallets, transactions, savingsGoals } = useFinance();
  const isReduced = useReducedMotion();

  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [centerMode, setCenterMode] = useState<'card' | 'auth'>('card');
  const [authTab, setAuthTab] = useState<'signup' | 'login'>('signup');
  const [openPairInAuth, setOpenPairInAuth] = useState(false);
  const [pendingTargetTab, setPendingTargetTab] = useState<NavigationTab>('dashboard');
  const [preselectedUserId, setPreselectedUserId] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isShowcaseRevealed, setIsShowcaseRevealed] = useState<boolean>(() => isReduced);
  const [isHeroInteractive, setIsHeroInteractive] = useState<boolean>(() => !isReduced);

  // Scroll-scrubbed & mouse-parallax DOM refs (60fps zero-re-render choreography)
  const scrollStageRef = useRef<HTMLDivElement>(null);
  const topArcRef = useRef<HTMLDivElement>(null);
  const bottomArcRef = useRef<HTMLDivElement>(null);
  const bloomRef = useRef<HTMLDivElement>(null);
  const horizonWaveRef = useRef<SVGSVGElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);

  const heroStageRef = useRef<HTMLDivElement>(null);
  const scrollCueRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const showcaseStageRef = useRef<HTMLDivElement>(null);
  const leftWingRef = useRef<HTMLDivElement>(null);
  const centerStageRef = useRef<HTMLDivElement>(null);
  const rightWingRef = useRef<HTMLDivElement>(null);
  const dockStageRef = useRef<HTMLDivElement>(null);

  // 3D Mouse-Tracking Tilt state refs on Hero Balance Card
  const heroCardRef = useRef<HTMLDivElement>(null);
  const cardGlareRef = useRef<HTMLDivElement>(null);

  const scrollToShowcase = useCallback(() => {
    if (!scrollStageRef.current) return;
    const stageTop = scrollStageRef.current.offsetTop;
    const runway = Math.max(0, scrollStageRef.current.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: stageTop + runway,
      behavior: isReduced ? 'auto' : 'smooth',
    });
  }, [isReduced]);

  const scrollToTop = useCallback(() => {
    window.scrollTo({
      top: 0,
      behavior: isReduced ? 'auto' : 'smooth',
    });
  }, [isReduced]);

  useEffect(() => {
    const sync = () => setSoundOn(isSoundEnabled());
    window.addEventListener('pf-sound-changed', sync);
    return () => window.removeEventListener('pf-sound-changed', sync);
  }, []);

  // Combined 60fps scroll choreography (merged -> unmerged arcs) + cursor parallax
  useEffect(() => {
    if (isReduced) {
      setIsShowcaseRevealed(true);
      setIsHeroInteractive(false);
      return;
    }

    let rafId = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let currMouseX = 0;
    let currMouseY = 0;
    let cursorPctX = 50;
    let cursorPctY = 52;

    let targetScroll = 0;
    let currScroll = 0;
    let lastRevealed = false;
    let lastHeroActive = true;
    let lastRawScroll = 0;
    let scrollDir = 1;
    let isTouchOrPointerActive = false;
    let snapTimer: ReturnType<typeof setTimeout> | null = null;

    const computeTargetScroll = () => {
      if (!scrollStageRef.current) return 0;
      const rect = scrollStageRef.current.getBoundingClientRect();
      const runway = Math.max(1, scrollStageRef.current.offsetHeight - window.innerHeight);
      return clamp01(-rect.top / runway);
    };

    targetScroll = computeTargetScroll();
    currScroll = targetScroll;
    lastRawScroll = targetScroll;

    const scheduleSnapAssist = () => {
      if (snapTimer) clearTimeout(snapTimer);
      snapTimer = setTimeout(() => {
        if (isTouchOrPointerActive || !scrollStageRef.current) return;
        const settledP = computeTargetScroll();
        // Snap Assist: avoid stalling halfway on stepped mouse wheels / quick swipes
        if (settledP > 0.1 && settledP < 0.88) {
          const threshold = scrollDir >= 0 ? 0.34 : 0.62;
          const runway = Math.max(0, scrollStageRef.current.offsetHeight - window.innerHeight);
          const destY = settledP >= threshold ? scrollStageRef.current.offsetTop + runway : 0;
          window.scrollTo({ top: destY, behavior: 'smooth' });
        }
      }, 260);
    };

    const handleScroll = () => {
      const next = computeTargetScroll();
      if (Math.abs(next - lastRawScroll) > 0.002) {
        scrollDir = next > lastRawScroll ? 1 : -1;
        lastRawScroll = next;
      }
      targetScroll = next;
      scheduleSnapAssist();
    };

    const handlePointerDown = () => {
      isTouchOrPointerActive = true;
      if (snapTimer) clearTimeout(snapTimer);
    };

    const handlePointerUp = () => {
      isTouchOrPointerActive = false;
      scheduleSnapAssist();
    };

    const handleMove = (e: MouseEvent) => {
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
      cursorPctX = (e.clientX / window.innerWidth) * 100;
      cursorPctY = (e.clientY / window.innerHeight) * 100;
    };

    const animate = () => {
      currMouseX += (targetMouseX - currMouseX) * 0.08;
      currMouseY += (targetMouseY - currMouseY) * 0.08;
      currScroll += (targetScroll - currScroll) * 0.14;

      const p = currScroll;
      const heroOut = smoothstep(0.02, 0.4, p);
      const unmerge = smoothstep(0.04, 0.88, p);
      const showcaseIn = smoothstep(0.2, 0.52, p);
      // Center-First Card-Deal cadence: Center emerges first -> wings fan out from behind -> dock locks in
      const centerIn = smoothstep(0.24, 0.64, p);
      const leftWingIn = smoothstep(0.46, 0.9, p);
      const rightWingIn = smoothstep(0.5, 0.94, p);
      const dockIn = smoothstep(0.64, 1.0, p);
      const isDesktopLayout = window.innerWidth >= 1024;

      // 1. Two Half-Circles: merged overlapping (+11vh / -11vh) -> cleanly unmerged (-23vh / +23vh)
      const topYvh = 11 - 34 * unmerge;
      const bottomYvh = -11 + 34 * unmerge;
      const arcScale = 0.94 + 0.12 * unmerge;

      if (topArcRef.current) {
        topArcRef.current.style.transform = `translate3d(calc(-50% + ${(currMouseX * -12).toFixed(2)}px), calc(${topYvh.toFixed(2)}vh + ${(currMouseY * -8).toFixed(2)}px), 0) scale(${arcScale.toFixed(4)})`;
      }
      if (bottomArcRef.current) {
        bottomArcRef.current.style.transform = `translate3d(calc(-50% + ${(currMouseX * 14).toFixed(2)}px), calc(${bottomYvh.toFixed(2)}vh + ${(currMouseY * 10).toFixed(2)}px), 0) scale(${arcScale.toFixed(4)})`;
      }
      if (bloomRef.current) {
        const bloomOpacity = Math.max(0.16, 0.92 - unmerge * 0.72);
        const bloomScaleX = 1 + unmerge * 0.28;
        const bloomScaleY = 1 - unmerge * 0.34;
        bloomRef.current.style.opacity = bloomOpacity.toFixed(3);
        bloomRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${bloomScaleX.toFixed(3)}, ${bloomScaleY.toFixed(3)})`;
      }
      if (horizonWaveRef.current) {
        horizonWaveRef.current.style.opacity = (0.42 - unmerge * 0.18).toFixed(3);
      }
      if (auraRef.current) {
        auraRef.current.style.background = `radial-gradient(520px circle at ${cursorPctX.toFixed(1)}% ${cursorPctY.toFixed(1)}%, rgba(96, 165, 250, 0.14), rgba(192, 132, 252, 0.07) 42%, transparent 72%)`;
      }

      // 2. Hero Intro Stage (visible at p = 0 -> smoothly lifts & fades out by p = 0.40)
      if (heroStageRef.current) {
        heroStageRef.current.style.opacity = (1 - heroOut).toFixed(3);
        heroStageRef.current.style.transform = `translate3d(0, ${(-heroOut * 54).toFixed(1)}px, 0) scale(${(1 - heroOut * 0.06).toFixed(4)})`;
      }
      if (scrollCueRef.current) {
        scrollCueRef.current.style.opacity = (1 - smoothstep(0.02, 0.28, p)).toFixed(3);
        scrollCueRef.current.style.transform = `translate3d(0, ${(heroOut * 16).toFixed(1)}px, 0)`;
      }
      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${Math.max(0.06, p).toFixed(3)})`;
      }

      // 3. Center-First Card-Deal Choreography
      if (showcaseStageRef.current) {
        showcaseStageRef.current.style.opacity = showcaseIn.toFixed(3);
        showcaseStageRef.current.style.transform = `translate3d(0, ${((1 - showcaseIn) * 28).toFixed(1)}px, 0)`;
      }
      if (centerStageRef.current) {
        centerStageRef.current.style.opacity = centerIn.toFixed(3);
        centerStageRef.current.style.transform = `perspective(1000px) translate3d(0, ${((1 - centerIn) * 34).toFixed(1)}px, 0) scale(${(0.84 + centerIn * 0.16).toFixed(4)}) rotateX(${((1 - centerIn) * 9).toFixed(2)}deg)`;
        centerStageRef.current.style.filter =
          centerIn < 0.985 ? `blur(${((1 - centerIn) * 6).toFixed(2)}px)` : 'none';
      }
      if (leftWingRef.current) {
        leftWingRef.current.style.opacity = leftWingIn.toFixed(3);
        leftWingRef.current.style.transform = isDesktopLayout
          ? `translate3d(${((1 - leftWingIn) * 86).toFixed(1)}px, ${((1 - leftWingIn) * 10).toFixed(1)}px, 0) scale(${(0.86 + leftWingIn * 0.14).toFixed(4)}) rotate(${((1 - leftWingIn) * -3.5).toFixed(2)}deg)`
          : `translate3d(0, ${((1 - leftWingIn) * 28).toFixed(1)}px, 0) scale(${(0.92 + leftWingIn * 0.08).toFixed(4)})`;
      }
      if (rightWingRef.current) {
        rightWingRef.current.style.opacity = rightWingIn.toFixed(3);
        rightWingRef.current.style.transform = isDesktopLayout
          ? `translate3d(${((1 - rightWingIn) * -86).toFixed(1)}px, ${((1 - rightWingIn) * 10).toFixed(1)}px, 0) scale(${(0.86 + rightWingIn * 0.14).toFixed(4)}) rotate(${((1 - rightWingIn) * 3.5).toFixed(2)}deg)`
          : `translate3d(0, ${((1 - rightWingIn) * 32).toFixed(1)}px, 0) scale(${(0.92 + rightWingIn * 0.08).toFixed(4)})`;
      }
      if (dockStageRef.current) {
        dockStageRef.current.style.opacity = dockIn.toFixed(3);
        dockStageRef.current.style.transform = `translate3d(0, ${((1 - dockIn) * 24).toFixed(1)}px, 0)`;
      }

      // Thresholds with clean hysteresis for interactivity + synchronized rupee/chart/bar reveals
      if (!lastRevealed && p >= 0.44) {
        lastRevealed = true;
        setIsShowcaseRevealed(true);
      } else if (lastRevealed && p < 0.34) {
        lastRevealed = false;
        setIsShowcaseRevealed(false);
      }

      if (lastHeroActive && p >= 0.38) {
        lastHeroActive = false;
        setIsHeroInteractive(false);
      } else if (!lastHeroActive && p < 0.3) {
        lastHeroActive = true;
        setIsHeroInteractive(true);
      }

      rafId = requestAnimationFrame(animate);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('touchend', handlePointerUp, { passive: true });
    window.addEventListener('touchcancel', handlePointerUp, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      if (snapTimer) clearTimeout(snapTimer);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('touchend', handlePointerUp);
      window.removeEventListener('touchcancel', handlePointerUp);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isReduced]);

  const handleCardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isReduced || !heroCardRef.current) return;
    const rect = heroCardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;

    const rotateX = Math.max(-7, Math.min(7, ((y - cy) / cy) * -6.5));
    const rotateY = Math.max(-8, Math.min(8, ((x - cx) / cx) * 7.5));

    heroCardRef.current.style.transform = `perspective(950px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translate3d(0, -3px, 8px)`;
    if (cardGlareRef.current) {
      cardGlareRef.current.style.opacity = '1';
      cardGlareRef.current.style.background = `radial-gradient(240px circle at ${x.toFixed(0)}px ${y.toFixed(0)}px, rgba(219, 234, 254, 0.24), rgba(216, 180, 254, 0.1) 46%, transparent 74%)`;
    }
  };

  const handleCardMouseLeave = () => {
    if (!heroCardRef.current) return;
    heroCardRef.current.style.transform =
      'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
    if (cardGlareRef.current) {
      cardGlareRef.current.style.opacity = '0';
    }
  };

  const currentMonthLabel = useMemo(
    () => new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    []
  );

  // Live metrics only when authenticated; never render fake numbers or balances to unauthenticated visitors
  const preview = useMemo(() => {
    if (!currentUser) {
      return null;
    }

    const activeWallets = wallets.filter((w) => !w.isDeleted && !w.isArchived);
    const totalBalancePaise =
      summary.availableSavingsPaise + summary.totalInvestmentsPaise + summary.reservedSavingsPaise;
    const cashAndReserved = summary.availableSavingsPaise + summary.reservedSavingsPaise;
    const totalAsset = Math.max(1, cashAndReserved + summary.totalInvestmentsPaise);
    const cashPct = Math.round((cashAndReserved / totalAsset) * 100);
    const investPct = Math.max(0, 100 - cashPct);

    const activeGoals = savingsGoals.filter((g) => !g.isDeleted && g.status === 'in_progress');
    const goalSaved = activeGoals.reduce((acc, g) => acc + g.currentSavedPaise, 0);
    const goalTarget = activeGoals.reduce((acc, g) => acc + g.targetAmountPaise, 0);
    const goalPct = goalTarget > 0 ? Math.min(100, Math.round((goalSaved / goalTarget) * 100)) : 0;

    const savingsRate =
      summary.monthlyIncomePaise > 0
        ? Math.round(
            ((summary.monthlyIncomePaise - summary.monthlyExpensesPaise) /
              summary.monthlyIncomePaise) *
              1000
          ) / 10
        : 0;

    return {
      isLive: true,
      userLabel: (currentUser.displayName || currentUser.username || 'Account').toUpperCase(),
      walletsCount: activeWallets.length,
      totalBalancePaise,
      incomePaise: summary.monthlyIncomePaise,
      expensePaise: summary.monthlyExpensesPaise,
      goalSavedPaise: goalSaved,
      goalTargetPaise: goalTarget,
      goalTitle: activeGoals[0]?.name || 'Savings Target',
      goalPct,
      cashPaise: cashAndReserved,
      investedPaise: summary.totalInvestmentsPaise,
      cashPct,
      investPct,
      trendLabel: `${savingsRate >= 0 ? '+' : ''}${savingsRate}% saved`,
    };
  }, [currentUser, summary, wallets, savingsGoals]);

  const animatedBalancePaise = useAnimatedPaise(
    preview?.totalBalancePaise ?? 0,
    Boolean(preview) && isShowcaseRevealed,
    isReduced
  );

  const sparkPath = useMemo(() => {
    if (!currentUser) {
      return '';
    }
    const pts: number[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      let total = 0;
      for (const tx of transactions) {
        if (
          !tx.isDeleted &&
          tx.date?.startsWith(ym) &&
          (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge')
        ) {
          total += tx.amountPaise;
        }
      }
      pts.push(total);
    }
    const maxV = Math.max(1, ...pts);
    return pts
      .map((v, i) => {
        const x = 4 + i * 21;
        const y = 26 - Math.round((v / maxV) * 20);
        return `${i === 0 ? 'M' : 'L'}${x} ${y}`;
      })
      .join(' ');
  }, [currentUser, transactions]);

  const handleNavigateTarget = (
    tab: NavigationTab,
    label?: string,
    settingsSection?: 'offline'
  ) => {
    playOceanEnterSound();
    if (currentUser) {
      onEnterApp(tab, settingsSection);
      return;
    }

    setPendingTargetTab(tab);
    if (settingsSection === 'offline') {
      setOpenPairInAuth(true);
      setAuthTab('login');
      setAuthNotice('Paste your PF2 pairing code below to connect this device.');
    } else {
      setOpenPairInAuth(false);
      setAuthTab(usersList.length > 0 ? 'login' : 'signup');
      setAuthNotice(
        label
          ? `Sign up or log in to open ${label} — your financial data stays private and syncs across devices.`
          : 'Sign up or log in to save and sync your data across all devices.'
      );
    }
    setCenterMode('auth');
    scrollToShowcase();
  };

  const navItems: {
    label: string;
    tab?: NavigationTab;
    settingsSection?: 'offline';
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }[] = [
    { label: 'Overview', icon: NavDashboardIcon, tint: 'text-sky-400' },
    { label: 'Income', tab: 'income', icon: NavIncomeIcon, tint: 'text-emerald-400' },
    { label: 'Expenses', tab: 'expense', icon: NavExpenseIcon, tint: 'text-rose-400' },
    { label: 'Wallets', tab: 'wallets', icon: NavWalletIcon, tint: 'text-indigo-300' },
    { label: 'Investments', tab: 'investments', icon: NavInvestIcon, tint: 'text-amber-300' },
    { label: 'Analytics', tab: 'reports', icon: NavAnalyticsIcon, tint: 'text-cyan-300' },
    { label: 'Calendar', tab: 'calendar', icon: NavCalendarIcon, tint: 'text-pink-300' },
    { label: 'Pair', tab: 'settings', settingsSection: 'offline', icon: NavPairIcon, tint: 'text-sky-300' },
  ];

  return (
    <div
      ref={scrollStageRef}
      className={`relative w-full overflow-x-clip text-slate-100 bg-[#000000] ${
        isReduced ? 'min-h-[100dvh]' : 'min-h-[195dvh]'
      }`}
    >
      <EclipseHorizonBackdrop
        isReduced={isReduced}
        refs={{ topArcRef, bottomArcRef, bloomRef, horizonWaveRef, auraRef }}
      />

      {/* Sticky Viewport Stage: holds Navbar + Cross-fading Merged Hero & Unmerged Bento */}
      <div className="sticky top-0 z-10 h-[100dvh] w-full overflow-hidden flex flex-col justify-between">
        {/* ─── Apple Developer Frosted Navbar with Custom Two-Tone Icons ──────── */}
        <header className="relative z-30 w-full bg-[#000000]/75 backdrop-blur-2xl border-b border-white/[0.08] flex-shrink-0">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 h-13 flex items-center justify-between gap-3">
            {/* Brand */}
            <button
              type="button"
              onClick={scrollToTop}
              className="flex items-center gap-2.5 min-w-0 text-left group"
            >
              <IsoAppLogo size={26} className="flex-shrink-0" />
              <div className="min-w-0 leading-none">
                <span className="text-sm font-semibold tracking-tight text-white block truncate group-hover:text-sky-200 transition-colors">
                  Personal Finance
                </span>
              </div>
            </button>

            {/* Center Icon Navigation Bar */}
            <nav
              aria-label="Landing Navigation"
              className="hidden lg:flex items-center gap-0.5 rounded-full bg-white/[0.05] border border-white/[0.09] px-1.5 py-1"
            >
              {navItems.map((item, idx) => {
                const Icon = item.icon;
                const isHome = idx === 0;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      if (isHome) {
                        setCenterMode('card');
                        setAuthNotice(null);
                        scrollToShowcase();
                      } else if (item.tab) {
                        handleNavigateTarget(item.tab, item.label, item.settingsSection);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-all ${
                      isHome
                        ? 'bg-white/[0.14] text-white font-semibold shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${item.tint}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !soundOn;
                  setSoundEnabled(next);
                  if (currentUser) {
                    void updateSettings({ soundEnabled: next });
                  }
                  if (next) {
                    playConfirmationSound();
                  }
                }}
                title={soundOn ? 'Mute UI sounds' : 'Enable UI sounds'}
                aria-label={soundOn ? 'Mute UI sounds' : 'Enable UI sounds'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.1] text-slate-300 hover:text-white transition-colors"
              >
                {soundOn ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 opacity-65" />
                )}
              </button>

              {!currentUser && centerMode === 'auth' ? (
                <button
                  type="button"
                  onClick={() => {
                    setCenterMode('card');
                    setAuthNotice(null);
                    scrollToShowcase();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/[0.15] text-white text-xs font-semibold transition-all"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{currentUser ? 'Show Live Card' : 'Show Features'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (currentUser) {
                      handleNavigateTarget('dashboard', 'Dashboard');
                    } else {
                      setOpenPairInAuth(false);
                      setAuthTab('signup');
                      setAuthNotice('Create a free encrypted account or switch to Log In.');
                      setCenterMode('auth');
                      scrollToShowcase();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold shadow-md shadow-[#0071E3]/30 transition-all active:scale-95"
                >
                  <span>{currentUser ? 'Open Dashboard' : 'Sign Up / Log In'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Mobile & Tablet Horizontal Icon Navigation Strip */}
          <div className="lg:hidden border-t border-white/[0.06] px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {navItems.slice(1).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    if (item.tab) {
                      handleNavigateTarget(item.tab, item.label, item.settingsSection);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.09] text-[11px] font-medium text-slate-200 whitespace-nowrap flex-shrink-0 active:scale-95"
                >
                  <Icon className={`w-3.5 h-3.5 ${item.tint}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* ─── Dual-Layer Interactive Stage ────────────────────────────────────── */}
        <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-center min-h-0">
          {/* LAYER A — INITIAL MERGED-HORIZON HERO (shown cleanly at start, hides on scroll) */}
          {!isReduced && (
            <div
              ref={heroStageRef}
              aria-hidden={!isHeroInteractive}
              className={`absolute inset-y-0 inset-x-3 sm:inset-x-6 flex flex-col items-center justify-center text-center will-change-transform z-20 ${
                isHeroInteractive ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
              style={{ opacity: 1 }}
            >
              {/* Crisp high-contrast backdrop shield so quote never blends into the bright eclipse horizon glow */}
              <div className="w-full max-w-2xl mx-auto px-5 py-6 sm:px-9 sm:py-8 rounded-[28px] bg-[#040712]/80 backdrop-blur-xl border border-white/[0.15] shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] border border-white/[0.16] text-[11px] font-semibold text-sky-200 mb-4">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-pulse" />
                  <span>Encrypted Multi-Device Personal Finance</span>
                </div>

                <h1 className="text-3xl min-[380px]:text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-[-0.025em] leading-[1.08] max-w-2xl mx-auto [text-shadow:0_2px_20px_rgba(0,0,0,0.92)]">
                  <span
                    className="animate-wipe-reveal block text-white"
                    style={{ animationDelay: '120ms' }}
                  >
                    Take control of
                  </span>
                  <span
                    className="animate-wipe-reveal block text-[#93C5FD] mt-1 pb-1"
                    style={{ animationDelay: '340ms' }}
                  >
                    your finances
                  </span>
                </h1>

                <p
                  className="animate-fade-up text-xs sm:text-base text-slate-200 max-w-lg mx-auto leading-relaxed mt-3 font-medium"
                  style={{ animationDelay: '520ms', animationFillMode: 'both' }}
                >
                  Track income, expenses, wallets, investments, and savings goals in one private workspace — synchronized cleanly across your devices.
                </p>

                <div
                  className="animate-fade-up flex flex-wrap items-center justify-center gap-2.5 pt-5"
                  style={{ animationDelay: '640ms', animationFillMode: 'both' }}
                >
                  <button
                    type="button"
                    onClick={scrollToShowcase}
                    className="group inline-flex items-center gap-2.5 pl-4 pr-2 py-2.5 min-h-[44px] rounded-full bg-[#0071E3] hover:bg-[#0077ED] border border-white/25 text-xs sm:text-sm font-semibold text-white shadow-[0_10px_30px_-8px_rgba(0,113,227,0.65)] transition-all active:scale-95"
                  >
                    <span>{currentUser ? 'Open Your Overview' : 'Get Started Free'}</span>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#070B19] transition-transform group-hover:translate-y-0.5">
                      <ArrowDown className="h-3.5 w-3.5 stroke-[2.4]" />
                    </span>
                  </button>

                  {!currentUser && onEnterGuest && (
                    <button
                      type="button"
                      onClick={() => {
                        playOceanEnterSound();
                        onEnterGuest('dashboard');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.2] text-xs font-semibold text-slate-100 transition-all active:scale-95"
                    >
                      <span>Explore as Guest</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Scroll Cue at bottom of initial stage */}
              <div
                ref={scrollCueRef}
                className="mt-6 sm:mt-10 flex flex-col items-center gap-2"
              >
                <button
                  type="button"
                  onClick={scrollToShowcase}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium text-slate-200 hover:text-white transition-colors bg-black/40 border border-white/10"
                >
                  <span>Scroll down to explore features &amp; sign up</span>
                  <ArrowDown className="h-3 w-3 animate-bounce" />
                </button>
                <div className="w-28 h-[2px] rounded-full bg-white/[0.12] overflow-hidden">
                  <div
                    ref={progressFillRef}
                    className="h-full w-full origin-left bg-gradient-to-r from-[#C084FC] to-[#60A5FA]"
                    style={{ transform: 'scaleX(0.06)' }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* LAYER B — UNMERGED HORIZON FINANCIAL BENTO (hidden at start, reveals as 2 half-circles separate) */}
          <div
            ref={showcaseStageRef}
            aria-hidden={!isShowcaseRevealed}
            className={`w-full max-h-[calc(100dvh-6.25rem)] overflow-y-auto no-scrollbar py-2 flex flex-col will-change-transform ${
              isShowcaseRevealed ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            style={{
              opacity: isReduced ? 1 : 0,
              transform: isReduced ? 'none' : 'translate3d(0, 42px, 0) scale(0.9)',
            }}
          >
            {/* ─── Symmetrical 3-Column Floating Stage (Receding Wings + Focal Center) ── */}
            <section
              aria-label="Interactive showcase and quick unlock"
              className="my-auto grid grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3.5 lg:gap-4 items-center max-w-5xl w-full mx-auto"
            >
              {/* LEFT WING: Live user widgets when signed in, or clean non-dummy feature cards before sign-up */}
              <div
                ref={leftWingRef}
                className="relative z-10 col-span-2 grid grid-cols-2 lg:grid-cols-1 gap-2.5 lg:space-y-3 lg:gap-0 order-2 lg:order-1 lg:col-span-3 will-change-transform"
              >
                {preview ? (
                  <>
                    {/* Live Expenses Report */}
                    <div
                      role="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('expense', 'Expenses')}
                      onKeyDown={(e) => e.key === 'Enter' && handleNavigateTarget('expense', 'Expenses')}
                      className="ocean-glossy-matte rounded-2xl p-3 sm:p-3.5 opacity-95 hover:opacity-100 cursor-pointer transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-semibold text-slate-200">Expenses Report</span>
                        <NavExpenseIcon className="h-3.5 w-3.5 text-rose-300" />
                      </div>
                      <div className="pf-amount text-sm sm:text-base font-bold text-white tabular-nums mt-1">
                        {formatCurrency(preview.expensePaise, { showPaise: false })}
                      </div>
                      <svg viewBox="0 0 116 30" className="h-5 sm:h-6 w-full mt-1" fill="none">
                        <path
                          d={sparkPath}
                          pathLength={1}
                          stroke="#93C5FD"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={1}
                          strokeDashoffset={isShowcaseRevealed ? 0 : 1}
                          style={{
                            transition: isReduced
                              ? 'none'
                              : 'stroke-dashoffset 1150ms cubic-bezier(0.16, 1, 0.3, 1) 140ms',
                          }}
                        />
                      </svg>
                    </div>

                    {/* Live Saving Goals Card */}
                    <div
                      role="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('savings_goals', 'Savings Goals')}
                      onKeyDown={(e) =>
                        e.key === 'Enter' && handleNavigateTarget('savings_goals', 'Savings Goals')
                      }
                      className="ocean-glossy-matte rounded-2xl p-3 sm:p-3.5 opacity-95 hover:opacity-100 cursor-pointer transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-semibold text-slate-200">Saving Budget</span>
                        <span className="text-[10.5px] font-bold text-sky-300 tabular-nums">
                          {preview.goalPct}%
                        </span>
                      </div>
                      <div className="pf-amount text-sm sm:text-base font-bold text-white tabular-nums mt-1">
                        {formatCurrency(preview.goalSavedPaise, { showPaise: false })}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.1] mt-2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#C084FC]"
                          style={{
                            width: isShowcaseRevealed
                              ? `${Math.min(100, Math.max(8, preview.goalPct))}%`
                              : '0%',
                            transition: isReduced
                              ? 'none'
                              : 'width 1150ms cubic-bezier(0.16, 1, 0.3, 1) 180ms',
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1.5">
                        <span className="truncate">{preview.goalTitle}</span>
                        <span>{currentMonthLabel.split(' ')[0]}</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Feature Highlight 1: Zero dummy figures */}
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('expense', 'Income & Expense Tracking')}
                      className="ocean-glossy-matte rounded-2xl p-3.5 text-left opacity-95 hover:opacity-100 transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">Cashflow &amp; QuickSheet</span>
                        <NavExpenseIcon className="h-4 w-4 text-rose-300" />
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mt-1.5">
                        Record income &amp; expenses in seconds with math keypad, categories, and audit history.
                      </p>
                    </button>

                    {/* Feature Highlight 2: Zero dummy figures */}
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('savings_goals', 'Savings Goals & Budgets')}
                      className="ocean-glossy-matte rounded-2xl p-3.5 text-left opacity-95 hover:opacity-100 transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">Budgets &amp; Savings Goals</span>
                        <NavAnalyticsIcon className="h-4 w-4 text-sky-300" />
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mt-1.5">
                        Track category spending caps, recurring EMIs, and goal milestones privately.
                      </p>
                    </button>
                  </>
                )}
              </div>

              {/* CENTER FOCAL STAGE: Live Balance Card (signed in), Clean Onboarding CTA (guest), or Sign Up / Log In Auth */}
              <div
                ref={centerStageRef}
                className="relative z-20 col-span-2 order-1 lg:order-2 lg:col-span-6 w-full max-w-[440px] mx-auto will-change-transform"
              >
                {centerMode === 'auth' && !currentUser ? (
                  <div>
                    {authNotice && (
                      <div className="mb-2 px-3.5 py-1.5 rounded-xl bg-[#0071E3]/25 border border-[#60A5FA]/40 text-[11px] font-medium text-sky-100 text-center">
                        {authNotice}
                      </div>
                    )}
                    <AuthScreen
                      embedded={true}
                      initialShowPair={openPairInAuth}
                      initialMode={authTab}
                      onEnterGuest={
                        onEnterGuest
                          ? () => {
                              playOceanEnterSound();
                              onEnterGuest(pendingTargetTab);
                            }
                          : undefined
                      }
                      onOpenPairingPayload={onOpenPairingPayload}
                      onAuthSuccess={() => {
                        playOceanEnterSound();
                        onEnterApp(pendingTargetTab || 'dashboard');
                      }}
                    />
                  </div>
                ) : preview ? (
                  /* Authenticated User Live Balance Card */
                  <div
                    ref={heroCardRef}
                    onMouseMove={handleCardMouseMove}
                    onMouseLeave={handleCardMouseLeave}
                    className={`tilt-card relative rounded-[24px] p-4 sm:p-5 overflow-hidden border border-white/25 shadow-[0_28px_60px_-14px_rgba(37,99,235,0.58),0_-10px_40px_-12px_rgba(217,70,239,0.34),inset_0_1px_0_rgba(255,255,255,0.34)] ${
                      isReduced ? '' : 'animate-float-gentle'
                    }`}
                    style={{
                      background:
                        'linear-gradient(155deg, rgba(10, 14, 28, 0.78) 0%, rgba(22, 33, 74, 0.66) 48%, rgba(44, 41, 114, 0.62) 100%)',
                      backdropFilter: 'saturate(180%) blur(24px)',
                      WebkitBackdropFilter: 'saturate(180%) blur(24px)',
                    }}
                  >
                    <div
                      ref={cardGlareRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/50 to-transparent"
                    />

                    <div className="relative z-10 space-y-3.5 sm:space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-slate-200">Total Balance</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.1] border border-white/15 text-[10px] font-semibold text-sky-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-pulse" />
                            {preview.userLabel}
                          </span>
                        </div>

                        <button
                          type="button"
                          tabIndex={isShowcaseRevealed ? 0 : -1}
                          onClick={() => handleNavigateTarget('dashboard', 'Dashboard')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.12] hover:bg-white/[0.2] border border-white/20 text-[10.5px] font-semibold text-white transition-colors"
                        >
                          <span>Dashboard</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="pf-amount text-2xl sm:text-[36px] font-extrabold tracking-tight text-white leading-none tabular-nums">
                          {formatCurrency(animatedBalancePaise)}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                        <div
                          role="button"
                          tabIndex={isShowcaseRevealed ? 0 : -1}
                          onClick={() => handleNavigateTarget('income', 'Income')}
                          onKeyDown={(e) => e.key === 'Enter' && handleNavigateTarget('income', 'Income')}
                          className="rounded-2xl bg-[#070B18]/65 hover:bg-[#0F1733]/80 border border-white/[0.14] px-3 py-2 sm:px-3.5 sm:py-2.5 cursor-pointer transition-all"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-medium text-slate-300">Income</span>
                            <NavIncomeIcon className="w-3.5 h-3.5 text-emerald-300" />
                          </div>
                          <span className="pf-amount block text-xs sm:text-base font-bold text-white tabular-nums mt-0.5">
                            {formatCurrency(preview.incomePaise)}
                          </span>
                        </div>

                        <div
                          role="button"
                          tabIndex={isShowcaseRevealed ? 0 : -1}
                          onClick={() => handleNavigateTarget('expense', 'Expenses')}
                          onKeyDown={(e) =>
                            e.key === 'Enter' && handleNavigateTarget('expense', 'Expenses')
                          }
                          className="rounded-2xl bg-[#070B18]/65 hover:bg-[#0F1733]/80 border border-white/[0.14] px-3 py-2 sm:px-3.5 sm:py-2.5 cursor-pointer transition-all"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-medium text-slate-300">Expense</span>
                            <NavExpenseIcon className="w-3.5 h-3.5 text-rose-300" />
                          </div>
                          <span className="pf-amount block text-xs sm:text-base font-bold text-white tabular-nums mt-0.5">
                            {formatCurrency(preview.expensePaise)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Clean Onboarding Call-To-Action Card for New Visitors (Zero Dummy Financial Data) */
                  <div
                    ref={heroCardRef}
                    onMouseMove={handleCardMouseMove}
                    onMouseLeave={handleCardMouseLeave}
                    className="tilt-card relative rounded-[24px] p-5 sm:p-6 overflow-hidden border border-white/25 shadow-[0_28px_60px_-14px_rgba(37,99,235,0.58),inset_0_1px_0_rgba(255,255,255,0.3)]"
                    style={{
                      background:
                        'linear-gradient(155deg, rgba(8, 12, 26, 0.9) 0%, rgba(18, 28, 66, 0.85) 55%, rgba(28, 30, 82, 0.85) 100%)',
                      backdropFilter: 'saturate(180%) blur(24px)',
                      WebkitBackdropFilter: 'saturate(180%) blur(24px)',
                    }}
                  >
                    <div
                      ref={cardGlareRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
                    />
                    <div className="relative z-10 space-y-4 text-center sm:text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10.5px] font-bold text-emerald-300">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Start Your Private Ledger
                        </span>
                        <span className="text-[10.5px] font-semibold text-sky-200">
                          Zero Dummy Numbers
                        </span>
                      </div>

                      <div>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                          Your finances, synced safely across devices
                        </h2>
                        <p className="text-xs text-slate-300 leading-relaxed mt-1.5">
                          Sign up with your email to save wallets, income, expenses, budgets, and sound preferences across every phone and laptop.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                        <button
                          type="button"
                          tabIndex={isShowcaseRevealed ? 0 : -1}
                          onClick={() => {
                            setOpenPairInAuth(false);
                            setAuthTab('signup');
                            setAuthNotice('Sign up with your email to save & sync across devices.');
                            setCenterMode('auth');
                          }}
                          className="flex-1 py-2.5 px-4 min-h-[44px] rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-bold shadow-md shadow-[#0071E3]/35 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                        >
                          <UserPlus className="w-4 h-4" />
                          <span>Sign Up / Get Started</span>
                        </button>
                        <button
                          type="button"
                          tabIndex={isShowcaseRevealed ? 0 : -1}
                          onClick={() => {
                            setOpenPairInAuth(false);
                            setAuthTab('login');
                            setAuthNotice('Welcome back! Log in with your email to access your synced data.');
                            setCenterMode('auth');
                          }}
                          className="py-2.5 px-4 min-h-[44px] rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-sky-300" />
                          <span>Log In</span>
                        </button>
                      </div>

                      {onEnterGuest && (
                        <button
                          type="button"
                          tabIndex={isShowcaseRevealed ? 0 : -1}
                          onClick={() => {
                            playOceanEnterSound();
                            onEnterGuest('dashboard');
                          }}
                          className="w-full py-2 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors underline underline-offset-4"
                        >
                          Or explore locally as Guest (upgrade to an account anytime)
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT WING: Live Portfolio & Wallets when signed in, or capability overview before sign-up */}
              <div
                ref={rightWingRef}
                className="relative z-10 col-span-2 grid grid-cols-2 lg:grid-cols-1 gap-2.5 lg:space-y-3 lg:gap-0 order-3 lg:col-span-3 will-change-transform"
              >
                {preview ? (
                  <>
                    {/* Live Allocation Card */}
                    <div
                      role="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('investments', 'Investments')}
                      onKeyDown={(e) =>
                        e.key === 'Enter' && handleNavigateTarget('investments', 'Investments')
                      }
                      className="ocean-glossy-matte rounded-2xl p-3 sm:p-3.5 opacity-95 hover:opacity-100 cursor-pointer transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-semibold text-slate-200">Asset Allocation</span>
                        <NavInvestIcon className="h-3.5 w-3.5 text-amber-300" />
                      </div>
                      <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-white tabular-nums mt-1.5">
                        <span>Wallets {preview.cashPct}%</span>
                        <span>Invest {preview.investPct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.08] mt-2 overflow-hidden flex gap-0.5">
                        <div
                          className="h-full bg-[#60A5FA]"
                          style={{
                            width: isShowcaseRevealed ? `${preview.cashPct}%` : '0%',
                            transition: isReduced
                              ? 'none'
                              : 'width 1150ms cubic-bezier(0.16, 1, 0.3, 1) 200ms',
                          }}
                        />
                        <div
                          className="h-full bg-[#C084FC]"
                          style={{
                            width: isShowcaseRevealed ? `${preview.investPct}%` : '0%',
                            transition: isReduced
                              ? 'none'
                              : 'width 1150ms cubic-bezier(0.16, 1, 0.3, 1) 260ms',
                          }}
                        />
                      </div>
                      <p className="pf-amount text-[9.5px] sm:text-[10px] text-slate-400 truncate mt-1.5 tabular-nums">
                        {formatCurrency(preview.cashPaise, { showPaise: false })} liquid •{' '}
                        {formatCurrency(preview.investedPaise, { showPaise: false })} inv
                      </p>
                    </div>

                    {/* Live Wallets Card */}
                    <div
                      role="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('wallets', 'Wallets')}
                      onKeyDown={(e) => e.key === 'Enter' && handleNavigateTarget('wallets', 'Wallets')}
                      className="ocean-glossy-matte rounded-2xl p-3 sm:p-3.5 opacity-95 hover:opacity-100 cursor-pointer transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10.5px] font-semibold text-slate-200">Your Wallets</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#3B82F6]/20 border border-[#60A5FA]/30 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-200">
                          Synced
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 flex-shrink-0 items-center justify-center rounded-xl bg-white/[0.08] border border-white/[0.1] text-sky-300">
                          <NavWalletIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[11px] sm:text-xs font-bold text-white truncate">
                            {preview.walletsCount} Active Wallets
                          </p>
                          <p className="text-[9.5px] sm:text-[10px] text-slate-400 truncate">
                            Real balance summary
                          </p>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Feature Highlight 3: Investments */}
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('investments', 'Investment Tracking')}
                      className="ocean-glossy-matte rounded-2xl p-3.5 text-left opacity-95 hover:opacity-100 transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">Investments &amp; Net Worth</span>
                        <NavInvestIcon className="h-4 w-4 text-amber-300" />
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mt-1.5">
                        Log stocks, mutual funds, and valuation updates with clean allocation breakdowns.
                      </p>
                    </button>

                    {/* Feature Highlight 4: Wallets & Cloud Sync */}
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('wallets', 'Wallets & Multi-Device Sync')}
                      className="ocean-glossy-matte rounded-2xl p-3.5 text-left opacity-95 hover:opacity-100 transition-all hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">Isolated Wallets &amp; Sync</span>
                        <NavWalletIcon className="h-4 w-4 text-indigo-300" />
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mt-1.5">
                        Separate bank, UPI &amp; cash wallets protected by per-user access controls.
                      </p>
                    </button>
                  </>
                )}
              </div>
            </section>

            {/* ─── Compact Combined Start / Session Dock Strip ─────────────────────── */}
            <div
              ref={dockStageRef}
              className="mt-3 sm:mt-4 max-w-4xl w-full mx-auto will-change-transform"
            >
              {!currentUser ? (
                <div className="ocean-glossy-matte rounded-2xl px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      Quick Start Vault:
                    </span>
                    {usersList.slice(0, 3).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        tabIndex={isShowcaseRevealed ? 0 : -1}
                        onClick={() => {
                          setOpenPairInAuth(false);
                          setAuthTab('login');
                          setAuthNotice(`Log in with ${u.email || u.displayName} to unlock your vault.`);
                          setCenterMode('auth');
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-[#0071E3]/30 border border-white/15 text-[11px] font-semibold text-white transition-colors"
                      >
                        <span className="w-4 h-4 rounded-full bg-[#0071E3] text-[9px] flex items-center justify-center font-bold">
                          {u.displayName?.[0]?.toUpperCase() || 'U'}
                        </span>
                        <span>{u.displayName || u.username}</span>
                      </button>
                    ))}
                    {usersList.length === 0 && (
                      <span className="text-[11px] text-slate-400">
                        On-device encrypted ledger ready
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => {
                        setOpenPairInAuth(false);
                        setAuthTab('signup');
                        setAuthNotice('Sign up to save and sync your ledger across devices.');
                        setCenterMode('auth');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[11px] font-semibold transition-colors"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Sign Up / Log In</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="ocean-glossy-matte rounded-2xl px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-7 h-7 bg-gradient-to-br from-[#2997FF] to-[#0051D5] text-white font-bold flex items-center justify-center text-xs flex-shrink-0"
                      style={{ borderRadius: '26%' }}
                    >
                      {currentUser.displayName?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-white truncate">
                        {currentUser.displayName || currentUser.username}
                      </span>
                      <span className="ml-2 text-[11px] text-emerald-300 font-semibold">
                        • Vault Unlocked
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={() => handleNavigateTarget('dashboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[11px] font-semibold transition-colors"
                    >
                      <span>Continue to Dashboard</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={lockApp}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-[11px] font-semibold text-slate-200"
                    >
                      <Lock className="w-3 h-3 text-amber-300" />
                      Lock
                    </button>
                    <button
                      type="button"
                      tabIndex={isShowcaseRevealed ? 0 : -1}
                      onClick={logout}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/[0.07] hover:bg-rose-500/20 border border-white/10 text-[11px] font-semibold text-slate-300 hover:text-rose-200"
                    >
                      <LogOut className="w-3 h-3" />
                      Switch
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Subtle Bottom Horizon Footer */}
        <footer className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 pb-3 pt-1 flex items-center justify-between text-[10.5px] text-slate-400/75 flex-shrink-0">
          <span>On-Device Encrypted Personal Finance</span>
          <div className="flex items-center gap-3">
            {isShowcaseRevealed && !isReduced && (
              <button
                type="button"
                onClick={scrollToTop}
                className="text-sky-300/90 hover:text-white font-medium transition-colors"
              >
                ↑ Merge Horizon
              </button>
            )}
            <span className="hidden sm:inline">Zero cloud tracking • LAN peer sync</span>
          </div>
        </footer>
      </div>
    </div>
  );
};
