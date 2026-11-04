import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { fetchCreators, fetchFavorites, toggleFavorite } from '@/lib/api';
import { FILTER_GROUPS, matchesFilters } from '@/lib/creators';
import AngleBuilder from '@/components/creators/AngleBuilder';
import CreatorFilters from '@/components/creators/CreatorFilters';
import AuditionPanel from '@/components/casting/AuditionPanel';
import CastingField from '@/components/casting/CastingField';
import CompareTakes, { SHORTLIST_MAX } from '@/components/casting/CompareTakes';
import { useAudition } from '@/components/casting/useAudition';
import { useCastingField } from '@/components/casting/useCastingField';

const VIBES = [
  ['all', 'All'],
  ['bestie', 'Bestie'],
  ['energetic', 'Energetic'],
  ['calm', 'Calm'],
  ['funny', 'Funny'],
  ['expert', 'Expert'],
];

const MORE_GROUPS = FILTER_GROUPS.filter((group) => group.key !== 'vibe');
const emptyFilters = Object.fromEntries(MORE_GROUPS.map((group) => [group.key, []]));
const INITIAL_LINE = 'Okay, here is the one thing to know about this.';
const SHORTLIST_KEY = 'mosaic-casting-shortlist';

function readShortlist() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SHORTLIST_KEY) || '[]');
    return Array.isArray(saved) ? saved.slice(0, SHORTLIST_MAX) : [];
  } catch {
    return [];
  }
}

function saveShortlist(ids) {
  try {
    window.localStorage.setItem(SHORTLIST_KEY, JSON.stringify(ids));
  } catch {
    // The shortlist still works for this visit without storage.
  }
}

export default function Creators() {
  const { data: creators = [], isLoading } = useQuery({
    queryKey: ['creators'],
    queryFn: () => fetchCreators({ limit: 200 }),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-[44px] w-56 animate-pulse rounded-btn bg-tint" />
        <div className="h-[720px] animate-pulse rounded-panel border border-line bg-tint" />
      </div>
    );
  }

  if (creators.length === 0) {
    return (
      <div className="rounded-panel border border-line bg-raised p-10 text-center">
        <p className="t-h3 text-ink">No AI creators yet</p>
        <div className="mt-4 flex justify-center">
          <AngleBuilder />
        </div>
      </div>
    );
  }

  return <CastingRoom creators={creators} />;
}

