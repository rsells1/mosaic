import { Suspense, lazy, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Brain, Cpu, FileText, Film, Image as ImageIcon, Layers, Plus, Rocket } from 'lucide-react';
import { CAMPAIGN_STATUS, fetchCampaigns, fetchCatalog } from '@/lib/studio';
import { formatDate } from '@/lib/format';
import StudioStage from '@/components/studio/StudioStage';

const Hero3D = lazy(() => import('@/components/studio/Hero3D'));

const STEPS = [
  {
    icon: FileText,
    title: 'Drop the brief',
    text: 'PDF, deck, doc or a few lines. Opus reads it into audience, messages, offer and guardrails.',
  },
  {
    icon: Brain,
    title: 'Opus directs',
    text: 'A big idea, distinct concepts, then every ad written — copy, frame, motion, spoken line.',
  },
  {
    icon: Cpu,
    title: 'Routed to the best model',
    text: 'Each shot goes to the fal model that does it best, with automatic fallbacks.',
  },
  {
    icon: Layers,
    title: 'Hundreds of ads',
    text: 'Images and videos in every format, rendered in parallel. Export straight to your ad manager.',
  },
];

function CampaignCard({ campaign }) {
  const live = ['planning', 'rendering'].includes(campaign.status);
  const target = Number(campaign.target_count) || 0;
  const ready = Number(campaign.ready_count) || 0;
  return (
    <Link
      to={`/studio/${campaign.id}`}
      className="group block overflow-hidden rounded-card border border-white/[0.08] bg-white/[0.02] transition-all hover:-translate-y-0.5 hover:border-white/25 hover:shadow-overlay"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-[#1a1f3d] via-[#121218] to-[#2a1712]">
        {campaign.cover_url ? (
          <img
            src={campaign.cover_url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover opacity-90 transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full place-items-center">
            <Brain size={28} className="text-white/30" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent" />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 t-caption text-white backdrop-blur">
          {live ? <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-coral" /> : null}
          {CAMPAIGN_STATUS[campaign.status] || campaign.status}
        </span>
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 t-caption text-white/90">
          <span className="inline-flex items-center gap-1">
            <ImageIcon size={12} /> {campaign.image_count || 0}
          </span>
          <span className="inline-flex items-center gap-1">
            <Film size={12} /> {campaign.video_count || 0}
          </span>
          <span className="ml-auto font-mono">
            {ready}/{target} ready
          </span>
        </div>
      </div>
      <div className="p-4">
        <p className="truncate t-label text-ink">{campaign.name}</p>
        <p className="mt-0.5 line-clamp-1 t-caption text-ink-muted">
          {campaign.strategy?.big_idea || (campaign.platforms || []).join(', ')}
        </p>
        <p className="mt-2 t-caption text-ink-muted">{formatDate(campaign.created_date)}</p>
      </div>
    </Link>
  );
}

export default function AdStudio() {
  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['studio-campaigns'],
    queryFn: fetchCampaigns,
    refetchInterval: (query) =>
      (query.state.data || []).some((row) => ['planning', 'rendering'].includes(row.status)) ? 8000 : false,
  });
  const { data: catalog } = useQuery({ queryKey: ['studio-catalog'], queryFn: fetchCatalog, staleTime: 600000 });
  const bench = [...(catalog?.image_models || []), ...(catalog?.video_models || [])];
  const covers = useMemo(() => campaigns.map((row) => row.cover_url).filter(Boolean), [campaigns]);

  return (
    <StudioStage>
      <section className="relative px-5 pb-12 pt-12 md:px-10 md:pb-16 md:pt-20">
        <div className="absolute inset-y-0 right-0 hidden w-[58%] [mask-image:linear-gradient(to_right,transparent,black_30%)] lg:block" aria-hidden>
          <div className="absolute inset-0 bg-[radial-gradient(closest-side,rgba(47,91,255,0.22),transparent)]" />
          <Suspense fallback={null}>
            <Hero3D covers={covers} />
          </Suspense>
        </div>
        <div className="relative z-10 lg:max-w-[52%]">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 t-caption text-ink-muted">
          <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-coral" /> Ad Studio
        </span>
        <h1 className="t-display mt-6 max-w-[15ch] text-ink">
          A creative agency, <span className="studio-glow-text">in one prompt.</span>
        </h1>
        <p className="mt-5 max-w-[56ch] t-body text-ink-muted">
          Claude Opus directs. The best image and video models on fal shoot. You get image and video ads by the
          hundred — UGC creators, cinematic product films, typographic offers — every one built to convert.
        </p>
        <p className="mt-3 max-w-[56ch] t-body-sm text-ink-muted">
          Then open any ad in the <span className="text-ink">Studio</span>: split it into live layers,{' '}
          <span className="font-mono text-link">@mention</span> a layer to re-imagine it, and drop in chrome, glass
          and gold 3D elements.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            to="/studio/new"
            className="studio-cta inline-flex h-12 items-center gap-2 rounded-btn px-6 t-label text-white"
          >
            <Rocket size={18} /> Start a campaign
          </Link>
          {campaigns[0] ? (
            <Link
              to={`/studio/${campaigns[0].id}`}
              className="inline-flex h-12 items-center gap-2 rounded-btn border border-white/15 px-5 t-label text-ink hover:bg-white/[0.06]"
            >
              Open latest <ArrowRight size={16} />
            </Link>
          ) : null}
        </div>

        {bench.length ? (
          <div className="mt-12">
            <p className="font-mono t-caption tracking-[0.2em] text-ink-muted">ON THE BENCH</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {bench.map((model) => (
                <span
                  key={model.key}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 t-caption text-ink"
                >
                  {model.kind === 'video' ? <Film size={12} className="text-coral" /> : <ImageIcon size={12} className="text-link" />}
                  {model.label}
                  <span className="text-ink-muted">{model.vendor}</span>
                </span>
              ))}
            </div>
          </div>
        ) : null}
        </div>
      </section>

      <section className="grid gap-px border-y border-white/[0.06] bg-white/[0.06] sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <div key={step.title} className="bg-[#0d0d13] p-6">
            <div className="flex items-center justify-between">
              <step.icon size={18} className="text-ink" />
              <span className="font-mono t-caption text-ink-muted">0{index + 1}</span>
            </div>
            <p className="mt-6 t-label text-ink">{step.title}</p>
            <p className="mt-1.5 t-body-sm text-ink-muted">{step.text}</p>
          </div>
        ))}
      </section>

      <section className="px-5 py-10 md:px-10 md:py-12">
        <div className="flex items-end justify-between gap-4">
          <h2 className="t-h2 text-ink">Campaigns</h2>
          <Link to="/studio/new" className="inline-flex items-center gap-1.5 t-label text-link hover:underline">
            <Plus size={16} /> New
          </Link>
        </div>
        {isLoading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="aspect-[16/12] animate-pulse rounded-card bg-white/[0.04]" />
            ))}
          </div>
        ) : campaigns.length ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((campaign) => (
              <CampaignCard key={campaign.id} campaign={campaign} />
            ))}
          </div>
        ) : (
          <Link
            to="/studio/new"
            className="mt-6 flex flex-col items-center justify-center rounded-card border border-dashed border-white/15 px-6 py-16 text-center transition-colors hover:border-white/30"
          >
            <Rocket size={22} className="text-ink" />
            <p className="mt-3 t-label text-ink">Your first campaign is one brief away</p>
            <p className="mt-1 t-body-sm text-ink-muted">Start with a test batch of 12 and scale what wins.</p>
          </Link>
        )}
      </section>
    </StudioStage>
  );
}
