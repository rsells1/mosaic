import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, Search, UserX } from 'lucide-react';
import { fetchCreators } from '@/lib/api';
import { cn } from '@/lib/utils';

export function useCreatorLibrary() {
  return useQuery({ queryKey: ['creators', 'library'], queryFn: () => fetchCreators({ limit: 200 }), staleTime: 300000 });
}

export function matchesCreator(creator, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [creator.name, creator.vibe, creator.age_range, creator.gender, creator.look, ...(creator.niche_tags || [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(q);
}

// One creator from the library for one ad: search by name, vibe or look, or
// leave the ad without a fixed person.
export default function CreatorSelect({ value, onChange, allowNone = true, className = '' }) {
  const { data: creators = [], isLoading } = useCreatorLibrary();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => creators.filter((creator) => matchesCreator(creator, query)), [creators, query]);
  const current = creators.find((creator) => creator.id === value);

  return (
    <div className={cn('rounded-card border border-white/10 bg-white/[0.02] p-3', className)}>
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${creators.length || ''} creators by name, vibe or look`}
            className="h-9 w-full rounded-btn border border-white/10 bg-black/20 pl-8 pr-3 t-body-sm text-ink placeholder:text-ink-muted outline-none focus:border-white/30"
          />
        </div>
        <Link to="/creators" className="shrink-0 t-caption text-ink-muted underline-offset-2 hover:text-ink hover:underline">
          Library
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-3 flex gap-3">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-14 w-14 animate-pulse rounded-full bg-white/[0.05]" />
          ))}
        </div>
      ) : (
        <div className="no-scrollbar mt-3 flex max-h-[232px] flex-wrap gap-x-2 gap-y-3 overflow-y-auto">
          {allowNone ? (
            <Tile on={!value} onClick={() => onChange('')} label="No creator" sub="Director casts">
              <UserX size={18} className="text-ink-muted" />
            </Tile>
          ) : null}
          {shown.map((creator) => (
            <Tile
              key={creator.id}
              on={creator.id === value}
              onClick={() => onChange(creator.id === value && allowNone ? '' : creator.id)}
              label={creator.name}
              sub={creator.vibe || creator.age_range || ''}
            >
              {creator.avatar_image ? (
                <img src={creator.avatar_image} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="t-label text-ink">{String(creator.name || '?').slice(0, 1)}</span>
              )}
            </Tile>
          ))}
          {!shown.length ? (
            <p className="w-full py-3 text-center t-caption text-ink-muted">
              {creators.length ? 'No creator matches that.' : 'Your creator library is empty.'}
            </p>
          ) : null}
        </div>
      )}
      {current ? (
        <p className="mt-2 t-caption text-ink-muted">
          <span className="text-ink">{current.name}</span> will be in this ad, face and look kept from their reference photo.
        </p>
      ) : null}
    </div>
  );
}

function Tile({ on, onClick, label, sub, children }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="group w-[64px] shrink-0 text-center">
      <span
        className={cn(
          'relative mx-auto grid h-14 w-14 place-items-center overflow-hidden rounded-full border-2 bg-white/[0.05] transition-all',
          on ? 'studio-ring border-white' : 'border-white/10 group-hover:border-white/40'
        )}
      >
        {children}
        {on ? (
          <span className="absolute inset-0 grid place-items-center bg-black/40">
            <Check size={18} strokeWidth={2.5} className="text-white" />
          </span>
        ) : null}
      </span>
      <span className="mt-1.5 block truncate t-caption text-ink">{label}</span>
      {sub ? <span className="block truncate text-[10px] text-ink-muted">{sub}</span> : null}
    </button>
  );
}
