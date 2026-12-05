import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { fetchCreators } from '@/lib/api';

const MAX_CAST = 8;

export default function CastPicker({ value, onChange }) {
  const { data: creators = [], isLoading } = useQuery({
    queryKey: ['creators'],
    queryFn: () => fetchCreators({ limit: 60 }),
  });

  if (isLoading) {
    return (
      <div className="flex gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-16 w-16 animate-pulse rounded-full bg-white/[0.05]" />
        ))}
      </div>
    );
  }

  if (!creators.length) {
    return <p className="t-body-sm text-ink-muted">No AI creators yet — the director will cast the people it needs.</p>;
  }

  const flip = (id) =>
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id].slice(-MAX_CAST));

  return (
    <div className="no-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1 pb-1">
      {creators.map((creator) => {
        const on = value.includes(creator.id);
        return (
          <button
            key={creator.id}
            type="button"
            aria-pressed={on}
            onClick={() => flip(creator.id)}
            className="group w-[76px] shrink-0 text-center"
          >
            <span
              className={`relative mx-auto block h-[68px] w-[68px] overflow-hidden rounded-full border-2 transition-all ${
                on ? 'border-white studio-ring' : 'border-white/10 group-hover:border-white/40'
              }`}
            >
              {creator.avatar_image ? (
                <img src={creator.avatar_image} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="grid h-full place-items-center bg-white/[0.05] t-label text-ink">
                  {String(creator.name || '?').slice(0, 1)}
                </span>
              )}
              {on ? (
                <span className="absolute inset-0 grid place-items-center bg-black/40">
                  <Check size={20} strokeWidth={2.5} className="text-white" />
                </span>
              ) : null}
            </span>
            <span className="mt-2 block truncate t-caption text-ink">{creator.name}</span>
            <span className="block truncate t-caption text-ink-muted">{creator.vibe || creator.age_range || ''}</span>
          </button>
        );
      })}
    </div>
  );
}
