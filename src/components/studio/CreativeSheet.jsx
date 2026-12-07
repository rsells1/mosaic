import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Download, Film, Layers3, Loader2, Maximize2, RotateCw, Shuffle, Trash2, Wand2 } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke } from '@/lib/api';
import { ACTIVE, ASPECT_INFO, STAGE_LABELS, downloadFile, fileSafe, modelLabel, studioLink, versionsOf } from '@/lib/studio';
import ErrorLine from '@/components/create/ErrorLine';
import CreatorSelect from '@/components/studio/CreatorSelect';
import DirectorDesk from '@/components/studio/DirectorDesk';
import DirectorReview from '@/components/studio/DirectorReview';
import Storyboard from '@/components/studio/Storyboard';
import Versions from '@/components/studio/Versions';

function Area({ label, value, onChange, rows = 3, hint = '' }) {
  return (
    <label className="block">
      <span className="t-caption uppercase tracking-[0.14em] text-ink-muted">{label}</span>
      <textarea
        rows={rows}
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        className="field mt-1.5 border-white/10 bg-white/[0.03] t-body-sm"
      />
      {hint ? <span className="mt-1 block t-caption text-ink-muted">{hint}</span> : null}
    </label>
  );
}

function ActionButton({ icon: Icon, children, busy = false, ...props }) {
  return (
    <button
      type="button"
      className="inline-flex h-10 items-center justify-center gap-2 rounded-btn border border-white/10 bg-white/[0.03] px-3 t-label text-ink transition-colors hover:bg-white/[0.08] disabled:opacity-40"
      {...props}
    >
      {busy ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />}
      {children}
    </button>
  );
}

