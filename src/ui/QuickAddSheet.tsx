import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Delete, Sparkles, Plus, Equal, X, Calculator, ChevronDown } from 'lucide-react';
import { toPaise } from './format';
import { Portal, useBodyScrollLock } from './Portal';
import { playAmountEntrySound } from '../utils/soundEffects';

export type TxType = 'expense' | 'income';

export interface QuickAddDraft {
  type: TxType;
  amountPaise: number;
  categoryId: string;
  walletId: string;
  note: string;
  date?: string;
  paymentMethod?: string;
}

export interface QuickAddTemplate {
  id: string;
  label: string;
  amountPaise: number;
  categoryId: string;
  walletId?: string;
  type?: TxType;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (draft: QuickAddDraft) => void;
  categories: { id: string; name: string; icon?: ReactNode; type?: TxType }[];
  wallets: { id: string; name: string }[];
  /** Most recently used category ids, newest first. They are shown first. */
  recentCategoryIds?: string[];
  templates?: QuickAddTemplate[];
  defaultWalletId?: string;
  defaultPaymentMethod?: string;
  /** Pre-fill from the command palette ("250 tea") */
  initial?: { type?: TxType; amountPaise?: number; note?: string };
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];
const QUICK_AMOUNTS = [50, 100, 200, 500, 1000, 2000];
const PAYMENT_METHODS = ['POP UPI', 'Cash', 'GPay', 'PhonePe', 'Net Banking', 'Credit Card'];

function displayAmount(s: string): string {
  if (/[+\-*]/.test(s)) {
    return s;
  }
  const [w = '0', f] = s.split('.');
  const int = new Intl.NumberFormat('en-IN').format(parseInt(w || '0', 10));
  return f === undefined ? int : `${int}.${f}`;
}