function CastingRoom({ creators }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [vibe, setVibe] = useState('all');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(emptyFilters);
  const [showMore, setShowMore] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [energy, setEnergy] = useState('natural');
  const [setting, setSetting] = useState('own');
  const [shortlistIds, setShortlistIds] = useState(readShortlist);

  const { data: favorites = [] } = useQuery({
    queryKey: ['creator-favorites'],
    queryFn: fetchFavorites,
  });

  const matches = useMemo(
    () =>
      creators.map(
        (creator) =>
          (vibe === 'all' || creator.vibe === vibe) &&
          (!onlyFavorites || favorites.includes(creator.id)) &&
          matchesFilters(creator, filters, query)
      ),
    [creators, vibe, onlyFavorites, favorites, filters, query]
  );

  const audition = useAudition(INITIAL_LINE);
  const energyRef = useRef(energy);
  energyRef.current = energy;
  const field = useCastingField(creators.length, matches, {
    onFocusSettled: (index) => audition.typeOut(creators[index].id, energyRef.current),
  });

  // After a filter change, glide to the nearest match. Skips the first render so it can't
  // cancel the intro.
  const filterKey = matches.map((match) => (match ? 1 : 0)).join('');
  const firstFilter = useRef(true);
  useEffect(() => {
    if (firstFilter.current) {
      firstFilter.current = false;
      return;
    }
    field.recenter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  const byId = useMemo(() => new Map(creators.map((creator, index) => [creator.id, { creator, index }])), [creators]);
  const shortlist = shortlistIds.map((id) => byId.get(id)?.creator).filter(Boolean);
  const sel = creators[field.focus];
  const inShortlist = shortlistIds.includes(sel.id);

  const changeShortlist = (update) => {
    setShortlistIds((list) => {
      const next = update(list);
      saveShortlist(next);
      return next;
    });
  };
  const toggleShortlist = () =>
    changeShortlist((list) => {
      if (list.includes(sel.id)) return list.filter((id) => id !== sel.id);
      if (list.length < SHORTLIST_MAX) return [...list, sel.id];
      return [...list.slice(1), sel.id]; // full: the oldest pick drops off
    });

  const playAll = async () => {
    for (const creator of shortlist) {
      // Stops at the first take that fails or that something else interrupts.
      // eslint-disable-next-line no-await-in-loop
      const finished = await audition.speak(creator.id, energy);
      if (!finished) break;
    }
  };

  const onToggleFilter = (key, value) => {
    setFilters((prev) => {
      const current = prev[key] || [];
      return {
        ...prev,
        [key]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
      };
    });
  };
  const clearFilters = () => {
    setVibe('all');
    setQuery('');
    setFilters(emptyFilters);
    setOnlyFavorites(false);
  };

  const onFavorite = async () => {
    await toggleFavorite(sel.id, favorites.includes(sel.id));
    queryClient.invalidateQueries({ queryKey: ['creator-favorites'] });
  };

  const cast = () => {
    audition.stop();
    const params = new URLSearchParams({ creator: sel.id });
    if (audition.line.trim()) params.set('line', audition.line.trim());
    if (energy !== 'natural') params.set('energy', energy);
    if (setting !== 'own') params.set('setting', setting);
    navigate(`/create?${params.toString()}`);
  };

  const vibeCounts = useMemo(() => {
    const counts = { all: creators.length };
    creators.forEach((creator) => {
      counts[creator.vibe] = (counts[creator.vibe] || 0) + 1;
    });
    return counts;
  }, [creators]);

  const moreCount = Object.values(filters).reduce((sum, list) => sum + list.length, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="t-h1 text-ink">AI creators</h1>
          <span className="t-body-sm text-ink-muted">
            {creators.length} AI creators on the roster · every one is labeled as an AI creator
          </span>
        </div>
        <div role="group" aria-label="Filter by vibe" className="flex flex-wrap gap-2">
          {VIBES.map(([id, label]) => {
            const on = id === vibe;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => setVibe(id)}
                className={`inline-flex h-11 items-center gap-2 rounded-btn border px-3.5 t-label transition-colors ${
                  on ? 'border-ink bg-ink text-canvas' : 'border-line bg-raised text-ink hover:border-ink-muted'
                }`}
              >
                {label}
                <span className={`t-caption ${on ? 'text-canvas/70' : 'text-ink-muted'}`}>{vibeCounts[id] || 0}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            className="field pl-9"
            placeholder="Search creators, niches, vibes…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search AI creators"
          />
        </label>
        <button
          type="button"
          aria-pressed={onlyFavorites}
          onClick={() => setOnlyFavorites((value) => !value)}
          className={`inline-flex h-11 items-center rounded-btn border px-3.5 t-label transition-colors ${
            onlyFavorites ? 'border-ink bg-ink text-canvas' : 'border-line bg-raised text-ink hover:border-ink-muted'
          }`}
        >
          Favorites · {favorites.length}
        </button>
        <button
          type="button"
          aria-expanded={showMore}
          onClick={() => setShowMore((value) => !value)}
          className="inline-flex h-11 items-center gap-2 rounded-btn border border-line bg-raised px-3.5 t-label text-ink transition-colors hover:border-ink-muted"
        >
          <SlidersHorizontal size={16} strokeWidth={1.75} />
          More filters{moreCount ? ` · ${moreCount}` : ''}
        </button>
        <AngleBuilder />
      </div>

      {showMore ? (
        <div className="rounded-card border border-line bg-raised p-4">
          <CreatorFilters
            groups={MORE_GROUPS}
            filters={filters}
            onToggle={onToggleFilter}
            onClear={() => setFilters(emptyFilters)}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-start gap-6">
        <CastingField
          creators={creators}
          field={field}
          visibleCount={matches.filter(Boolean).length}
          onClearFilters={clearFilters}
        />
        <AuditionPanel
          creator={sel}
          audition={audition}
          energy={energy}
          setEnergy={setEnergy}
          setting={setting}
          setSetting={setSetting}
          inShortlist={inShortlist}
          shortlistFull={shortlist.length >= SHORTLIST_MAX}
          onToggleShortlist={toggleShortlist}
          favorite={favorites.includes(sel.id)}
          onFavorite={onFavorite}
          onCast={cast}
        />
      </div>

      <CompareTakes
        shortlist={shortlist}
        audition={audition}
        energy={energy}
        onPlayAll={playAll}
        onFocus={(creator) => field.centerOn(byId.get(creator.id).index)}
        onRemove={(creator) => changeShortlist((list) => list.filter((id) => id !== creator.id))}
      />
    </div>
  );
}
