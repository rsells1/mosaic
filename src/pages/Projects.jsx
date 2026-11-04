import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Download, LayoutGrid, Plus, RotateCcw } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke, listOf } from '@/lib/api';
import { buildReelProjects } from '@/lib/reelProjects';
import { CREDITS_PER_VIDEO } from '@/lib/formats';
import Btn from '@/components/Btn';
import VideoPlayerDialog from '@/components/VideoPlayerDialog';
import CreatorAvatar from '@/components/projects/CreatorAvatar';
import ProjectReel from '@/components/projects/ProjectReel';
import ProjectTimeline from '@/components/projects/ProjectTimeline';
import TakeSlot from '@/components/projects/TakeSlot';
import { useReel } from '@/components/projects/useReel';
import { Mark } from '@/components/brand/Logo';
import { useToast } from '@/components/ui/use-toast';

const STATUS_FILTERS = [
  ['all', 'All'],
  ['ready', 'Ready'],
  ['rendering', 'Rendering'],
  ['draft', 'Drafts'],
  ['failed', 'Failed'],
];

const plural = (n, word) => `${n} ${n === 1 ? word : `${word}s`}`;

function useReelData() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: async () =>
      listOf(await base44.entities.Project.filter({}, { sort: '-created_date', limit: 60 })),
    refetchInterval: (query) =>
      (query.state.data || []).some((row) => row.status === 'generating') ? 6000 : false,
  });

  const projectIds = useMemo(() => projects.map((row) => row.id), [projects]);
  const hasRendering = projects.some((row) => row.status === 'generating');

  const { data: jobs = [] } = useQuery({
    queryKey: ['project-jobs', projectIds.join()],
    enabled: projectIds.length > 0,
    refetchInterval: hasRendering ? 6000 : false,
    queryFn: async () =>
      listOf(
        await base44.entities.VideoJob.filter(
          { project_id: { $in: projectIds } },
          { sort: 'created_date', limit: 300 }
        )
      ),
  });

  const { data: details } = useQuery({
    queryKey: ['project-details', projectIds.join()],
    enabled: projectIds.length > 0,
    queryFn: async () => {
      const unique = (key) => [...new Set(projects.map((row) => row[key]).filter(Boolean))];
      const [scripts, products, creators, brands] = await Promise.all([
        base44.entities.Script.filter({ project_id: { $in: projectIds } }, { limit: 300 }),
        base44.entities.Product.filter({ id: { $in: unique('product_id') } }, { limit: 100 }),
        base44.entities.Creator.filter({ id: { $in: unique('creator_id') } }, { limit: 100 }),
        base44.entities.Brand.list({ sort: '-created_date', limit: 50 }).catch(() => []),
      ]);
      return {
        scripts: listOf(scripts),
        products: listOf(products),
        creators: listOf(creators),
        brands: listOf(brands),
      };
    },
  });

  const items = useMemo(
    () => buildReelProjects({ projects, jobs, ...(details || {}) }),
    [projects, jobs, details]
  );

  return { items, isLoading };
}