export function evaluateMathExpression(expr: string): string {
  const sanitized = expr.replace(/[^0-9.+\-*]/g, '');
  if (!sanitized || sanitized.length > 128) return sanitized ? expr : '0';

  let pos = 0;
  const parseNumber = (): number => {
    const start = pos;
    let seenDot = false;
    while (pos < sanitized.length) {
      const ch = sanitized[pos];
      if (ch >= '0' && ch <= '9') {
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (pos === start || sanitized.slice(start, pos) === '.') return NaN;
    return Number(sanitized.slice(start, pos));
  };

  const parseFactor = (): number => {
    if (pos < sanitized.length && sanitized[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (pos < sanitized.length && sanitized[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    return parseNumber();
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (pos < sanitized.length && sanitized[pos] === '*') {
      pos++;
      val *= parseFactor();
    }
    return val;
  };

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < sanitized.length && (sanitized[pos] === '+' || sanitized[pos] === '-')) {
      const op = sanitized[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const result = parseExpr();
  if (pos === sanitized.length && typeof result === 'number' && Number.isFinite(result)) {
    const rounded = Math.round(result * 100) / 100;
    return rounded.toFixed(rounded % 1 === 0 ? 0 : 2);
  }
  return expr;
}

/** Bottom sheet on phones, centered dialog on desktop. Responsive QuickSheet. */
export function QuickAddSheet({
  open,
  onClose,
  onSubmit,
  categories,
  wallets,
  recentCategoryIds = [],
  templates = [],
  defaultWalletId,
  defaultPaymentMethod = 'POP UPI',
  initial,
}: Props) {
  const [type, setType] = useState<TxType>('expense');
  const [amount, setAmount] = useState('0');
  const [categoryId, setCategoryId] = useState('');
  const [walletId, setWalletId] = useState('');
  const [note, setNote] = useState('');
  const [dateMode, setDateMode] = useState<'today' | 'yesterday'>('today');
  const [paymentMethod, setPaymentMethod] = useState(defaultPaymentMethod);
  const [isNoteFocused, setIsNoteFocused] = useState(false);
  const [manualKeypadOverride, setManualKeypadOverride] = useState<boolean | null>(null);
  const [viewportMaxHeight, setViewportMaxHeight] = useState<number | null>(null);

  const noteInputRef = useRef<HTMLInputElement>(null);

  useBodyScrollLock(open);

  // Track mobile software keyboard height cleanly via visualViewport so sheet shrinks without overlapping
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setViewportMaxHeight(null);
      return;
    }
    const vv = window.visualViewport;
    if (!vv) return;

    const updateViewport = () => {
      // Reserve brief breathing room at top when keyboard opens on small phones
      const nextHeight = Math.max(300, Math.floor(vv.height - 16));
      setViewportMaxHeight(nextHeight);
    };

    updateViewport();
    vv.addEventListener('resize', updateViewport);
    vv.addEventListener('scroll', updateViewport);
    return () => {
      vv.removeEventListener('resize', updateViewport);
      vv.removeEventListener('scroll', updateViewport);
    };
  }, [open]);

  const sorted = useMemo(() => {
    const rank = (id: string) => {
      const i = recentCategoryIds.indexOf(id);
      return i === -1 ? 999 : i;
    };
    const filtered = categories.filter((c) => !c.type || c.type === type);
    return [...filtered].sort((a, b) => rank(a.id) - rank(b.id));
  }, [categories, recentCategoryIds, type]);

  useEffect(() => {
    if (!open) return;
    setType(initial?.type ?? 'expense');
    setAmount(initial?.amountPaise ? String(initial.amountPaise / 100) : '0');
    setNote(initial?.note ?? '');
    setCategoryId(sorted[0]?.id ?? '');
    setWalletId(defaultWalletId ?? wallets[0]?.id ?? '');
    setPaymentMethod(defaultPaymentMethod);
    setDateMode('today');
    setIsNoteFocused(false);
    setManualKeypadOverride(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep category selection valid if type or categories list updates
  useEffect(() => {
    if (!open || sorted.length === 0) return;
    if (!sorted.some((c) => c.id === categoryId)) {
      setCategoryId(sorted[0].id);
    }
  }, [open, sorted, categoryId]);

  const press = (k: string) => {
    const soundKind =
      k === 'clear'
        ? 'clear'
        : k === '+' || k === '-' || k === '*' || k === '=' || k === 'back' || k === '.'
        ? 'operator'
        : 'digit';
    playAmountEntrySound(soundKind, type);

    setAmount((a) => {
      if (k === 'back') {
        if (a.length <= 1) return '0';
        return a.slice(0, -1);
      }
      if (k === 'clear') return '0';
      if (k === '=') return evaluateMathExpression(a);
      if (k === '+' || k === '-' || k === '*') {
        if (/[+\-*]$/.test(a)) return a.slice(0, -1) + k;
        return a + k;
      }
      if (k === '.') {
        if (a.includes('.') && !/[+\-*]/.test(a)) return a;
        return a + '.';
      }
      if (!/^\d$/.test(k)) return a;

      if (a === '0') return k;
      return a + k;
    });
  };

  const handleQuickAddAmount = (addVal: number) => {
    playAmountEntrySound('digit', type);
    setAmount((prev) => {
      const currentNum = parseFloat(evaluateMathExpression(prev)) || 0;
      return String(currentNum + addVal);
    });
  };

  const finalAmountString = evaluateMathExpression(amount);
  const amountPaise = toPaise(finalAmountString);
  const canSave = amountPaise > 0 && !!categoryId && !!walletId;

  const getComputedDate = () => {
    const d = new Date();
    if (dateMode === 'yesterday') {
      d.setDate(d.getDate() - 1);
    }
    return d.toISOString().split('T')[0];
  };

  const submit = () => {
    if (!canSave) return;
    onSubmit({
      type,
      amountPaise,
      categoryId,
      walletId,
      note: note.trim(),
      date: getComputedDate(),
      paymentMethod,
    });
    onClose();
  };

  // Keyboard entry on desktop
  const pressRef = useRef(press);
  pressRef.current = press;
  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
      if (/^\d$/.test(e.key) || e.key === '.' || e.key === '+' || e.key === '-' || e.key === '*') {
        pressRef.current(e.key);
      } else if (e.key === 'Backspace') {
        pressRef.current('back');
      } else if (e.key === 'Enter' || e.key === '=') {
        if (amount.includes('+') || amount.includes('-') || amount.includes('*')) {
          pressRef.current('=');
        } else {
          submitRef.current();
        }
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose, amount]);

  if (!open) return null;

  // On compact mobile screens while typing note, auto-collapse keypad unless user expanded it
  const isKeypadVisible =
    manualKeypadOverride !== null ? manualKeypadOverride : !isNoteFocused;

  return (
    <Portal>
      <div
        className="fixed inset-0 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-md animate-fade-in p-0 sm:p-4 overflow-x-hidden"
        style={{ zIndex: 9999 }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QuickSheet Add Transaction"
          data-testid="quicksheet-dialog"
          style={
            viewportMaxHeight
              ? { maxHeight: `${viewportMaxHeight}px` }
              : undefined
          }
          className="w-full max-w-full sm:max-w-md max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#06070B] shadow-2xl border border-black/[0.08] dark:border-white/[0.12] animate-sheet-up overflow-hidden"
        >
          {/* Mobile grab indicator */}
          <div className="sm:hidden pt-2 pb-0.5 flex justify-center flex-shrink-0">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20" />
          </div>

          {/* Sticky Top Header Bar */}
          <div className="flex items-center justify-between gap-2 px-4 sm:px-5 pt-2 sm:pt-4 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.08] flex-shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#0071E3] dark:text-[#2997FF] bg-[#0071E3]/10 dark:bg-[#0071E3]/20 px-2.5 py-1 rounded-full flex items-center gap-1 flex-shrink-0">
                <Sparkles className="w-3 h-3" />
                QuickSheet
              </span>
              <div className="flex items-center bg-black/5 dark:bg-white/10 rounded-full p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setDateMode('today')}
                  className={`px-2.5 py-1 min-h-[30px] rounded-full transition-all ${
                    dateMode === 'today'
                      ? 'bg-white dark:bg-[#101219] text-black dark:text-white shadow-xs dark:border dark:border-white/[0.08]'
                      : 'text-[#636366] dark:text-[#AEAEB2]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDateMode('yesterday')}
                  className={`px-2.5 py-1 min-h-[30px] rounded-full transition-all ${
                    dateMode === 'yesterday'
                      ? 'bg-white dark:bg-[#101219] text-black dark:text-white shadow-xs dark:border dark:border-white/[0.08]'
                      : 'text-[#636366] dark:text-[#AEAEB2]'
                  }`}
                >
                  Yesterday
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close QuickSheet"
              className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-[#636366] dark:text-[#AEAEB2] hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Form + Responsive Controls */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 pt-3 pb-2 space-y-3">
            {/* Type Switch */}
            <div
              className="mx-auto grid w-full max-w-[260px] grid-cols-2 rounded-[14px] bg-black/5 dark:bg-white/10 p-1 text-xs font-bold"
              role="radiogroup"
              aria-label="Transaction type"
            >
              {(['expense', 'income'] as TxType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={type === t}
                  onClick={() => {
                    playAmountEntrySound('operator', t);
                    setType(t);
                  }}
                  className={`min-h-[36px] rounded-[10px] py-1.5 capitalize transition-all ${
                    type === t
                      ? 'bg-white shadow-sm dark:bg-[#101219] text-black dark:text-white font-extrabold dark:border dark:border-white/[0.08]'
                      : 'text-[#636366] dark:text-[#AEAEB2]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Responsive Amount Display (scales cleanly from 320px to desktop) */}
            <div
              className={`text-center text-3xl min-[375px]:text-4xl sm:text-5xl font-black tracking-tight transition-colors tabular-nums break-words ${
                type === 'income' ? 'text-[#248A3D] dark:text-[#30D158]' : 'text-black dark:text-white'
              }`}
              aria-live="polite"
            >
              <span className="mr-1 text-xl sm:text-2xl text-[#8E8E93] font-normal">₹</span>
              {displayAmount(amount)}
            </div>

            {/* Quick Amount Presets (left-aligned scrollable on mobile so nothing clips) */}
            <div className="flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 -mx-1 px-1">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAddAmount(val)}
                  className="shrink-0 min-h-[36px] px-3 py-1 rounded-[10px] bg-black/5 dark:bg-white/10 hover:bg-[#0071E3]/15 dark:hover:bg-[#0071E3]/25 hover:text-[#0071E3] dark:hover:text-[#2997FF] text-xs font-bold transition-all active:scale-95 text-[#636366] dark:text-[#AEAEB2]"
                >
                  +{val >= 1000 ? `${val / 1000}k` : val}
                </button>
              ))}
            </div>

            {/* Templates (if any) */}
            {templates.length > 0 && (
              <div className="-mx-1 flex gap-2 overflow-x-auto no-scrollbar px-1 pb-0.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      const nextType = tpl.type ?? 'expense';
                      playAmountEntrySound('digit', nextType);
                      setType(nextType);
                      setAmount(String(tpl.amountPaise / 100));
                      setCategoryId(tpl.categoryId);
                      if (tpl.walletId) setWalletId(tpl.walletId);
                      setNote(tpl.label);
                    }}
                    className="shrink-0 min-h-[34px] rounded-full bg-[#0071E3]/10 dark:bg-[#0071E3]/20 px-3 py-1 text-xs font-bold text-[#0071E3] dark:text-[#2997FF] transition-all active:scale-95"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}

            {/* Category Pills: horizontal snap scroll on phones, tidy wrap on desktop */}
            <div className="flex sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-x-visible sm:max-h-24 sm:overflow-y-auto no-scrollbar -mx-1 px-1 pb-0.5">
              {sorted.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={categoryId === c.id}
                  onClick={() => setCategoryId(c.id)}
                  className={`shrink-0 min-h-[36px] flex items-center gap-1.5 rounded-[12px] px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                    categoryId === c.id
                      ? 'bg-[#0071E3] text-white shadow-sm'
                      : 'bg-black/5 dark:bg-white/10 text-slate-800 dark:text-slate-200 hover:bg-black/10'
                  }`}
                >
                  {c.icon && <span className="text-sm">{c.icon}</span>}
                  <span className="whitespace-nowrap">{c.name}</span>
                </button>
              ))}
            </div>

            {/* Wallet & Payment Method Selection (16px font on mobile prevents iOS Safari zoom) */}
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                aria-label="Source Wallet"
                className="w-full min-w-0 min-h-[42px] sm:min-h-[38px] rounded-[12px] bg-black/5 dark:bg-white/10 px-3 py-2 text-base sm:text-xs font-semibold text-black dark:text-white outline-none focus:ring-2 focus:ring-[#0071E3]/40"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id} className="text-black bg-white dark:bg-[#101219] dark:text-white">
                    {w.name}
                  </option>
                ))}
              </select>

              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                aria-label="Payment Method"
                className="w-full min-w-0 min-h-[42px] sm:min-h-[38px] rounded-[12px] bg-black/5 dark:bg-white/10 px-3 py-2 text-base sm:text-xs font-semibold text-black dark:text-white outline-none focus:ring-2 focus:ring-[#0071E3]/40"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm} className="text-black bg-white dark:bg-[#101219] dark:text-white">
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            {/* Optional Note Input + Keypad visibility toggle on small viewports */}
            <div className="flex items-center gap-2">
              <input
                ref={noteInputRef}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onFocus={(e) => {
                  setIsNoteFocused(true);
                  const el = e.currentTarget;
                  setTimeout(() => {
                    el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
                  }, 120);
                }}
                onBlur={() => {
                  setTimeout(() => setIsNoteFocused(false), 120);
                }}
                placeholder="Add note / merchant..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submit();
                }}
                className="flex-1 min-w-0 min-h-[42px] sm:min-h-[38px] rounded-[12px] bg-black/5 dark:bg-white/10 px-3 py-2 text-base sm:text-xs font-medium outline-none placeholder:text-[#8E8E93] text-black dark:text-white focus:ring-2 focus:ring-[#0071E3]/40"
              />
              <button
                type="button"
                onClick={() => setManualKeypadOverride((prev) => !(prev ?? isKeypadVisible))}
                aria-label={isKeypadVisible ? 'Hide calculator keypad' : 'Show calculator keypad'}
                title={isKeypadVisible ? 'Hide Keypad' : 'Show Keypad'}
                className="min-w-[42px] min-h-[42px] sm:min-h-[38px] rounded-[12px] bg-black/5 dark:bg-white/10 text-[#636366] dark:text-[#AEAEB2] hover:text-[#0071E3] flex items-center justify-center flex-shrink-0"
              >
                {isKeypadVisible ? <ChevronDown className="w-4 h-4" /> : <Calculator className="w-4 h-4" />}
              </button>
            </div>

            {/* Numerical Keypad with Math Operations (+, -, Clear, =) */}
            {isKeypadVisible && (
              <div className="grid grid-cols-4 gap-1.5 pb-1">
                {KEYS.slice(0, 3).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-black/5 dark:bg-white/10 text-lg sm:text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
                  >
                    {k}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Add"
                  onClick={() => press('+')}
                  className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF] text-lg sm:text-xl font-bold transition-all active:scale-95"
                >
                  <Plus className="w-5 h-5" />
                </button>

                {KEYS.slice(3, 6).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-black/5 dark:bg-white/10 text-lg sm:text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
                  >
                    {k}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Subtract"
                  onClick={() => press('-')}
                  className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF] text-lg sm:text-xl font-bold transition-all active:scale-95"
                >
                  -
                </button>

                {KEYS.slice(6, 9).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-black/5 dark:bg-white/10 text-lg sm:text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
                  >
                    {k}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Clear amount"
                  onClick={() => press('clear')}
                  className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-amber-500/15 text-amber-600 dark:text-amber-400 text-sm font-extrabold transition-all active:scale-95"
                >
                  C
                </button>

                <button
                  type="button"
                  onClick={() => press('.')}
                  className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-black/5 dark:bg-white/10 text-lg sm:text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
                >
                  .
                </button>
                <button
                  type="button"
                  onClick={() => press('0')}
                  className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-black/5 dark:bg-white/10 text-lg sm:text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => press('back')}
                  aria-label="Delete last digit"
                  className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-black/5 dark:bg-white/10 text-lg font-medium transition-all active:scale-95 text-black dark:text-white"
                >
                  <Delete size={19} />
                </button>
                <button
                  type="button"
                  aria-label="Calculate expression"
                  onClick={() => press('=')}
                  className="flex h-10 sm:h-11 items-center justify-center rounded-[12px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-lg sm:text-xl font-bold transition-all active:scale-95"
                >
                  <Equal className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>

          {/* Sticky Footer Submit CTA above Safe Area */}
          <div className="px-4 sm:px-5 pt-2.5 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] border-t border-black/[0.06] dark:border-white/[0.08] bg-white/95 dark:bg-[#06070B]/95 backdrop-blur-md flex-shrink-0">
            <button
              type="button"
              onClick={submit}
              disabled={!canSave}
              className="min-h-[46px] h-12 w-full rounded-[16px] bg-[#0071E3] hover:bg-[#0051D5] text-sm sm:text-base font-extrabold text-white transition-all active:scale-[0.98] disabled:opacity-40 shadow-apple-button flex items-center justify-center gap-2"
            >
              <span>
                Save {type === 'expense' ? 'Expense' : 'Income'} • ₹
                {(amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
