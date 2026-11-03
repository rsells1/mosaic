import { useState } from 'react';
import { useTheme } from '@/lib/theme';
import { DEFAULT_NAME, getDisplayName, setDisplayName } from '@/lib/profile';
import Btn from '@/components/Btn';

const THEMES = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const [name, setName] = useState(getDisplayName());
  const [saved, setSaved] = useState('');

  const save = () => {
    const next = name.trim() || DEFAULT_NAME;
    setDisplayName(next);
    setName(next);
    setSaved('Saved');
  };

  return (
    <div className="mx-auto max-w-[720px] space-y-10">
      <div>
        <h1 className="t-h1 text-ink">Settings</h1>
        <p className="mt-2 t-body-sm text-ink-muted">How Mosaic looks and what it calls you.</p>
      </div>

      <section className="rounded-panel border border-line bg-raised p-6">
        <label className="block">
          <span className="t-label text-ink">Display name</span>
          <input
            className="field mt-2 max-w-[360px]"
            value={name}
            placeholder="Your studio"
            onChange={(event) => {
              setName(event.target.value);
              setSaved('');
            }}
          />
        </label>
        <div className="mt-4 flex items-center gap-3">
          <Btn onClick={save}>Save name</Btn>
          {saved ? <span className="t-body-sm text-success">{saved}</span> : null}
        </div>
      </section>

      <section className="rounded-panel border border-line bg-raised p-6">
        <p className="t-label text-ink">Theme</p>
        <p className="mt-1 t-body-sm text-ink-muted">
          Remembered on this device. System follows your operating system.
        </p>
        <div className="mt-4 inline-flex rounded-btn border border-line bg-canvas p-1">
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTheme(item.id)}
              aria-pressed={theme === item.id}
              className={`rounded-[7px] px-4 py-1.5 t-label transition-colors ${
                theme === item.id ? 'bg-raised text-ink shadow-hover' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}