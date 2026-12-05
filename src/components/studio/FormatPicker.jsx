import { ASPECT_INFO, OBJECTIVES } from '@/lib/studio';
import Toggle from '@/components/studio/Toggle';

const flip = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export default function FormatPicker({ catalog, aspects, onAspects, platforms, onPlatforms, objective, onObjective }) {
  const aspectKeys = catalog?.aspects || Object.keys(ASPECT_INFO);
  const platformKeys = catalog?.platforms || [];

  return (
    <div className="space-y-6">
      <div>
        <p className="t-label text-ink">Aspect ratios</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {aspectKeys.map((key) => {
            const info = ASPECT_INFO[key] || { w: 1, h: 1, label: key, where: '' };
            const on = aspects.includes(key);
            const scale = 44 / Math.max(info.w, info.h);
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const next = flip(aspects, key);
                  onAspects(next.length ? next : aspects);
                }}
                className={`flex items-center gap-3 rounded-card border p-3 text-left transition-all ${
                  on ? 'studio-ring border-transparent bg-white/[0.06]' : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                }`}
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center">
                  <span
                    className={`block rounded-[4px] border-2 ${on ? 'border-white bg-white/20' : 'border-white/30'}`}
                    style={{ width: info.w * scale, height: info.h * scale }}
                  />
                </span>
                <span className="min-w-0">
                  <span className="block font-mono t-label text-ink">{key}</span>
                  <span className="block truncate t-caption text-ink-muted">{info.where}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="t-label text-ink">Placements</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {platformKeys.map((key) => (
            <Toggle
              key={key}
              on={platforms.includes(key)}
              onClick={() => {
                const next = flip(platforms, key);
                onPlatforms(next.length ? next : platforms);
              }}
            >
              {key}
            </Toggle>
          ))}
        </div>
      </div>

      <div>
        <p className="t-label text-ink">Objective</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {OBJECTIVES.map(([key, label]) => (
            <Toggle key={key} on={objective === key} onClick={() => onObjective(key)}>
              {label}
            </Toggle>
          ))}
        </div>
      </div>
    </div>
  );
}
