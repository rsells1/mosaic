import { Check, Sparkles } from 'lucide-react';
import { DIRECTION_ICONS } from '@/components/studio/icons';

export default function DirectionGrid({ directions = [], value, onChange }) {
  const auto = value.length === 0;
  const flip = (key) => onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      <button
        type="button"
        aria-pressed={auto}
        onClick={() => onChange([])}
        className={`relative rounded-card border p-4 text-left transition-all ${
          auto ? 'studio-ring border-transparent bg-gradient-to-br from-brand/30 to-coral/20' : 'border-white/10 bg-white/[0.02] hover:border-white/25'
        }`}
      >
        <Sparkles size={18} className="text-ink" />
        <p className="mt-3 t-label text-ink">Opus decides</p>
        <p className="mt-1 line-clamp-2 t-caption text-ink-muted">The director picks the mix that fits the brief.</p>
      </button>
      {directions.map((direction) => {
        const Icon = DIRECTION_ICONS[direction.key] || Sparkles;
        const on = value.includes(direction.key);
        return (
          <button
            key={direction.key}
            type="button"
            aria-pressed={on}
            onClick={() => flip(direction.key)}
            className={`group relative rounded-card border p-4 text-left transition-all ${
              on ? 'studio-ring border-transparent bg-white/[0.07]' : 'border-white/10 bg-white/[0.02] hover:border-white/25'
            }`}
          >
            <Icon size={18} className={on ? 'text-ink' : 'text-ink-muted group-hover:text-ink'} />
            <p className="mt-3 t-label text-ink">{direction.label}</p>
            <p className="mt-1 line-clamp-2 t-caption text-ink-muted">{direction.hint}</p>
            {on ? (
              <span className="absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full bg-white text-[#0b0b10]">
                <Check size={12} strokeWidth={3} />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
