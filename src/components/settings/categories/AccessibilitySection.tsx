import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsToggle } from '../SettingsToggle';
import { Eye, Sparkles, Volume2, Move, MousePointerClick } from 'lucide-react';

export const AccessibilitySection: React.FC = () => {
  const { userSettings, updateSettings } = useAuth();

  const reduceMotion = userSettings?.reduceMotion ?? false;
  const highContrast = userSettings?.highContrast ?? false;
  const screenReaderOptimized = userSettings?.screenReaderOptimized ?? false;
  const largeTouchTargets = userSettings?.largeTouchTargets ?? userSettings?.largerTouchTargets ?? false;

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Vision & Display Accommodations"
        description="Fine-tune visual contrast, clarity, and motion intensity to suit your visual preferences."
      >
        <SettingsRow
          label="Reduce Motion"
          description="Minimize spring dynamics, slide-ins, and high-frequency UI animations across the application."
          badge="Comfort"
        >
          <SettingsToggle
            checked={reduceMotion}
            onChange={(val) => updateSettings({ reduceMotion: val })}
          />
        </SettingsRow>

        <SettingsRow
          label="High Contrast Interface"
          description="Enhance text legibility, elevate card borders, and sharpen icon silhouettes."
          badge="Clarity"
        >
          <SettingsToggle
            checked={highContrast}
            onChange={(val) => updateSettings({ highContrast: val })}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title="Interaction & Assistive Tech"
        description="Optimize screen reader output and touch interaction zones."
      >
        <SettingsRow
          label="Screen Reader Optimizations"
          description="Inject explicit ARIA status landmarks and readable financial balance announcements."
        >
          <SettingsToggle
            checked={screenReaderOptimized}
            onChange={(val) => updateSettings({ screenReaderOptimized: val })}
          />
        </SettingsRow>

        <SettingsRow
          label="Expanded Touch Targets (48px)"
          description="Expand button paddings and actionable row heights for easier finger tapping on touchscreens."
        >
          <SettingsToggle
            checked={largeTouchTargets}
            onChange={(val) => updateSettings({ largerTouchTargets: val, largeTouchTargets: val })}
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};