export default function CreativeSheet({ creative, catalog, open, onOpenChange, onChanged, onToast }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [formats, setFormats] = useState([]);
  // A version of the ad picked from the director's work, shown large.
  const [pick, setPick] = useState('');
  const versions = useMemo(() => (creative ? versionsOf(creative) : []), [creative]);
  const picked = versions.find((version) => version.url === pick && !version.current) || null;
  useEffect(() => setPick(''), [creative?.id]);

  useEffect(() => {
    if (!creative) return;
    setDraft({
      headline: creative.headline || '',
      primary_text: creative.primary_text || '',
      cta: creative.cta || 'Shop now',
      overlay: (creative.overlay_lines || []).join('\n'),
      image_prompt: creative.image_prompt || '',
      motion_prompt: creative.motion_prompt || '',
      spoken_line: creative.spoken_line || '',
      image_model: creative.image_model || '',
      video_model: creative.video_model || '',
      creator_id: creative.creator_id || '',
    });
    setFormats([]);
    setError('');
  }, [creative?.id, open]);

  if (!creative || !draft) return null;

  const set = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const info = ASPECT_INFO[creative.aspect_ratio] || ASPECT_INFO['9:16'];
  const rendering = ACTIVE.includes(creative.status);
  const media = creative.video_url || creative.image_url;
  const videoModel = catalog?.video_models?.find((item) => item.key === draft.video_model);

  const patch = () => ({
    headline: draft.headline.trim(),
    primary_text: draft.primary_text.trim(),
    cta: draft.cta,
    overlay_lines:
      creative.kind === 'image'
        ? draft.overlay
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 3)
        : [],
    image_prompt: draft.image_prompt.trim(),
    motion_prompt: draft.motion_prompt.trim(),
    spoken_line: videoModel?.audio ? draft.spoken_line.trim() : '',
    image_model: draft.image_model,
    video_model: creative.kind === 'video' ? draft.video_model : '',
    creator_id: draft.creator_id || '',
  });

  // A creator is kept from their photo, which only a model that edits can do.
  const pickCreator = (creator_id) => {
    const model = catalog?.image_models?.find((item) => item.key === draft.image_model);
    set({ creator_id, ...(creator_id && model && !model.edits ? { image_model: 'seedream_45' } : {}) });
  };

  const otherFormats = (catalog?.aspects || Object.keys(ASPECT_INFO)).filter((key) => key !== creative.aspect_ratio);
  const resize = () =>
    run(
      'formats',
      async () => {
        const out = await invoke('expandAdCampaign', {
          campaign_id: creative.campaign_id,
          remix_of: creative.id,
          mode: 'formats',
          aspects: formats.length ? formats : otherFormats,
        });
        if (out?.error) throw new Error(out.error);
        setFormats([]);
      },
      `Resizing to ${formats.length || otherFormats.length} formats`
    );

  const run = async (key, task, success) => {
    setBusy(key);
    setError('');
    try {
      await task();
      if (success) onToast?.(success);
      await onChanged?.();
    } catch (err) {
      setError(errorMessage(err, 'That did not work. Try again.'));
    } finally {
      setBusy('');
    }
  };

  const save = () => run('save', () => base44.entities.AdCreative.update(creative.id, patch()), 'Saved');

  const rerender = () =>
    run(
      'render',
      async () => {
        await base44.entities.AdCreative.update(creative.id, patch());
        const out = await invoke('renderAdCampaign', {
          campaign_id: creative.campaign_id,
          creative_ids: [creative.id],
        });
        if (out?.error) throw new Error(out.error);
      },
      creative.status === 'planned' ? 'Rendering' : 'Re-rendering'
    );

  const remix = (mode) =>
    run(
      mode,
      async () => {
        const out = await invoke('expandAdCampaign', {
          campaign_id: creative.campaign_id,
          remix_of: creative.id,
          count: 4,
          mode,
        });
        if (out?.error) throw new Error(out.error);
      },
      mode === 'animate' ? 'Opus is animating it' : 'Opus is writing 4 variations'
    );

  const remove = () =>
    run('delete', async () => {
      await base44.entities.AdCreative.delete(creative.id);
      onOpenChange(false);
    });

  const copyText = async () => {
    const text = [creative.headline, creative.primary_text, creative.cta].filter(Boolean).join('\n\n');
    await navigator.clipboard?.writeText(text).catch(() => {});
    onToast?.('Ad copy copied');
  };

  const models = catalog?.image_models || [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        data-theme="dark"
        side="right"
        className="w-full overflow-y-auto border-white/10 bg-[#0e0e14] p-0 text-ink sm:max-w-[920px]"
      >
        <div className="grid min-h-full md:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex items-center justify-center bg-black p-4 md:p-8">
            <div
              className="relative w-full overflow-hidden rounded-card bg-white/[0.04]"
              style={{ aspectRatio: `${info.w} / ${info.h}`, maxHeight: '78vh', maxWidth: info.w >= info.h ? '100%' : `calc(78vh * ${info.w / info.h})` }}
            >
              {picked ? (
                <>
                  <img src={picked.url} alt={picked.label} className="absolute inset-0 h-full w-full object-contain" />
                  <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-2 rounded-btn bg-black/70 px-3 py-2 backdrop-blur">
                    <span className="min-w-0 truncate t-caption text-white">
                      {picked.label}
                      {picked.note ? <span className="text-white/60"> · {picked.note}</span> : null}
                    </span>
                    <button type="button" onClick={() => setPick('')} className="shrink-0 t-caption text-white/70 hover:text-white">
                      Back to the ad
                    </button>
                  </div>
                </>
              ) : creative.video_url ? (
                <video
                  src={creative.video_url}
                  poster={creative.image_url || undefined}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="absolute inset-0 h-full w-full object-contain"
                />
              ) : creative.image_url ? (
                <img src={creative.image_url} alt={creative.headline} className="absolute inset-0 h-full w-full object-contain" />
              ) : (
                <div className="absolute inset-0 grid place-items-center p-6 text-center">
                  <p className="t-body-sm text-ink-muted">
                    {rendering ? creative.stage_label || 'Rendering…' : 'Not rendered yet. Edit the direction, then render.'}
                  </p>
                </div>
              )}
              {rendering ? <div className="studio-scan pointer-events-none absolute inset-0" /> : null}
            </div>
          </div>

          <div className="space-y-5 p-5 md:p-6">
            <SheetHeader className="text-left">
              <p className="font-mono t-caption tracking-[0.16em] text-ink-muted">
                {creative.kind.toUpperCase()} · {creative.aspect_ratio} · {creative.platform} · {STAGE_LABELS[creative.status]}
              </p>
              <SheetTitle className="t-h3 text-ink">{creative.title}</SheetTitle>
              <SheetDescription className="t-body-sm text-ink-muted">
                {creative.concept_name}
                {creative.model_reason ? ` — ${creative.model_reason}` : ''}
              </SheetDescription>
            </SheetHeader>

            {(creative.image_url || picked) && !ACTIVE.includes(creative.status) ? (
              <Link
                to={studioLink(creative, picked?.url)}
                className="studio-cta flex items-center justify-between gap-3 rounded-[14px] px-4 py-3 text-white"
              >
                <span className="flex items-center gap-3">
                  <Layers3 size={18} />
                  <span>
                    <span className="block t-label">{picked ? `Build on ${picked.label} in Studio` : 'Open in Studio'}</span>
                    <span className="block t-caption text-white/75">
                      {picked
                        ? 'Opens this version as the starting point — undo in Studio to go back'
                        : 'Split into layers, direct any layer with @mentions, add 3D elements'}
                    </span>
                  </span>
                </span>
                <span aria-hidden>→</span>
              </Link>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              {creative.status === 'ready' && media ? (
                <ActionButton
                  icon={Download}
                  onClick={() =>
                    downloadFile(media, `${fileSafe(creative.title)}.${creative.video_url ? 'mp4' : 'png'}`, creative.aspect_ratio)
                  }
                >
                  Download
                </ActionButton>
              ) : null}
              <ActionButton icon={Copy} onClick={copyText}>
                Copy text
              </ActionButton>
              <ActionButton icon={Shuffle} busy={busy === 'variations'} disabled={Boolean(busy)} onClick={() => remix('variations')}>
                4 variations
              </ActionButton>
              {creative.kind === 'image' && creative.status === 'ready' ? (
                <ActionButton icon={Film} busy={busy === 'animate'} disabled={Boolean(busy)} onClick={() => remix('animate')}>
                  Animate
                </ActionButton>
              ) : null}
            </div>

            <ErrorLine text={error} />

            <Versions versions={versions} selected={pick} onSelect={setPick} />
            <DirectorDesk creative={creative} onPick={setPick} />
            {creative.kind === 'video' ? <Storyboard creative={creative} catalog={catalog} /> : null}
            {creative.kind === 'video' ? <DirectorReview creative={creative} catalog={catalog} /> : null}

            <div className="rounded-card border border-white/10 bg-white/[0.02] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="t-caption uppercase tracking-[0.14em] text-ink-muted">Every format</span>
                <span className="t-caption text-ink-muted">
                  {formats.length ? `${formats.length} picked` : 'All other formats'}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {otherFormats.map((key) => {
                  const on = formats.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      title={ASPECT_INFO[key]?.where}
                      onClick={() => setFormats(on ? formats.filter((item) => item !== key) : [...formats, key])}
                      className={`rounded-full border px-2.5 py-1 font-mono t-caption transition-colors ${
                        on ? 'border-white/50 bg-white/10 text-ink' : 'border-white/10 text-ink-muted hover:text-ink'
                      }`}
                    >
                      {key}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={Boolean(busy) || rendering}
                onClick={resize}
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-btn border border-white/15 t-label text-ink transition-colors hover:bg-white/[0.06] disabled:opacity-40"
              >
                {busy === 'formats' ? <Loader2 size={14} className="animate-spin" /> : <Maximize2 size={14} />}
                Resize to {formats.length || otherFormats.length} format{(formats.length || otherFormats.length) === 1 ? '' : 's'}
              </button>
              <p className="mt-2 t-caption text-ink-muted">
                Same copy, creator and look, recomposed for each frame
                {creative.image_url ? ' using this render as the reference' : ''}.
              </p>
            </div>

            <div className="space-y-4 border-t border-white/10 pt-5">
              <Area label="Headline" value={draft.headline} onChange={(headline) => set({ headline })} rows={1} />
              <Area label="Primary text" value={draft.primary_text} onChange={(primary_text) => set({ primary_text })} rows={3} />
              <label className="block">
                <span className="t-caption uppercase tracking-[0.14em] text-ink-muted">Call to action</span>
                <select
                  value={draft.cta}
                  onChange={(event) => set({ cta: event.target.value })}
                  className="mt-1.5 h-10 w-full rounded-btn border border-white/10 bg-white/[0.03] px-3 t-body-sm text-ink"
                >
                  {(catalog?.ctas || [draft.cta]).map((cta) => (
                    <option key={cta}>{cta}</option>
                  ))}
                </select>
              </label>
              {creative.kind === 'image' ? (
                <Area
                  label="Words in the frame"
                  value={draft.overlay}
                  onChange={(overlay) => set({ overlay })}
                  rows={3}
                  hint="One line each, up to three. Leave empty for a clean photo."
                />
              ) : null}
              <div>
                <span className="t-caption uppercase tracking-[0.14em] text-ink-muted">Creator</span>
                <CreatorSelect value={draft.creator_id} onChange={pickCreator} className="mt-1.5" />
                {draft.creator_id !== (creative.creator_id || '') ? (
                  <p className="mt-1.5 t-caption text-coral">Re-render to put the new creator in the ad.</p>
                ) : null}
              </div>
              <Area label="Frame direction" value={draft.image_prompt} onChange={(image_prompt) => set({ image_prompt })} rows={5} />
              {creative.kind === 'video' ? (
                <>
                  <Area label="Motion direction" value={draft.motion_prompt} onChange={(motion_prompt) => set({ motion_prompt })} rows={4} />
                  <Area
                    label="Spoken line"
                    value={draft.spoken_line}
                    onChange={(spoken_line) => set({ spoken_line })}
                    rows={2}
                    hint={videoModel?.audio ? 'Spoken to camera with native audio.' : 'This video model is silent: choose one with audio to speak.'}
                  />
                </>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="t-caption uppercase tracking-[0.14em] text-ink-muted">Image model</span>
                  <select
                    value={draft.image_model}
                    onChange={(event) => set({ image_model: event.target.value })}
                    className="mt-1.5 h-10 w-full rounded-btn border border-white/10 bg-white/[0.03] px-3 t-body-sm text-ink"
                  >
                    {models.map((model) => (
                      <option key={model.key} value={model.key}>
                        {model.label}
                      </option>
                    ))}
                  </select>
                </label>
                {creative.kind === 'video' ? (
                  <label className="block">
                    <span className="t-caption uppercase tracking-[0.14em] text-ink-muted">Video model</span>
                    <select
                      value={draft.video_model}
                      onChange={(event) => set({ video_model: event.target.value })}
                      className="mt-1.5 h-10 w-full rounded-btn border border-white/10 bg-white/[0.03] px-3 t-body-sm text-ink"
                    >
                      {(catalog?.video_models || []).map((model) => (
                        <option key={model.key} value={model.key}>
                          {model.label}
                          {model.audio ? ' · audio' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
              {creative.used_models?.length ? (
                <p className="t-caption text-ink-muted">
                  Rendered on {creative.used_models.map((key) => modelLabel(catalog, key)).join(' → ')}
                  {creative.cost_usd ? ` · $${Number(creative.cost_usd).toFixed(2)}` : ''}
                </p>
              ) : null}
            </div>

            <div className="sticky bottom-0 -mx-5 flex flex-wrap gap-2 border-t border-white/10 bg-[#0e0e14]/95 px-5 py-4 backdrop-blur md:-mx-6 md:px-6">
              <button
                type="button"
                disabled={Boolean(busy) || rendering}
                onClick={rerender}
                className="studio-cta inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-btn px-4 t-label text-white disabled:opacity-40"
              >
                {busy === 'render' ? <Loader2 size={15} className="animate-spin" /> : creative.status === 'planned' ? <Wand2 size={15} /> : <RotateCw size={15} />}
                {creative.status === 'planned' ? `Render · ${creative.credits || ''} cr` : 'Save & re-render'}
              </button>
              <ActionButton icon={Check} busy={busy === 'save'} disabled={Boolean(busy)} onClick={save}>
                Save
              </ActionButton>
              <button
                type="button"
                disabled={Boolean(busy) || rendering}
                onClick={remove}
                aria-label="Delete ad"
                className="inline-flex h-10 w-10 items-center justify-center rounded-btn border border-white/10 text-ink-muted transition-colors hover:bg-white/[0.08] hover:text-danger disabled:opacity-40"
              >
                {busy === 'delete' ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
              </button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
