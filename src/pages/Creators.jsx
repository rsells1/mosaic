import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { fetchCreators, fetchFavorites, toggleFavorite } from '@/lib/api';
import { FILTER_GROUPS, matchesFilters } from '@/lib/creators';
import CreatorCard from '@/components/creators/CreatorCard';
import CreatorFilters from '@/components/creators/CreatorFilters';
import CreatorPanel from '@/components/creators/CreatorPanel';
import AngleBuilder from '@/components/creators/AngleBuilder';
import Btn from '@/components/Btn';

const emptyFilters = Object.fromEntries(FILTER_GROUPS.map((group) => [group.key, []]));

export default function Creators() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(emptyFilters);
  const [selectedId, setSelectedId] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const { data: creators = [], isLoading } = useQuery({
    queryKey: ['creators'],
    queryFn: () => fetchCreators({ limit: 200 }),
  });

  const { data: favorites = [] } = useQuery({
    queryKey: ['creator-favorites'],
    queryFn: fetchFavorites,
  });

  const visible = useMemo(() => {
    return creators.filter((creator) => {
      if (onlyFavorites && !favorites.includes(creator.id)) return false;
      return matchesFilters(creator, filters, query);
    });
  }, [creators, favorites, filters, query, onlyFavorites]);

  const selected = creators.find((creator) => creator.id === selectedId) || null;

  const onToggle = (key, value) => {
    setFilters((prev) => {
      const current = prev[key] || [];
      return {
        ...prev,
        [key]: current.includes(value)
          ? current.filter((item) => item !== value)
          : [...current, value],
      };
    });
  };

  const onFavorite = async (creatorId) => {
    await toggleFavorite(creatorId, favorites.includes(creatorId));
    queryClient.invalidateQueries({ queryKey: ['creator-favorites'] });
  };

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-h1 text-ink">Creators</h1>
          <p className="mt-2 t-body-sm text-ink-muted">
            Cast an AI creator in your ad. Everyone here is labeled AI creator, so nobody mistakes them
            for a real person.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <AngleBuilder />
          <Btn as={Link} to="/create">
            Create an ad
          </Btn>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 min-w-[220px]">
          <Search
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            className="field pl-9"
            placeholder="Search by name, niche or vibe"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search creators"
          />
        </label>
        <button
          type="button"
          aria-pressed={onlyFavorites}
          onClick={() => setOnlyFavorites((value) => !value)}
          className={`rounded-chip border px-3 py-2 t-label transition-colors ${
            onlyFavorites
              ? 'border-transparent bg-ink text-white'
              : 'border-line bg-raised text-ink-muted hover:text-ink'
          }`}
        >
          Favorites · {favorites.length}
        </button>
      </div>

      <div className="grid gap-7 lg:grid-cols-[228px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <CreatorFilters
            filters={filters}
            onToggle={onToggle}
            onClear={() => setFilters(emptyFilters)}
          />
        </aside>

        <div>
          <p className="t-caption text-ink-muted">
            {isLoading ? 'Loading creators…' : `${visible.length} of ${creators.length} creators`}
          </p>

          {visible.length === 0 && !isLoading ? (
            <div className="mt-4 rounded-card border border-line bg-raised p-8 text-center">
              <p className="t-label text-ink">No creators match those filters</p>
              <p className="mt-1 t-body-sm text-ink-muted">
                Clear a filter or two and the library comes back.
              </p>
              <div className="mt-4 flex justify-center">
                <Btn
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFilters(emptyFilters);
                    setQuery('');
                    setOnlyFavorites(false);
                  }}
                >
                  Clear everything
                </Btn>
              </div>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-4">
              {visible.map((creator) => (
                <CreatorCard
                  key={creator.id}
                  creator={creator}
                  favorite={favorites.includes(creator.id)}
                  onOpen={() => setSelectedId(creator.id)}
                  onFavorite={() => onFavorite(creator.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <CreatorPanel
        key={selected?.id || 'none'}
        creator={selected}
        open={Boolean(selected)}
        favorite={Boolean(selected && favorites.includes(selected.id))}
        onFavorite={() => selected && onFavorite(selected.id)}
        onClose={() => setSelectedId('')}
      />
    </div>
  );
}