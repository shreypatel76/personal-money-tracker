import React, { useState } from 'react';
import { SETTINGS_GROUPS, SettingsCategoryId, SettingsCategoryMeta } from './settingsConfig';
import { IsoIcon } from '../../ui';
import { Search, ChevronRight, ArrowLeft, X, Sparkles } from 'lucide-react';

interface SettingsLayoutProps {
  activeCategory: SettingsCategoryId;
  onSelectCategory: (id: SettingsCategoryId) => void;
  children: React.ReactNode;
}

export const SettingsLayout: React.FC<SettingsLayoutProps> = ({
  activeCategory,
  onSelectCategory,
  children,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Filter groups and categories based on search query
  const query = searchQuery.trim().toLowerCase();
  const filteredGroups = SETTINGS_GROUPS.map((group) => {
    const matchingCategories = group.categories.filter((cat) => {
      if (!query) return true;
      return (
        cat.title.toLowerCase().includes(query) ||
        cat.subtitle.toLowerCase().includes(query) ||
        cat.keywords.toLowerCase().includes(query)
      );
    });
    return {
      ...group,
      categories: matchingCategories,
    };
  }).filter((group) => group.categories.length > 0);

  // Active Category Meta
  const allCategories = SETTINGS_GROUPS.flatMap((g) => g.categories);
  const activeMeta = allCategories.find((c) => c.id === activeCategory) || allCategories[0];

  const handleCategoryClick = (id: SettingsCategoryId) => {
    onSelectCategory(id);
    setMobileDetailOpen(true);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Banner Header */}
      <div className="p-4 sm:p-6 rounded-[24px] bg-white/80 dark:bg-[#06070B]/95 backdrop-blur-xl border border-black/[0.04] dark:border-white/[0.1] shadow-apple-card flex items-center justify-between relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#0071E3]/40 to-transparent pointer-events-none" />
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#0071E3] dark:text-[#2997FF] bg-[#0071E3]/10 dark:bg-[#0071E3]/20 px-2.5 py-0.5 rounded-full">
              System Preferences
            </span>
            <span className="hidden sm:inline-block text-[11px] font-semibold text-[#8E8E93] dark:text-[#98989D]">
              Offline-First Wealth Engine
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-black dark:text-white mt-1.5 tracking-tight">
            Settings & System Preferences
          </h2>
          <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-1">
            Personalize your multi-currency ledger, security enclave, automated backups, and interface dynamics.
          </p>
        </div>
        <div className="hidden sm:block">
          <IsoIcon icon={activeMeta.icon} theme={activeMeta.theme} size="xl" variant="filled" glow={true} />
        </div>
      </div>

      {/* Main Two-Panel Shell */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Panel (Col 1-4 on Desktop) */}
        <aside
          className={`lg:col-span-4 rounded-[24px] bg-white/80 dark:bg-[#06070B]/95 backdrop-blur-xl border border-black/[0.04] dark:border-white/[0.1] shadow-apple-card p-4 space-y-4 ${
            mobileDetailOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search all 68 settings..."
              aria-label="Search settings"
              className="w-full pl-9 pr-8 py-2 min-h-[42px] sm:min-h-[36px] rounded-[14px] bg-slate-100 dark:bg-[#0D0E14] border border-transparent dark:border-white/[0.08] focus:border-[#0071E3]/40 text-black dark:text-white text-base sm:text-xs font-medium placeholder:text-[#8E8E93] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8E8E93] hover:text-black dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Grouped Category Navigation */}
          <div className="space-y-5 max-h-[calc(100vh-280px)] overflow-y-auto thin-scrollbar pr-1">
            {filteredGroups.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#8E8E93]">
                No settings match "{searchQuery}"
              </div>
            ) : (
              filteredGroups.map((group) => (
                <div key={group.name} className="space-y-1">
                  <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-[#8E8E93] dark:text-[#98989D]">
                    {group.name}
                  </div>
                  <div className="space-y-0.5">
                    {group.categories.map((cat) => {
                      const isActive = activeCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          onClick={() => handleCategoryClick(cat.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-[14px] flex items-center justify-between gap-3 transition-all duration-200 group ${
                            isActive
                              ? 'bg-[#0071E3] text-white shadow-apple-button font-bold'
                              : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-800 dark:text-slate-200 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                                isActive ? 'text-white' : ''
                              }`}
                            >
                              <IsoIcon
                                icon={cat.icon}
                                theme={cat.theme}
                                size="sm"
                                variant={isActive ? 'filled' : 'subtle'}
                              />
                            </div>
                            <div className="min-w-0 truncate">
                              <div
                                className={`text-xs truncate ${
                                  isActive ? 'text-white font-extrabold' : 'text-black dark:text-white font-semibold'
                                }`}
                              >
                                {cat.title}
                              </div>
                              <div
                                className={`text-[10px] truncate ${
                                  isActive ? 'text-white/80' : 'text-[#8E8E93]'
                                }`}
                              >
                                {cat.subtitle}
                              </div>
                            </div>
                          </div>

                          <ChevronRight
                            className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                              isActive
                                ? 'text-white translate-x-0.5'
                                : 'text-[#8E8E93]/60 group-hover:text-black dark:group-hover:text-white group-hover:translate-x-0.5'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Right Detail Content Panel (Col 5-12 on Desktop) */}
        <main
          className={`lg:col-span-8 rounded-[24px] bg-white/80 dark:bg-[#06070B]/95 backdrop-blur-xl border border-black/[0.04] dark:border-white/[0.1] shadow-apple-card p-6 space-y-6 ${
            !mobileDetailOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Detail Header & Mobile Back Button */}
          <div className="flex items-center justify-between border-b border-black/[0.04] dark:border-white/[0.06] pb-4">
            <div className="flex items-center gap-3">
              {/* Mobile Back Button */}
              <button
                onClick={() => setMobileDetailOpen(false)}
                className="lg:hidden flex items-center gap-1.5 px-3 py-1.5 rounded-[12px] bg-black/5 dark:bg-white/10 text-xs font-bold text-black dark:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Categories
              </button>

              <div className="hidden lg:block">
                <IsoIcon icon={activeMeta.icon} theme={activeMeta.theme} size="md" variant="filled" />
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-black dark:text-white tracking-tight">
                  {activeMeta.title}
                </h3>
                <p className="text-xs text-[#8E8E93] dark:text-[#98989D]">
                  {activeMeta.subtitle}
                </p>
              </div>
            </div>

            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-[#0071E3]/10 dark:bg-[#0071E3]/20 text-[#0071E3] dark:text-[#2997FF] border border-[#0071E3]/20">
              <Sparkles className="w-3 h-3" />
              Ready
            </span>
          </div>

          {/* Active Category Content */}
          <div className="pt-1">{children}</div>
        </main>
      </div>
    </div>
  );
};
