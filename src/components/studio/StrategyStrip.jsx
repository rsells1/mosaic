import { Sparkles } from 'lucide-react';
import { DIRECTION_ICONS } from '@/components/studio/icons';

export default function StrategyStrip({ campaign, counts, active, onConcept }) {
  const strategy = campaign?.strategy || {};
  const concepts = Array.isArray(campaign?.concepts) ? campaign.concepts : [];

  if (!strategy.big_idea && !concepts.length) {
    return (
      <div className="studio-panel relative overflow-hidden rounded-card p-6">
        <div className="studio-scan pointer-events-none absolute inset-0" />
        <p className="relative inline-flex items-center gap-2 t-label text-ink">
          <Sparkles size={15} className="text-link" /> Opus is reading the brief and writing the strategy…
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {strategy.big_idea ? (
        <div className="studio-panel rounded-card p-5 md:p-6">
          <p className="font-mono t-caption tracking-[0.2em] text-ink-muted">THE BIG IDEA</p>
          <p className="mt-2 max-w-[60ch] t-h3 text-ink">{strategy.big_idea}</p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {[
              ['Insight', strategy.audience_insight],
              ['Tension', strategy.tension],
              ['Positioning', strategy.positioning],
            ]
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <p className="t-caption uppercase tracking-[0.14em] text-ink-muted">{label}</p>
                  <p className="mt-1 t-body-sm text-ink">{value}</p>
                </div>
              ))}
          </div>
        </div>
      ) : null}

      {concepts.length ? (
        <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
          {concepts.map((concept) => {
            const Icon = DIRECTION_ICONS[concept.direction] || Sparkles;
            const on = active === concept.index;
            return (
              <button
                key={concept.index}
                type="button"
                onClick={() => onConcept(on ? null : concept.index)}
                className={`w-[260px] shrink-0 rounded-card border p-4 text-left transition-all ${
                  on ? 'studio-ring border-transparent bg-white/[0.07]' : 'border-white/[0.08] bg-white/[0.02] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-2 t-label text-ink">
                    <Icon size={14} className="shrink-0" />
                    <span className="truncate">{concept.name}</span>
                  </span>
                  <span className="font-mono t-caption text-ink-muted">{counts?.[concept.index] || 0}</span>
                </div>
                <p className="mt-2 line-clamp-2 t-body-sm text-ink">“{concept.hook}”</p>
                <p className="mt-1.5 line-clamp-2 t-caption text-ink-muted">{concept.angle}</p>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
