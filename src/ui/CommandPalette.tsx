import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Plus, Search } from 'lucide-react';
import { formatINR, toPaise } from './format';
import { Portal, useBodyScrollLock } from './Portal';

export interface Command {
  id: string;
  label: string;
  group?: string;
  hint?: string;
  icon?: ReactNode;
  /** Extra words that should match, e.g. "money cash" for the Wallets page */
  keywords?: string;
  run: () => void;
}

export interface QuickAddFromText {
  type: 'expense' | 'income';
  amountPaise: number;
  note: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  commands: Command[];
  /** Enables typing "250 tea" (expense) or "+5000 salary" (income) straight into the palette */
  onQuickAdd?: (draft: QuickAddFromText) => void;
}

const QUICK = /^(\+)?\s*₹?\s*(\d+(?:\.\d{1,2})?)\s*(.*)$/;

export function CommandPalette({ open, onClose, commands, onQuickAdd }: Props) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<Command[]>(() => {
    const raw = query.trim();
    const out: Command[] = [];
    const m = onQuickAdd ? raw.match(QUICK) : null;
    if (m && onQuickAdd) {
      const amountPaise = toPaise(m[2]!);
      if (amountPaise > 0) {
        const type = m[1] ? 'income' : 'expense';
        const note = (m[3] ?? '').trim();
        out.push({
          id: '__quick__',
          group: 'Quick add',
          label: `Add ${type} of ${formatINR(amountPaise)}${note ? ` for ${note}` : ''}`,
          icon: <Plus size={16} />,
          run: () => onQuickAdd({ type, amountPaise, note }),
        });
      }
    }
    const tokens = raw.toLowerCase().split(/\s+/).filter(Boolean);
    for (const c of commands) {
      const hay = `${c.label} ${c.keywords ?? ''} ${c.group ?? ''}`.toLowerCase();
      if (tokens.every((t) => hay.includes(t))) out.push(c);
    }
    return out;
  }, [query, commands, onQuickAdd]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [index, items]);

  if (!open) return null;

  const choose = (i: number) => {
    const c = items[i];
    if (!c) return;
    onClose();
    c.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(index); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  return (
    <Portal>
      <div
        className="fixed inset-0 flex items-start justify-center bg-black/30 px-4 pt-[12vh] backdrop-blur-sm animate-fade-in"
        style={{ zIndex: 9999 }}
        onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      >
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="pf-glass w-full max-w-xl overflow-hidden rounded-3xl shadow-apple-lg animate-pop">
        <div className="flex items-center gap-3 border-b border-separator-light px-4 dark:border-separator-dark">
          <Search size={18} className="text-apple-gray-1" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
            onKeyDown={onKeyDown}
            placeholder="Search, jump to a page, or type 250 tea to add an expense"
            className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-apple-gray-1"
            role="combobox"
            aria-expanded="true"
            aria-controls="pf-cmd-list"
            aria-activedescendant={items[index] ? `pf-cmd-${items[index]!.id}` : undefined}
          />
        </div>
        <ul id="pf-cmd-list" ref={listRef} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-apple-gray-1">Nothing matches “{query}”.</li>}
          {items.map((c, i) => (
            <li key={c.id} role="presentation">
              {c.group && c.group !== items[i - 1]?.group && (
                <div className="px-3 pb-1 pt-3 text-xs font-medium text-apple-gray-1">{c.group}</div>
              )}
              <div
                id={`pf-cmd-${c.id}`}
                role="option"
                aria-selected={i === index}
                onMouseMove={() => setIndex(i)}
                onClick={() => choose(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-sm ${i === index ? 'bg-accent text-white' : ''}`}
              >
                <span className="flex h-6 w-6 items-center justify-center flex-shrink-0" aria-hidden="true">{c.icon}</span>
                <span className="flex-1 truncate">{c.label}</span>
                {c.hint && <kbd className={`text-xs ${i === index ? 'text-white/80' : 'text-apple-gray-1'}`}>{c.hint}</kbd>}
              </div>
            </li>
          ))}
        </ul>
      </div>
      </div>
    </Portal>
  );
}
