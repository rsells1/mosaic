import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { errorMessage, fetchCreators, fetchFavorites, invoke } from '@/lib/api';
import { CREDITS_PER_VIDEO, FORMATS } from '@/lib/formats';
import Btn from '@/components/Btn';
import FormatDiagram from '@/components/format/FormatDiagram';
import CreatorTile from '@/components/create/CreatorTile';
import TemplateStrip from '@/components/create/TemplateStrip';
import ScriptCard from '@/components/create/ScriptCard';
import DirectionPanel from '@/components/create/DirectionPanel';
import ErrorLine from '@/components/create/ErrorLine';

export default function StepStyle({
  product,
  format,
  creatorId,
  templateId,
  onTemplate,
  accent,
  casting,
  onCasting,
  seconds,
  onSeconds,
  imageAdId,
  onSelect,
  project,
  scripts,
  onScriptsReady,
  onScriptsChange,
  onNext,
  onBack,
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [lookBusy, setLookBusy] = useState(false);
  const [error, setError] = useState('');
  const { data: creators = [] } = useQuery({ queryKey: ['creators'], queryFn: fetchCreators });
  const { data: favorites = [] } = useQuery({
    queryKey: ['creator-favorites'],
    queryFn: fetchFavorites,
  });

  // Favorites first, everyone else after — the full library lives on /creators.
  const ordered = useMemo(() => {
    const favs = creators.filter((item) => favorites.includes(item.id));
    const rest = creators.filter((item) => !favorites.includes(item.id));
    return [...favs, ...rest];
  }, [creators, favorites]);

  const selectedCreator = creators.find((item) => item.id === creatorId);

  useEffect(() => {
    if (!creatorId && ordered.length > 0) onSelect({ creatorId: ordered[0].id });
  }, [creatorId, ordered, onSelect]);

  const newLook = async () => {
    if (!creatorId) return;
    setLookBusy(true);
    setError('');
    try {
      await invoke('generateAiImage', { kind: 'creator', id: creatorId });
      await queryClient.invalidateQueries({ queryKey: ['creators'] });
    } catch (err) {
      setError(errorMessage(err, 'That portrait did not come back. Try again.'));
    } finally {
      setLookBusy(false);
    }
  };

  const selected = scripts.filter((script) => script.selected);
  const cost = selected.length * CREDITS_PER_VIDEO;

  const write = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await invoke('writeScripts', {
        product_id: product.id,
        format,
        creator_id: creatorId,
        casting,
        target_seconds: seconds,
        image_ad_id: imageAdId || '',
        template_id: templateId || '',
      });
      onScriptsReady(result.project, result.scripts);
    } catch (err) {
      setError(errorMessage(err, 'The scripts did not come back. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    if (selected.length === 0) {
      setError('Pick at least one script.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await invoke('startVideoJobs', {
        project_id: project.id,
        script_ids: selected.map((script) => script.id),
        casting,
        target_seconds: seconds,
        template_id: templateId || '',
      });
      queryClient.invalidateQueries({ queryKey: ['account'] });
      onNext();
    } catch (err) {
      setError(errorMessage(err, 'Those videos could not start. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-9">
      <header>
        <h2 className="t-h2 text-ink">Pick a style and a creator</h2>
        <p className="mt-2 t-body-sm text-ink-muted">
          One format, one AI creator. We write four scripts from your brief, and each one becomes a
          still and a vertical video.
        </p>
      </header>

      <section>
        <p className="t-label text-ink">Format</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FORMATS.map((item) => {
            const active = item.id === format;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect({ format: item.id })}
                aria-pressed={active}
                className={`flex items-start gap-3 rounded-card border p-4 text-left transition-colors ${
                  active
                    ? 'border-transparent bg-brand-soft ring-2 ring-brand'
                    : 'border-line bg-raised hover:bg-tint'
                }`}
              >
                <FormatDiagram id={item.id} />
                <span>
                  <span className="block t-label text-ink">{item.name}</span>
                  <span className="mt-1 block t-caption text-ink-muted">{item.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <p className="t-label text-ink">AI creator</p>
        <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-2">
          {ordered.map((creator) => (
            <CreatorTile
              key={creator.id}
              creator={creator}
              selected={creator.id === creatorId}
              onSelect={(id) => onSelect({ creatorId: id })}
            />
          ))}
        </div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="t-caption text-ink-muted">
            {favorites.length > 0 ? 'Favorites first.' : 'Your favorites will show first.'}
          </p>
          <Link to="/creators" className="t-caption text-link underline-offset-2 hover:underline">
            Browse all {creators.length} creators
          </Link>
        </div>

        {selectedCreator ? (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-canvas px-4 py-3">
            <div className="min-w-[220px]">
              <p className="t-label text-ink">{selectedCreator.name} · AI creator</p>
              <p className="t-caption text-ink-muted">{selectedCreator.voice_style}</p>
            </div>
            <Btn
              variant="secondary"
              size="sm"
              onClick={newLook}
              disabled={busy || lookBusy}
            >
              {lookBusy ? (
                <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <Sparkles size={16} strokeWidth={1.75} />
              )}
              {lookBusy ? 'Generating a new look…' : 'Generate a new look'}
            </Btn>
          </div>
        ) : null}
      </section>

      {imageAdId ? (
        <section className="rounded-card border border-line bg-canvas px-4 py-3">
          <p className="t-label text-ink">Starting from your image</p>
          <p className="mt-1 t-body-sm text-ink-muted">
            Every video in this project opens on the picture you picked instead of a new one, and the
            image is filed into the project.
          </p>
        </section>
      ) : null}

      <TemplateStrip value={templateId || ''} onPick={onTemplate} disabled={busy} />

      <DirectionPanel
        casting={casting}
        onCasting={onCasting}
        seconds={seconds}
        onSeconds={onSeconds}
        disabled={busy}
      />

      {casting?.line || casting?.energy || casting?.setting ? (
        <section className="rounded-card border border-line bg-canvas px-4 py-3">
          <p className="t-label text-ink">From your audition</p>
          <p className="mt-1 t-body-sm text-ink-muted">
            {[
              casting.line ? `“${casting.line}”` : '',
              casting.energy ? `${casting.energy.charAt(0).toUpperCase()}${casting.energy.slice(1)} energy` : '',
              casting.setting ? `${casting.setting.charAt(0).toUpperCase()}${casting.setting.slice(1)} setting` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </section>
      ) : null}

      {scripts.length > 0 ? (
        <section className="space-y-3">
          <p className="t-label text-ink">Scripts</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {scripts.map((script, index) => (
              <ScriptCard
                key={script.id}
                script={script}
                index={index}
                accent={accent}
                disabled={busy}
                onChange={(patch, commit) => onScriptsChange(script.id, patch, commit)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {busy ? (
        <div className="flex items-center gap-3 rounded-card border border-line bg-canvas p-4">
          <Loader2 size={20} strokeWidth={1.75} className="animate-spin text-brand" />
          <div>
            <p className="t-label text-ink">
              {scripts.length > 0 ? 'Starting your videos…' : 'Writing your scripts…'}
            </p>
            <p className="t-body-sm text-ink-muted">About 20 seconds.</p>
          </div>
        </div>
      ) : null}

      <ErrorLine text={error} />

      <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
        <Btn variant="quiet" onClick={onBack} disabled={busy}>
          Back
        </Btn>
        {scripts.length === 0 ? (
          <Btn onClick={write} disabled={busy || !product?.id || !creatorId}>
            Write scripts
          </Btn>
        ) : (
          <Btn onClick={generate} disabled={busy || selected.length === 0}>
            Generate videos · {cost} credits
          </Btn>
        )}
      </div>
    </div>
  );
}