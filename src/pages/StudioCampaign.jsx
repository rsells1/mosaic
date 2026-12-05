import { useCallback, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, FileSpreadsheet, Film, Heart, Image as ImageIcon, Loader2, Plus, Wand2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke } from '@/lib/api';
import {
  ACTIVE,
  CAMPAIGN_STATUS,
  creativeMedia,
  creativesCsv,
  downloadFile,
  downloadText,
  fetchCampaign,
  fetchCatalog,
  fetchCreatives,
  fileSafe,
} from '@/lib/studio';
import { useToast } from '@/components/ui/use-toast';
import StudioStage from '@/components/studio/StudioStage';
import StrategyStrip from '@/components/studio/StrategyStrip';
import DirectorLog from '@/components/studio/DirectorLog';
import CreativeCard from '@/components/studio/CreativeCard';
import CreativeSheet from '@/components/studio/CreativeSheet';
import Toggle from '@/components/studio/Toggle';
import { useCampaignDriver } from '@/components/studio/useCampaignDriver';

const KIND_FILTERS = [
  { key: 'all', label: 'All', Icon: null },
  { key: 'image', label: 'Images', Icon: ImageIcon },
  { key: 'video', label: 'Videos', Icon: Film },
  { key: 'favorite', label: 'Favourites', Icon: Heart },
];

const STATUS_FILTERS = [
  ['all', 'Any status'],
  ['ready', 'Ready'],
  ['rendering', 'Rendering'],
  ['planned', 'Planned'],
  ['failed', 'Failed'],
];

function Stat({ label, value, sub }) {
  return (
    <div>
      <p className="t-caption uppercase tracking-[0.14em] text-ink-muted">{label}</p>
      <p className="mt-1 font-mono t-h3 text-ink">{value}</p>
      {sub ? <p className="t-caption text-ink-muted">{sub}</p> : null}
    </div>
  );
}

const order = (rows) =>
  [...rows].sort((a, b) => {
    const sa = Number(a.slot) >= 0 ? Number(a.slot) : 100000;
    const sb = Number(b.slot) >= 0 ? Number(b.slot) : 100000;
    if (sa !== sb) return sa - sb;
    return String(a.created_date || '').localeCompare(String(b.created_date || ''));
  });

