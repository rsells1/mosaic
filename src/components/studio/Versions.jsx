import { History } from 'lucide-react';

// Every picture the director made for this ad. Pick one to look at it large;
// from there it can be taken into Studio and built on.
export default function Versions({ versions, selected, onSelect }) {
  if (versions.length < 2) return null;
  return (
    <div className="rounded-card border border-white/10 bg-white/[0.02] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 t-caption uppercase tracking-[0.14em] text-ink-muted">
          <History size={13} /> Versions · {versions.length}
        </span>
        <span className="t-caption text-ink-muted">Pick one to build on in Studio</span>
      </div>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {versions.map((version) => {
          const active = selected ? selected === version.url : version.current;
          return (
            <button
              key={version.url}
              type="button"
              title={version.note || version.label}
              onClick={() => onSelect(version.current ? '' : version.url)}
              className={`relative h-24 w-[68px] shrink-0 overflow-hidden rounded-btn border bg-black/40 transition ${
                active ? 'border-link ring-2 ring-link/50' : 'border-white/10 hover:border-white/30'
              }`}
            >
              <img src={version.url} alt={version.label} className="h-full w-full object-cover" loading="lazy" />
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-1 py-0.5 text-[9px] text-white">{version.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
