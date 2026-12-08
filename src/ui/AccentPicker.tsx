import { ACCENTS, useAccent, type AccentName } from './hooks';

/** Row of colour dots for the Settings page. */
export function AccentPicker() {
  const { current, set } = useAccent();
  return (
    <div className="flex gap-3" role="radiogroup" aria-label="Accent colour">
      {(Object.keys(ACCENTS) as AccentName[]).map((name) => (
        <button
          key={name}
          role="radio"
          aria-checked={current === name}
          aria-label={name}
          onClick={() => set(name)}
          className={`h-9 w-9 transition-transform active:scale-90 shadow-sm ${
            current === name ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-black scale-105' : 'hover:scale-105'
          }`}
          style={{
            backgroundColor: `rgb(${ACCENTS[name]})`,
            borderRadius: '24%',
            ['--tw-ring-color' as string]: `rgb(${ACCENTS[name]})`,
          }}
        />
      ))}
    </div>
  );
}
