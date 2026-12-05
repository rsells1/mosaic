import { ASPECT_INFO, OBJECTIVES, PLATFORM_ASPECTS, aspectsForPlatforms } from '@/lib/studio';
import Toggle from '@/components/studio/Toggle';

const flip = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export default function FormatPicker({ catalog, aspects, onAspects, platforms, onPlatforms, objective, onObjective }) {
  const aspectKeys = catalog?.aspects || Object.keys(ASPECT_INFO);
  const platformKeys = catalog?.platforms || Object.keys(PLATFORM_ASPECTS);
  const table = catalog?.platform_aspects || PLATFORM_ASPECTS;
  const matched = aspectsForPlatforms(platforms, table).filter((key) => aspectKeys.includes(key));
  const same = (a, b) => a.length === b.length && a.every((key) => b.includes(key));
  const quick = [
    ['Match my placements', matched],
    ['Every format', aspectKeys],
    ['Vertical only', ['9:16']],
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="t-label text-ink">
            Formats <span className="t-caption text-ink-muted">· {aspects.length} of {aspectKeys.length}</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quick.map(([label, keys]) =>
              keys.length ? (
                <button
                  key={label}
                  type="button"
                  onClick={() => onAspects(keys)}
                  className={`rounded-full border px-3 py-1 t-caption transition-colors ${
                    same(keys, aspects) ? 'border-white/40 bg-white/10 text-ink' : 'border-white/10 text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ) : null
            )}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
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
                  <span className="flex items-baseline gap-2">
                    <span className="font-mono t-label text-ink">{key}</span>
                    <span className="t-caption text-ink-muted">{info.label}</span>
                  </span>
                  <span className="block truncate t-caption text-ink-muted" title={info.where}>
                    {info.where}
                  </span>
                  {info.size ? (
                    <span className="block font-mono text-[10px] text-ink-muted/70">
                      {info.size[0]}×{info.size[1]}
                    </span>
                  ) : null}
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
