import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Delete, Calendar, CreditCard, Sparkles, Plus, Equal, X } from 'lucide-react';
import { toPaise } from './format';
import { Portal, useBodyScrollLock } from './Portal';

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
  categories: { id: string; name: string; icon?: ReactNode }[];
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
  // If expression contains math operators, display it cleanly
  if (/[+\-*]/.test(s)) {
    return s;
  }
  const [w = '0', f] = s.split('.');
  const int = new Intl.NumberFormat('en-IN').format(parseInt(w || '0', 10));
  return f === undefined ? int : `${int}.${f}`;
}

function evaluateMathExpression(expr: string): string {
  try {
    // Only allow digits, dot, +, -, *
    const sanitized = expr.replace(/[^0-9.+\-*]/g, '');
    if (!sanitized) return '0';
    // Simple safe evaluation
    // eslint-disable-next-line no-new-func
    const result = Function(`'use strict'; return (${sanitized})`)();
    if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
      return (Math.round(result * 100) / 100).toFixed(result % 1 === 0 ? 0 : 2);
    }
  } catch {
    // fallback
  }
  return expr;
}

/** Bottom sheet on phones, centred card on desktop. Fast, tactile QuickSheet. */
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

  useBodyScrollLock(open);

  const sorted = useMemo(() => {
    const rank = (id: string) => {
      const i = recentCategoryIds.indexOf(id);
      return i === -1 ? 999 : i;
    };
    return [...categories].sort((a, b) => rank(a.id) - rank(b.id));
  }, [categories, recentCategoryIds]);

  useEffect(() => {
    if (!open) return;
    setType(initial?.type ?? 'expense');
    setAmount(initial?.amountPaise ? String(initial.amountPaise / 100) : '0');
    setNote(initial?.note ?? '');
    setCategoryId(sorted[0]?.id ?? '');
    setWalletId(defaultWalletId ?? wallets[0]?.id ?? '');
    setPaymentMethod(defaultPaymentMethod);
    setDateMode('today');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const press = (k: string) =>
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

  const handleQuickAddAmount = (addVal: number) => {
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

  // Keyboard entry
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

  return (
    <Portal>
      <div
        className="fixed inset-0 flex items-end justify-center bg-black/50 backdrop-blur-md animate-fade-in sm:items-center p-0 sm:p-4"
        style={{ zIndex: 9999 }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="QuickSheet Add Transaction"
        className="w-full rounded-t-[32px] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl border border-black/[0.06] dark:border-white/[0.12] animate-sheet-up dark:bg-[#06070B] sm:max-w-md sm:rounded-[32px]"
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#0071E3] dark:text-[#2997FF] bg-[#0071E3]/10 dark:bg-[#0071E3]/20 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5" />
              QuickSheet
            </span>
            <div className="flex items-center bg-black/5 dark:bg-white/10 rounded-full p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setDateMode('today')}
                className={`px-2 py-0.5 rounded-full transition-all ${
                  dateMode === 'today'
                    ? 'bg-white dark:bg-[#101219] text-black dark:text-white shadow-xs dark:border dark:border-white/[0.08]'
                    : 'text-[#8E8E93]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDateMode('yesterday')}
                className={`px-2 py-0.5 rounded-full transition-all ${
                  dateMode === 'yesterday'
                    ? 'bg-white dark:bg-[#101219] text-black dark:text-white shadow-xs dark:border dark:border-white/[0.08]'
                    : 'text-[#8E8E93]'
                }`}
              >
                Yesterday
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-full text-[#8E8E93] hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Type switch */}
        <div
          className="mx-auto mb-3 grid w-64 grid-cols-2 rounded-[14px] bg-black/5 p-1 text-xs font-bold dark:bg-white/10"
          role="radiogroup"
          aria-label="Transaction type"
        >
          {(['expense', 'income'] as TxType[]).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => setType(t)}
              className={`rounded-[10px] py-1.5 capitalize transition-all ${
                type === t
                  ? 'bg-white shadow-sm dark:bg-[#101219] text-black dark:text-white font-extrabold dark:border dark:border-white/[0.08]'
                  : 'text-[#8E8E93]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Big Amount Display */}
        <div
          className={`mb-2 text-center text-5xl font-black tracking-tight transition-colors ${
            type === 'income' ? 'text-[#34C759]' : 'text-black dark:text-white'
          }`}
          aria-live="polite"
        >
          <span className="mr-1 text-2xl text-[#8E8E93] font-normal">₹</span>
          {displayAmount(amount)}
        </div>

        {/* Quick Amount Presets (+50, +100, +200, +500, +1000, +2000) */}
        <div className="mb-3 flex items-center justify-center gap-1.5 overflow-x-auto py-1">
          {QUICK_AMOUNTS.map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => handleQuickAddAmount(val)}
              className="shrink-0 px-2.5 py-1 rounded-[10px] bg-black/5 dark:bg-white/10 hover:bg-[#0071E3]/15 dark:hover:bg-[#0071E3]/25 hover:text-[#0071E3] dark:hover:text-[#2997FF] text-xs font-bold transition-all active:scale-95 text-[#636366] dark:text-[#AEAEB2]"
            >
              +{val >= 1000 ? `${val / 1000}k` : val}
            </button>
          ))}
        </div>

        {/* Templates (if any) */}
        {templates.length > 0 && (
          <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setType(tpl.type ?? 'expense');
                  setAmount(String(tpl.amountPaise / 100));
                  setCategoryId(tpl.categoryId);
                  if (tpl.walletId) setWalletId(tpl.walletId);
                  setNote(tpl.label);
                }}
                className="shrink-0 rounded-full bg-[#0071E3]/10 dark:bg-[#0071E3]/20 px-3 py-1 text-xs font-bold text-[#0071E3] dark:text-[#2997FF] transition-all active:scale-95"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        )}

        {/* Category Pills */}
        <div className="mb-3 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {sorted.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={categoryId === c.id}
              onClick={() => setCategoryId(c.id)}
              className={`flex items-center gap-1.5 rounded-[12px] px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                categoryId === c.id
                  ? 'bg-[#0071E3] text-white shadow-sm'
                  : 'bg-black/5 dark:bg-white/10 text-slate-800 dark:text-slate-200 hover:bg-black/10'
              }`}
            >
              {c.icon && <span className="text-sm">{c.icon}</span>}
              {c.name}
            </button>
          ))}
        </div>

        {/* Wallet & Payment Method Selection */}
        <div className="mb-3 grid grid-cols-2 gap-2">
          <select
            value={walletId}
            onChange={(e) => setWalletId(e.target.value)}
            aria-label="Source Wallet"
            className="w-full rounded-[12px] bg-black/5 dark:bg-white/10 px-2.5 py-2 text-xs font-semibold text-black dark:text-white outline-none focus:ring-2 focus:ring-[#0071E3]/40"
          >
            {wallets.map((w) => (
              <option key={w.id} value={w.id} className="text-black dark:text-white">
                {w.name}
              </option>
            ))}
          </select>

          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            aria-label="Payment Method"
            className="w-full rounded-[12px] bg-black/5 dark:bg-white/10 px-2.5 py-2 text-xs font-semibold text-black dark:text-white outline-none focus:ring-2 focus:ring-[#0071E3]/40"
          >
            {PAYMENT_METHODS.map((pm) => (
              <option key={pm} value={pm} className="text-black dark:text-white">
                {pm}
              </option>
            ))}
          </select>
        </div>

        {/* Optional Note Input */}
        <div className="mb-3">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add note / merchant description..."
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
            }}
            className="w-full rounded-[12px] bg-black/5 dark:bg-white/10 px-3 py-2 text-xs font-medium outline-none placeholder:text-[#8E8E93] dark:text-white focus:ring-2 focus:ring-[#0071E3]/40"
          />
        </div>

        {/* Numerical Keypad with Math Operations (+, -, Clear) */}
        <div className="mb-3 grid grid-cols-4 gap-1.5">
          {KEYS.slice(0, 3).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className="flex h-11 items-center justify-center rounded-[14px] bg-black/5 dark:bg-white/10 text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => press('+')}
            className="flex h-11 items-center justify-center rounded-[14px] bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF] text-xl font-bold transition-all active:scale-95"
          >
            <Plus className="w-5 h-5" />
          </button>

          {KEYS.slice(3, 6).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className="flex h-11 items-center justify-center rounded-[14px] bg-black/5 dark:bg-white/10 text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => press('-')}
            className="flex h-11 items-center justify-center rounded-[14px] bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF] text-xl font-bold transition-all active:scale-95"
          >
            -
          </button>

          {KEYS.slice(6, 9).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              className="flex h-11 items-center justify-center rounded-[14px] bg-black/5 dark:bg-white/10 text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => press('clear')}
            className="flex h-11 items-center justify-center rounded-[14px] bg-amber-500/15 text-amber-600 dark:text-amber-400 text-sm font-extrabold transition-all active:scale-95"
          >
            C
          </button>

          <button
            type="button"
            onClick={() => press('.')}
            className="flex h-11 items-center justify-center rounded-[14px] bg-black/5 dark:bg-white/10 text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
          >
            .
          </button>
          <button
            type="button"
            onClick={() => press('0')}
            className="flex h-11 items-center justify-center rounded-[14px] bg-black/5 dark:bg-white/10 text-xl font-bold transition-all active:scale-95 text-black dark:text-white"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => press('back')}
            aria-label="Delete last digit"
            className="flex h-11 items-center justify-center rounded-[14px] bg-black/5 dark:bg-white/10 text-lg font-medium transition-all active:scale-95 text-black dark:text-white"
          >
            <Delete size={20} />
          </button>
          <button
            type="button"
            onClick={() => press('=')}
            className="flex h-11 items-center justify-center rounded-[14px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xl font-bold transition-all active:scale-95"
          >
            <Equal className="w-5 h-5" />
          </button>
        </div>

        {/* Submit Button */}
        <button
          type="button"
          onClick={submit}
          disabled={!canSave}
          className="h-12 w-full rounded-[16px] bg-[#0071E3] hover:bg-[#0051D5] text-base font-extrabold text-white transition-all active:scale-[0.98] disabled:opacity-40 shadow-apple-button flex items-center justify-center gap-2"
        >
          <span>
            Save {type === 'expense' ? 'Expense' : 'Income'} • ₹
            {(amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        </button>
      </div>
      </div>
    </Portal>
  );
}
