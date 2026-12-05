import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Search } from 'lucide-react';
import { matchesCreator, useCreatorLibrary } from '@/components/studio/CreatorSelect';

const MAX_CAST = 8;

export default function CastPicker({ value, onChange }) {
  const { data: creators = [], isLoading } = useCreatorLibrary();
  const [query, setQuery] = useState('');
  // Picked creators stay in front so a search never hides who is cast.
  const shown = useMemo(() => {
    const picked = creators.filter((creator) => value.includes(creator.id));
    const rest = creators.filter((creator) => !value.includes(creator.id) && matchesCreator(creator, query));
    return [...picked, ...rest];
  }, [creators, value, query]);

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
    return (
      <p className="t-body-sm text-ink-muted">
        No creators in your library yet — the director will cast the people it needs.{' '}
        <Link to="/creators" className="text-ink underline underline-offset-2">
          Open the creator library
        </Link>
      </p>
    );
  }

  const flip = (id) =>
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id].slice(-MAX_CAST));

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${creators.length} creators by name, vibe, niche or look`}
            className="h-10 w-full rounded-btn border border-white/10 bg-white/[0.03] pl-9 pr-3 t-body-sm text-ink placeholder:text-ink-muted outline-none focus:border-white/30"
          />
        </div>
        <span className="t-caption text-ink-muted">
          {value.length}/{MAX_CAST}
        </span>
      </div>
    <div className="no-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1 pb-1">
      {shown.map((creator) => {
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
    </div>
  );
}
