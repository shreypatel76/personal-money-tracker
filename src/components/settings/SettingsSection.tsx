import React from 'react';

interface SettingsSectionProps {
  title?: string;
  description?: string;
  footerNote?: string;
  children: React.ReactNode;
  className?: string;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  title,
  description,
  footerNote,
  children,
  className = '',
}) => {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {title && (
        <div className="px-1 space-y-0.5 mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
            {title}
          </h3>
          {description && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              {description}
            </p>
          )}
        </div>
      )}

      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] shadow-xs overflow-hidden divide-y divide-[var(--border-subtle)]">
        {children}
      </div>

      {footerNote && (
        <p className="px-2 pt-1 text-[11px] text-[var(--text-tertiary)] leading-relaxed">
          {footerNote}
        </p>
      )}
    </div>
  );
};
