import React from 'react';
import { IsoIcon, type IsoTheme } from '../../ui';

export interface SettingsRowProps {
  icon?: React.ComponentType<{ className?: string }>;
  iconTheme?: IsoTheme;
  title?: string;
  label?: string;
  subtitle?: string | React.ReactNode;
  description?: string | React.ReactNode;
  badge?: string;
  children?: React.ReactNode;
  onClick?: () => void;
  destructive?: boolean;
  borderBottom?: boolean;
}

export const SettingsRow: React.FC<SettingsRowProps> = ({
  icon: Icon,
  iconTheme = 'iso-blue',
  title,
  label,
  subtitle,
  description,
  badge,
  children,
  onClick,
  destructive = false,
  borderBottom = true,
}) => {
  const displayTitle = title || label || '';
  const displaySubtitle = subtitle || description;

  return (
    <div
      onClick={onClick}
      className={`px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
        onClick ? 'cursor-pointer hover:bg-black/5 dark:hover:bg-white/5' : ''
      } ${borderBottom ? 'border-b border-black/[0.04] dark:border-white/[0.06]' : ''}`}
    >
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        {Icon && (
          <div className="flex-shrink-0 mt-0.5 sm:mt-0">
            <IsoIcon icon={Icon} theme={iconTheme} size="xs" variant="filled" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4
              className={`text-xs sm:text-sm font-semibold truncate ${
                destructive ? 'text-[#FF3B30] font-bold' : 'text-black dark:text-white'
              }`}
            >
              {displayTitle}
            </h4>
            {badge && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#0071E3]/10 dark:bg-[#0071E3]/20 text-[#0071E3] dark:text-[#2997FF]">
                {badge}
              </span>
            )}
          </div>
          {displaySubtitle && (
            <div className="text-[11px] sm:text-xs text-[#8E8E93] dark:text-[#98989D] mt-0.5 leading-relaxed">
              {displaySubtitle}
            </div>
          )}
        </div>
      </div>
      {children && <div className="flex-shrink-0 flex items-center justify-end">{children}</div>}
    </div>
  );
};