export default function Projects() {
  const { items: projects, isLoading } = useReelData();
  const [creatorFilter, setCreatorFilter] = useState('all');
  const [status, setStatus] = useState('all');

  const items = useMemo(
    () =>
      projects.filter(
        (row) =>
          (creatorFilter === 'all' || row.creatorId === creatorFilter) &&
          (status === 'all' || row.status === status)
      ),
    [projects, creatorFilter, status]
  );

  // Exclusive filters: picking one resets the other, so a pick always has results.
  const pickCreator = (id) => {
    setStatus('all');
    setCreatorFilter(id === creatorFilter && id !== 'all' ? 'all' : id);
  };
  const pickStatus = (id) => {
    setCreatorFilter('all');
    setStatus(id);
  };
  const resetFilters = () => {
    setCreatorFilter('all');
    setStatus('all');
  };

  const { cast, statusCounts, videosMade } = useMemo(() => {
    const byCreator = new Map();
    const counts = { all: projects.length, ready: 0, rendering: 0, draft: 0, failed: 0 };
    let videos = 0;
    projects.forEach((row) => {
      counts[row.status] += 1;
      videos += row.done;
      if (!row.creatorId) return;
      const entry = byCreator.get(row.creatorId) || { creator: row.creator, id: row.creatorId, count: 0 };
      entry.creator = entry.creator || row.creator;
      entry.count += 1;
      byCreator.set(row.creatorId, entry);
    });
    return {
      cast: [...byCreator.values()].sort((a, b) => b.count - a.count),
      statusCounts: counts,
      videosMade: videos,
    };
  }, [projects]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-[44px] w-48 animate-pulse rounded-btn bg-tint" />
        <div className="h-[700px] animate-pulse rounded-panel border border-line bg-tint" />
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div>
        <h1 className="t-h1 text-ink">Projects</h1>
        <div className="mt-8 rounded-panel border border-line bg-raised px-6 py-16 text-center">
          <div className="flex justify-center">
            <Mark size={44} />
          </div>
          <h2 className="mt-6 t-h2 text-ink">No projects yet</h2>
          <p className="mx-auto mt-2 max-w-[42ch] t-body-sm text-ink-muted">
            Paste a product link and Mosaic writes three ad scripts, then renders them as vertical
            videos.
          </p>
          <Btn as={Link} to="/create" className="mt-6">
            Make your first video
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="t-h1 text-ink">Projects</h1>
          <p role="status" className="flex items-center gap-2 t-body-sm text-ink-muted">
            {statusCounts.rendering > 0 ? <span className="reel-live h-2 w-2 shrink-0 rounded-full bg-brand" /> : null}
            {plural(projects.length, 'project')} · {plural(videosMade, 'video')} made ·{' '}
            {statusCounts.rendering} rendering now
          </p>
        </div>
        <Btn as={Link} to="/create">
          <Plus size={18} strokeWidth={1.75} />
          New project
        </Btn>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 max-w-full flex-1 flex-col gap-2.5">
          <span className="t-caption text-ink-muted">Your cast</span>
          <div role="group" aria-label="Filter by AI creator" className="no-scrollbar -m-1 flex gap-3 overflow-x-auto p-1">
            <CastButton
              on={creatorFilter === 'all'}
              label="All"
              aria="All AI creators"
              onClick={() => pickCreator('all')}
            >
              <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-raised text-ink">
                <LayoutGrid size={22} strokeWidth={1.75} />
              </span>
            </CastButton>
            {cast.map(({ id, creator, count }) => {
              const on = creatorFilter === id;
              const name = creator?.name || 'AI creator';
              return (
                <CastButton
                  key={id}
                  on={on}
                  dim={creatorFilter !== 'all' && !on}
                  label={name.split(/\s+/)[0]}
                  aria={`${name}, AI creator, ${plural(count, 'project')}`}
                  onClick={() => pickCreator(id)}
                >
                  <CreatorAvatar creator={creator} size={52} />
                </CastButton>
              );
            })}
          </div>
        </div>
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
          {STATUS_FILTERS.filter(([id]) => id !== 'failed' || statusCounts.failed > 0).map(([id, label]) => {
            const on = id === status;
            const empty = statusCounts[id] === 0;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                disabled={empty}
                onClick={() => !on && pickStatus(id)}
                className={`inline-flex h-11 items-center gap-2 rounded-btn border px-3.5 t-label transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  on ? 'border-ink bg-ink text-canvas' : 'border-line bg-raised text-ink hover:border-ink-muted'
                }`}
              >
                {label}
                <span className={`t-caption ${on ? 'text-canvas/70' : 'text-ink-muted'}`}>{statusCounts[id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {items.length > 0 ? (
        <ReelBody key={`${creatorFilter}|${status}`} items={items} projects={projects} />
      ) : (
        <div className="rounded-panel border border-line bg-raised px-6 py-16 text-center">
          <p className="t-h3 text-ink">Nothing here right now</p>
          <Btn variant="secondary" onClick={resetFilters} className="mt-4">
            Show all projects
          </Btn>
        </div>
      )}

      <p className="t-caption text-ink-muted">AI-generated · every creator here is an AI creator</p>
    </div>
  );
}

function ReelBody({ items, projects }) {
  const reel = useReel(items.length);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [player, setPlayer] = useState(null);
  const [regenerating, setRegenerating] = useState(null);

  const sel = items[reel.active];
  const creator = sel.creator;
  const ready = sel.takes.filter((take) => take.state === 'video');
  const together = sel.creatorId ? projects.filter((row) => row.creatorId === sel.creatorId).length : 0;

  const download = (url, index) => {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `mosaic-${index + 1}.mp4`;
    anchor.target = '_blank';
    anchor.rel = 'noreferrer';
    anchor.click();
  };

  const tryAnotherHook = async (take) => {
    setRegenerating(take.id);
    try {
      await invoke('regenerateVideo', { script_id: take.scriptId });
      queryClient.invalidateQueries({ queryKey: ['account'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      // Renders advance while the project page is open, so go there.
      navigate(`/projects/${sel.id}`);
    } catch (error) {
      toast({
        title: 'That did not start',
        description: errorMessage(error, 'Try again in a moment.'),
        variant: 'destructive',
      });
      setRegenerating(null);
    }
  };

  const facts = [
    ['Product', sel.productTitle],
    ['Format', sel.format],
    ['Projects together', String(together)],
    ...(sel.brandName ? [['Brand kit', sel.brandName]] : []),
  ];

  return (
    <>
      <ProjectReel projects={items} reel={reel} onPlay={setPlayer} />
      <ProjectTimeline projects={items} reel={reel} />

      <section aria-label="Selected project" className="flex flex-wrap items-stretch gap-6">
        <article className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 rounded-card border border-line bg-raised p-6">
          <span className="t-caption text-ink-muted">Starring</span>
          <div className="flex items-center gap-4">
            <CreatorAvatar
              creator={creator}
              size={88}
              className="shadow-[0_0_0_3px_var(--bg-raised),0_0_0_5px_var(--brand)]"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="t-h2 text-ink">{creator?.name || 'AI creator'}</span>
              <span className="t-body-sm text-ink-muted">
                AI creator{creator?.tagline ? ` · ${creator.tagline}` : ''}
              </span>
            </div>
          </div>
          {creator?.voice_style ? (
            <p className="t-body text-ink first-letter:uppercase">{creator.voice_style.replace(/\.+\s*$/, '')}.</p>
          ) : null}
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
            {facts.map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="t-caption text-ink-muted">{key}</dt>
                <dd className="m-0 break-words t-body-sm text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          {creator ? (
            <Link
              to={`/create?creator=${creator.id}`}
              className="mt-auto inline-flex min-h-11 items-center gap-1 self-start t-label text-link underline-offset-2 hover:underline"
            >
              Cast {creator.name.split(/\s+/)[0]} in a new project
              <ArrowRight size={16} strokeWidth={1.75} />
            </Link>
          ) : null}
        </article>

        <article className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 rounded-card border border-line bg-raised p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="t-h3 text-ink">Videos in this project</h2>
            <div className="flex flex-wrap gap-2">
              <Btn
                as={Link}
                to={`/projects/${sel.id}`}
                variant="secondary"
                className="border-ink bg-ink text-canvas hover:shadow-none hover:opacity-90"
              >
                Open project
              </Btn>
              <Btn
                variant="secondary"
                disabled={ready.length === 0}
                onClick={() =>
                  ready.forEach((take, index) =>
                    setTimeout(() => download(take.videoUrl, index), index * 400)
                  )
                }
              >
                <Download size={16} strokeWidth={1.75} />
                Download all
              </Btn>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(170px,1fr))]">
            {sel.takes.map((take, j) => (
              <div key={take.id} className="flex min-w-0 flex-col gap-2.5">
                <div className="relative aspect-[9/16] w-full rounded-card">
                  {take.state === 'video' ? (
                    <button
                      type="button"
                      aria-label={`Play take ${j + 1}`}
                      onClick={() => setPlayer(take.videoUrl)}
                      className="absolute inset-0 rounded-card transition-shadow duration-200 hover:shadow-hover"
                    >
                      <TakeSlot take={take} creator={creator} index={j} total={sel.takes.length} compact />
                    </button>
                  ) : (
                    <TakeSlot take={take} creator={creator} index={j} total={sel.takes.length} compact />
                  )}
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="t-caption text-ink-muted">
                    Take {j + 1}
                    {take.hook ? ' · hook' : ''}
                  </span>
                  {take.hook ? <span className="t-label text-ink">“{take.hook}”</span> : null}
                </div>
                {take.state === 'video' ? (
                  <div className="mt-auto flex flex-col items-start gap-1">
                    <button
                      type="button"
                      onClick={() => download(take.videoUrl, j)}
                      className="inline-flex min-h-8 items-center gap-1.5 t-caption text-ink-muted transition-colors hover:text-ink"
                    >
                      <Download size={14} strokeWidth={1.75} />
                      Download
                    </button>
                    {take.scriptId ? (
                      <button
                        type="button"
                        disabled={Boolean(regenerating)}
                        onClick={() => tryAnotherHook(take)}
                        className="inline-flex min-h-8 items-center gap-1.5 text-left t-caption text-ink-muted transition-colors hover:text-ink disabled:opacity-40"
                      >
                        <RotateCcw size={14} strokeWidth={1.75} className="shrink-0" />
                        {regenerating === take.id
                          ? 'Starting…'
                          : `Try another hook · ${CREDITS_PER_VIDEO} credits`}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </article>
      </section>

      <VideoPlayerDialog
        videoUrl={player}
        open={Boolean(player)}
        onOpenChange={(open) => !open && setPlayer(null)}
      />
    </>
  );
}

function CastButton({ on, dim = false, label, aria, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      aria-label={aria}
      className="group flex w-[60px] shrink-0 flex-col items-center gap-1.5 bg-transparent p-0 pt-1 text-ink"
    >
      <span
        className={`block rounded-full transition-transform duration-200 group-hover:-translate-y-[3px] ${
          on
            ? 'shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--brand)]'
            : 'shadow-[0_0_0_1px_var(--line)]'
        } ${dim ? 'opacity-55' : ''}`}
      >
        {children}
      </span>
      <span className={`max-w-full truncate t-caption ${on ? 'text-ink' : 'text-ink-muted'}`}>{label}</span>
    </button>
  );
}
