import React, { Suspense, lazy, useState } from 'react';
import { SettingsLayout } from '../components/settings/SettingsLayout';
import { SettingsCategoryId } from '../components/settings/settingsConfig';
import { ProfileSection } from '../components/settings/categories/ProfileSection';
import { AppearanceSection } from '../components/settings/categories/AppearanceSection';
import { CurrencySection } from '../components/settings/categories/CurrencySection';
import { DashboardSection } from '../components/settings/categories/DashboardSection';
import { TransactionsSection } from '../components/settings/categories/TransactionsSection';
import { CategoriesBudgetSection } from '../components/settings/categories/CategoriesBudgetSection';
import { NotificationsSection } from '../components/settings/categories/NotificationsSection';
import { SecuritySection } from '../components/settings/categories/SecuritySection';
import { AccessibilitySection } from '../components/settings/categories/AccessibilitySection';
import { AboutSection } from '../components/settings/categories/AboutSection';

const OfflineSyncSection = lazy(() =>
  import('../components/settings/categories/OfflineSyncSection').then((m) => ({
    default: m.OfflineSyncSection,
  }))
);

const DataCenterSection = lazy(() =>
  import('../components/settings/categories/DataCenterSection').then((m) => ({
    default: m.DataCenterSection,
  }))
);

interface SettingsViewProps {
  initialCategory?: SettingsCategoryId;
}

const SectionLoadingFallback = () => (
  <div className="p-6 rounded-[24px] bg-[var(--surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] animate-pulse">
    Loading settings module...
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({ initialCategory = 'profile' }) => {
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(initialCategory);

  React.useEffect(() => {
    if (initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [initialCategory]);

  const renderCategoryContent = () => {
    switch (activeCategory) {
      case 'profile':
        return <ProfileSection />;
      case 'appearance':
        return <AppearanceSection />;
      case 'currency':
        return <CurrencySection />;
      case 'dashboard':
        return <DashboardSection />;
      case 'transactions':
        return <TransactionsSection />;
      case 'categories':
        return <CategoriesBudgetSection />;
      case 'notifications':
        return <NotificationsSection />;
      case 'privacy':
        return <SecuritySection />;
      case 'offline':
        return (
          <Suspense fallback={<SectionLoadingFallback />}>
            <OfflineSyncSection />
          </Suspense>
        );
      case 'backup':
        return (
          <Suspense fallback={<SectionLoadingFallback />}>
            <DataCenterSection />
          </Suspense>
        );
      case 'accessibility':
        return <AccessibilitySection />;
      case 'about':
        return <AboutSection />;
      default:
        return <ProfileSection />;
    }
  };

  return (
    <SettingsLayout activeCategory={activeCategory} onSelectCategory={setActiveCategory}>
      {renderCategoryContent()}
    </SettingsLayout>
  );
};
