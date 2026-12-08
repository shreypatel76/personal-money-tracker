import React from 'react';

export interface SegmentOption<T extends string | number = string> {
  id?: T;
  value?: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

interface SettingsSegmentedControlProps<T extends string | number = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

export function SettingsSegmentedControl<T extends string | number = string>({
  options,
  value,
  onChange,
  disabled = false,
  className = '',
}: SettingsSegmentedControlProps<T>) {
  return (
    <div
      className={`inline-flex items-center p-1 rounded-[14px] bg-slate-100 dark:bg-[#0D0E14] border border-black/[0.04] dark:border-white/[0.08] ${
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      } ${className}`}
    >
      {options.map((opt, idx) => {
        const itemVal = (opt.value !== undefined ? opt.value : opt.id) as T;
        const isSelected = itemVal === value;
        const Icon = opt.icon;
        return (
          <button
            key={String(itemVal ?? idx)}
            type="button"
            disabled={disabled}
            onClick={() => onChange(itemVal)}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-semibold transition-all duration-150 ${
              isSelected
                ? 'bg-white dark:bg-[#050609] text-black dark:text-white shadow-sm font-bold dark:border dark:border-white/[0.08]'
                : 'text-[#8E8E93] hover:text-black dark:hover:text-white'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5 stroke-[2.2]" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