export default function StudioCampaign() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [kind, setKind] = useState('all');
  const [status, setStatus] = useState('all');
  const [aspect, setAspect] = useState('all');
  const [concept, setConcept] = useState(null);
  const [openId, setOpenId] = useState('');
  const [busy, setBusy] = useState('');

  const { data: catalog } = useQuery({ queryKey: ['studio-catalog'], queryFn: fetchCatalog, staleTime: 600000 });

  const campaignQuery = useQuery({
    queryKey: ['studio-campaign', id],
    queryFn: () => fetchCampaign(id),
    refetchInterval: (query) =>
      ['planning', 'rendering'].includes(query.state.data?.status) ? 4000 : false,
  });
  const campaign = campaignQuery.data;

  const creativesQuery = useQuery({
    queryKey: ['studio-creatives', id],
    queryFn: async () => order(await fetchCreatives(id)),
    refetchInterval: ['planning', 'rendering'].includes(campaign?.status) ? 4000 : false,
  });
  const creatives = useMemo(() => creativesQuery.data || [], [creativesQuery.data]);

  const refresh = useCallback(async () => {
    const [, rows] = await Promise.all([campaignQuery.refetch(), creativesQuery.refetch()]);
    return rows?.data;
  }, [campaignQuery, creativesQuery]);

  useCampaignDriver({
    campaign,
    creatives,
    refresh,
    onError: (error) =>
      toast({ title: 'The director hit a snag', description: errorMessage(error, 'Some ads were not written.') }),
  });

  const counts = useMemo(() => {
    const out = { ready: 0, active: 0, planned: 0, failed: 0, byConcept: {}, aspects: new Set() };
    for (const row of creatives) {
      if (row.status === 'ready') out.ready += 1;
      else if (ACTIVE.includes(row.status)) out.active += 1;
      else if (row.status === 'planned') out.planned += 1;
      else if (row.status === 'failed') out.failed += 1;
      out.byConcept[row.concept_index] = (out.byConcept[row.concept_index] || 0) + 1;
      out.aspects.add(row.aspect_ratio);
    }
    return out;
  }, [creatives]);

  const visible = creatives.filter((row) => {
    if (kind === 'favorite' && !row.favorite) return false;
    if ((kind === 'image' || kind === 'video') && row.kind !== kind) return false;
    if (status === 'rendering' && !ACTIVE.includes(row.status)) return false;
    if (!['all', 'rendering'].includes(status) && row.status !== status) return false;
    if (aspect !== 'all' && row.aspect_ratio !== aspect) return false;
    if (concept !== null && Number(row.concept_index) !== concept) return false;
    return true;
  });

  const open = creatives.find((row) => row.id === openId) || null;

  const renderAll = async () => {
    setBusy('render');
    try {
      const out = await invoke('renderAdCampaign', { campaign_id: id });
      if (out?.error) throw new Error(out.error);
      toast({
        title: `Rendering ${out.queued?.queued || 0} ads`,
        description: out.queued?.short ? `${out.queued.short} wait for more credits.` : 'Credits reserved; failures are refunded.',
      });
      queryClient.invalidateQueries({ queryKey: ['account'] });
      await refresh();
    } catch (error) {
      toast({ title: 'Nothing rendered', description: errorMessage(error, 'Try again.') });
    } finally {
      setBusy('');
    }
  };

  const favorite = async (row) => {
    queryClient.setQueryData(['studio-creatives', id], (rows) =>
      (Array.isArray(rows) ? rows : []).map((item) =>
        item.id === row.id ? { ...item, favorite: !row.favorite } : item
      )
    );
    await base44.entities.AdCreative.update(row.id, { favorite: !row.favorite }).catch(() => {});
  };

  const ready = creatives.filter((row) => row.status === 'ready');

  const exportCsv = () => {
    const rows = (visible.length ? visible : creatives).filter((row) => row.status === 'ready');
    downloadText(`${fileSafe(campaign?.name)}-ads.csv`, creativesCsv(rows.length ? rows : visible, catalog));
  };

  const downloadAll = async () => {
    const rows = visible.filter((row) => row.status === 'ready' && creativeMedia(row));
    if (!rows.length) return;
    setBusy('download');
    for (const [index, row] of rows.entries()) {
      await downloadFile(
        creativeMedia(row),
        `${String(index + 1).padStart(3, '0')}-${fileSafe(row.title)}-${row.aspect_ratio.replace(':', 'x')}.${row.video_url ? 'mp4' : 'png'}`,
        row.aspect_ratio
      );
    }
    setBusy('');
  };

  if (campaignQuery.isLoading) {
    return (
      <div className="grid h-[60vh] place-items-center">
        <Loader2 className="animate-spin text-ink-muted" />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="py-24 text-center">
        <p className="t-h3 text-ink">Campaign not found</p>
        <Link to="/studio" className="mt-3 inline-block t-label text-link">
          Back to the studio
        </Link>
      </div>
    );
  }

  const target = Number(campaign.target_count) || 0;
  const guardrails = Array.isArray(campaign.strategy?.guardrails) ? campaign.strategy.guardrails : [];
  const written = creatives.filter((row) => Number(row.slot) >= 0).length;
  const live = ['planning', 'rendering'].includes(campaign.status) || counts.active > 0;
  const writtenPct = target ? Math.min(100, (written / target) * 100) : 0;
  const readyPct = creatives.length ? (counts.ready / creatives.length) * 100 : 0;

  return (
    <div className="space-y-6">
      <Link to="/studio" className="inline-flex items-center gap-1.5 t-label text-ink-muted hover:text-ink">
        <ArrowLeft size={16} /> Ad Studio
      </Link>

      <StudioStage>
        <div className="px-5 pb-6 pt-8 md:px-8 md:pt-10">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 t-caption text-ink-muted">
                {live ? <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-coral" /> : null}
                {CAMPAIGN_STATUS[campaign.status] || campaign.status}
              </span>
              <h1 className="mt-4 max-w-[22ch] t-h1 text-ink">{campaign.name}</h1>
              <p className="mt-2 t-body-sm text-ink-muted">
                {campaign.image_count} images · {campaign.video_count} videos · {(campaign.aspect_ratios || []).join(', ')} ·{' '}
                {(campaign.platforms || []).join(', ')} · <span className="capitalize">{campaign.quality}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {counts.planned > 0 ? (
                <button
                  type="button"
                  disabled={busy === 'render'}
                  onClick={renderAll}
                  className="studio-cta inline-flex h-11 items-center gap-2 rounded-btn px-5 t-label text-white disabled:opacity-50"
                >
                  {busy === 'render' ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
                  Render {counts.planned} planned
                </button>
              ) : null}
              <button
                type="button"
                disabled={!ready.length}
                onClick={exportCsv}
                className="inline-flex h-11 items-center gap-2 rounded-btn border border-white/10 bg-white/[0.04] px-4 t-label text-ink hover:bg-white/[0.08] disabled:opacity-40"
              >
                <FileSpreadsheet size={16} /> Export sheet
              </button>
              <button
                type="button"
                disabled={!ready.length || busy === 'download'}
                onClick={downloadAll}
                className="inline-flex h-11 items-center gap-2 rounded-btn border border-white/10 bg-white/[0.04] px-4 t-label text-ink hover:bg-white/[0.08] disabled:opacity-40"
              >
                {busy === 'download' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                Download
              </button>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-6 md:grid-cols-5">
            <Stat label="Written" value={`${written}/${target}`} sub={campaign.status === 'planning' ? 'Opus is writing' : 'by Opus'} />
            <Stat label="Ready" value={counts.ready} sub={`${Math.round(readyPct)}% of the batch`} />
            <Stat label="Rendering" value={counts.active} sub={counts.active ? 'in parallel on fal' : 'idle'} />
            <Stat label="Credits" value={Number(campaign.credits_spent || 0).toLocaleString()} sub="reserved" />
            <Stat label="Failed" value={counts.failed} sub={counts.failed ? 'refunded' : 'none'} />
          </div>

          <div className="mt-6 space-y-1.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full bg-white/40 transition-all duration-700" style={{ width: `${writtenPct}%` }} />
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full bg-gradient-to-r from-brand via-[#7c3aed] to-coral transition-all duration-700"
                style={{ width: `${readyPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-white/[0.06] px-5 py-6 md:px-8">
          <StrategyStrip campaign={campaign} counts={counts.byConcept} active={concept} onConcept={setConcept} />
        </div>

        <div className="grid gap-6 border-t border-white/[0.06] px-5 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {KIND_FILTERS.map(({ key, label, Icon }) => (
                <Toggle key={key} on={kind === key} onClick={() => setKind(key)}>
                  {Icon ? <Icon size={14} /> : null}
                  {label}
                </Toggle>
              ))}
              <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="h-9 rounded-full border border-white/10 bg-white/[0.03] px-3 t-label text-ink"
                aria-label="Filter by status"
              >
                {STATUS_FILTERS.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                value={aspect}
                onChange={(event) => setAspect(event.target.value)}
                className="h-9 rounded-full border border-white/10 bg-white/[0.03] px-3 t-label text-ink"
                aria-label="Filter by aspect ratio"
              >
                <option value="all">Every format</option>
                {[...counts.aspects].map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
              <span className="ml-auto font-mono t-caption text-ink-muted">
                {visible.length} shown
              </span>
            </div>

            <div className="studio-masonry mt-5 columns-2 md:columns-3 2xl:columns-4">
              {visible.map((row) => (
                <div key={row.id} className="animate-fade-up">
                  <CreativeCard
                    creative={row}
                    catalog={catalog}
                    onOpen={() => setOpenId(row.id)}
                    onFavorite={() => favorite(row)}
                  />
                </div>
              ))}
              {campaign.status === 'planning'
                ? Array.from({ length: Math.min(6, Math.max(0, target - written)) }, (_, index) => (
                    <div key={`ghost-${index}`}>
                      <div className="relative aspect-[9/16] overflow-hidden rounded-card border border-dashed border-white/10 bg-white/[0.02]">
                        <div className="studio-scan absolute inset-0" />
                        <p className="absolute inset-x-0 bottom-4 text-center t-caption text-ink-muted">Opus is writing…</p>
                      </div>
                    </div>
                  ))
                : null}
            </div>

            {!visible.length && campaign.status !== 'planning' ? (
              <div className="rounded-card border border-dashed border-white/10 p-10 text-center">
                <p className="t-body text-ink-muted">Nothing matches these filters.</p>
              </div>
            ) : null}
          </div>

          <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
            <DirectorLog log={campaign.log || []} live={live} />
            {guardrails.length ? (
              <div className="studio-panel rounded-card p-4">
                <p className="t-label text-ink">Guardrails</p>
                <ul className="mt-2 space-y-1.5">
                  {guardrails.map((line) => (
                    <li key={line} className="t-caption text-ink-muted">
                      — {line}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Link
              to="/studio/new"
              className="flex items-center justify-center gap-2 rounded-card border border-dashed border-white/15 p-4 t-label text-ink-muted hover:border-white/30 hover:text-ink"
            >
              <Plus size={16} /> New campaign
            </Link>
          </aside>
        </div>
      </StudioStage>

      <CreativeSheet
        creative={open}
        catalog={catalog}
        open={Boolean(open)}
        onOpenChange={(value) => {
          if (!value) setOpenId('');
        }}
        onChanged={refresh}
        onToast={(title) => toast({ title })}
      />
    </div>
  );
}
