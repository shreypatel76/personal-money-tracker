import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import { SettingsToggle } from '../SettingsToggle';
import { AccentPicker, IsoIcon, setMotionPreference } from '../../../ui';
import type { ThemeMode } from '../../../types';
import {
  isSoundEnabled,
  playConfirmationSound,
  setSoundEnabled,
} from '../../../utils/soundEffects';
import {
  Sun,
  Moon,
  Laptop,
  Palette,
  Maximize2,
  Type,
  PanelLeftClose,
  Sparkles,
  Volume2,
} from 'lucide-react';

export const AppearanceSection: React.FC = () => {
  const { userSettings, updateSettings } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-6">
      {/* 1. Theme Mode */}
      <SettingsSection
        title="Theme Mode"
        description="Select your preferred surface contrast or match system preference"
      >
        <div className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'light', label: 'Light Mode', icon: Sun, theme: 'iso-amber' as const, desc: 'Clean, crisp paper surfaces' },
              { id: 'dark', label: 'Dark Mode', icon: Moon, theme: 'iso-purple' as const, desc: 'Pure #000000 Night Black OLED' },
              { id: 'system', label: 'System Default', icon: Laptop, theme: 'iso-slate' as const, desc: 'Adapts with device schedule' },
            ].map((item) => {
              const isSelected = theme === item.id;
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id as ThemeMode)}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'bg-[var(--surface)] border-primary shadow-sm ring-2 ring-primary/30'
                      : 'bg-[var(--elevated)] border-[var(--border-subtle)] hover:border-primary/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <IsoIcon icon={Icon} theme={item.theme} size="sm" variant={isSelected ? 'filled' : 'subtle'} />
                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-primary" />
                    )}
                  </div>
                  <h4 className="text-xs font-bold text-[var(--text)]">{item.label}</h4>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </SettingsSection>

      {/* 2. Accent Colour & Interface Density */}
      <SettingsSection
        title="Accent Colour & Styling"
        description="Personalize brand tint for interactive buttons, progress rings, and active outlines"
      >
        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] block">
              Accent Tint
            </label>
            <AccentPicker />
          </div>
        </div>

        {/* 3. Interface Density */}
        <SettingsRow
          icon={Maximize2}
          iconTheme="iso-blue"
          title="Interface Density"
          subtitle="Tighter spacing and compact table rows for dense data viewing"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'comfortable', label: 'Comfortable' },
              { id: 'compact', label: 'Compact' },
            ]}
            value={userSettings?.compactDensity ? 'compact' : 'comfortable'}
            onChange={(val) => updateSettings({ compactDensity: val === 'compact' })}
          />
        </SettingsRow>

        {/* 4. Font Size Scale */}
        <SettingsRow
          icon={Type}
          iconTheme="iso-indigo"
          title="Typography Scale"
          subtitle="Adjust readability scaling across transactions and labels"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'small', label: 'Small' },
              { id: 'default', label: 'Default' },
              { id: 'large', label: 'Large' },
            ]}
            value={userSettings?.fontSize || 'default'}
            onChange={(val) => updateSettings({ fontSize: val as 'small' | 'default' | 'large' })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* 5. Navigation & Animation Behaviors */}
      <SettingsSection
        title="Navigation & Motion Behaviors"
        footerNote="Transitions automatically adhere to reduced-motion preferences when detected"
      >
        {/* Sidebar Behaviour */}
        <SettingsRow
          icon={PanelLeftClose}
          iconTheme="iso-cyan"
          title="Sidebar Behaviour"
          subtitle="Choose default expanded state on wide desktop screens"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'expanded', label: 'Expanded' },
              { id: 'collapsed', label: 'Rail' },
              { id: 'auto', label: 'Auto' },
            ]}
            value={userSettings?.sidebarMode || 'expanded'}
            onChange={(val) => {
              updateSettings({ sidebarMode: val as 'expanded' | 'collapsed' | 'auto' });
              if (val === 'collapsed') {
                localStorage.setItem('sidebar_collapsed', 'true');
              } else if (val === 'expanded') {
                localStorage.setItem('sidebar_collapsed', 'false');
              }
            }}
          />
        </SettingsRow>

        {/* Animation Preferences */}
        <SettingsRow
          icon={Sparkles}
          iconTheme="iso-amber"
          title="Motion & Animations"
          subtitle="Hardware-accelerated CSS animations, spring dynamics, and entrance timing"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'enabled', label: 'Full' },
              { id: 'reduced', label: 'Reduced' },
              { id: 'disabled', label: 'Off' },
            ]}
            value={
              userSettings?.animationSpeed === 'disabled'
                ? 'disabled'
                : userSettings?.animationSpeed === 'reduced'
                ? 'reduced'
                : 'enabled'
            }
            onChange={(val) => {
              const mappedMotion = val === 'disabled' ? 'off' : val === 'reduced' ? 'reduced' : 'full';
              setMotionPreference(mappedMotion);
              updateSettings({ animationSpeed: val as 'enabled' | 'reduced' | 'disabled' });
            }}
          />
        </SettingsRow>

        {/* Tactile Sound Feedback */}
        <SettingsRow
          icon={Volume2}
          iconTheme="iso-blue"
          title="Sound Effects & Audio Feedback"
          subtitle="Subtle confirmation chimes when recording transactions, swiping wallets, and navigating"
          borderBottom={false}
        >
          <SettingsToggle
            ariaLabel="Toggle sound effects"
            checked={userSettings?.soundEnabled ?? isSoundEnabled()}
            onChange={(checked) => {
              setSoundEnabled(checked);
              void updateSettings({ soundEnabled: checked });
              if (checked) {
                playConfirmationSound();
              }
            }}
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};
