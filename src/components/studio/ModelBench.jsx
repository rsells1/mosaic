import { AudioLines, Brain, Lock } from 'lucide-react';
import { QUALITY } from '@/lib/studio';

const TIER_TONE = {
  cinematic: 'bg-gradient-to-r from-brand to-coral text-white',
  pro: 'bg-white/10 text-ink',
  draft: 'bg-white/[0.05] text-ink-muted',
};

function ModelCard({ model, locked, onLock }) {
  const price =
    model.kind === 'image'
      ? `$${Number(model.usd).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}/image`
      : `$${model.usd_per_sec}/s · ${model.durations?.join('/')}s`;
  return (
    <button
      type="button"
      aria-pressed={locked}
      onClick={onLock}
      className={`group relative flex h-full flex-col rounded-card border p-4 text-left transition-all ${
        locked ? 'studio-ring border-transparent bg-white/[0.07]' : 'border-white/10 bg-white/[0.02] hover:border-white/25'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate t-label text-ink">{model.label}</p>
          <p className="t-caption text-ink-muted">{model.vendor}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 t-caption capitalize ${TIER_TONE[model.tier] || TIER_TONE.pro}`}>
          {model.tier}
        </span>
      </div>
      <p className="mt-3 line-clamp-3 t-caption text-ink-muted">{model.best_for}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {model.audio ? (
          <span className="inline-flex items-center gap-1 rounded-chip bg-coral/20 px-1.5 py-0.5 t-caption text-ink">
            <AudioLines size={11} /> Audio
          </span>
        ) : null}
        {(model.tags || []).slice(0, 3).map((tag) => (
          <span key={tag} className="rounded-chip bg-white/[0.06] px-1.5 py-0.5 t-caption text-ink-muted">
            {tag}
          </span>
        ))}
      </div>
      <div className="mt-auto flex items-center justify-between pt-4">
        <span className="font-mono t-caption text-ink-muted">{price}</span>
        <span
          className={`inline-flex items-center gap-1 t-caption ${locked ? 'text-ink' : 'text-ink-muted opacity-0 group-hover:opacity-100'}`}
        >
          <Lock size={11} /> {locked ? 'Locked' : 'Lock'}
        </span>
      </div>
    </button>
  );
}

export default function ModelBench({ catalog, quality, onQuality, imageModel, onImageModel, videoModel, onVideoModel, showVideo }) {
  const images = catalog?.image_models || [];
  const videos = catalog?.video_models || [];

  return (
    <div className="space-y-6">
      <div className="grid gap-2 sm:grid-cols-3">
        {QUALITY.map((tier) => {
          const on = tier.id === quality;
          return (
            <button
              key={tier.id}
              type="button"
              aria-pressed={on}
              onClick={() => onQuality(tier.id)}
              className={`rounded-card border p-4 text-left transition-all ${
                on ? 'studio-ring border-transparent bg-white/[0.07]' : 'border-white/10 bg-white/[0.02] hover:border-white/25'
              }`}
            >
              <p className="t-label text-ink">{tier.label}</p>
              <p className="mt-1 t-caption text-ink-muted">{tier.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="flex items-start gap-3 rounded-card border border-white/10 bg-gradient-to-r from-brand/15 via-transparent to-coral/10 p-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10">
          <Brain size={18} className="text-ink" />
        </span>
        <div>
          <p className="t-label text-ink">Opus routes every ad</p>
          <p className="mt-0.5 t-body-sm text-ink-muted">
            Type in frame goes to a typography model, real people to identity-locked ones, talking heads to models
            with native audio, product physics to motion specialists. Lock a model below to override. If a model
            refuses a job, the studio hands it to the next best one automatically.
          </p>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <p className="t-label text-ink">Image models</p>
          {imageModel !== 'auto' ? (
            <button type="button" onClick={() => onImageModel('auto')} className="t-caption text-link hover:underline">
              Back to auto
            </button>
          ) : (
            <span className="t-caption text-ink-muted">Auto</span>
          )}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((model) => (
            <ModelCard
              key={model.key}
              model={model}
              locked={imageModel === model.key}
              onLock={() => onImageModel(imageModel === model.key ? 'auto' : model.key)}
            />
          ))}
        </div>
      </div>

      {showVideo ? (
        <div>
          <div className="flex items-center justify-between">
            <p className="t-label text-ink">Video models</p>
            {videoModel !== 'auto' ? (
              <button type="button" onClick={() => onVideoModel('auto')} className="t-caption text-link hover:underline">
                Back to auto
              </button>
            ) : (
              <span className="t-caption text-ink-muted">Auto</span>
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((model) => (
              <ModelCard
                key={model.key}
                model={model}
                locked={videoModel === model.key}
                onLock={() => onVideoModel(videoModel === model.key ? 'auto' : model.key)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
