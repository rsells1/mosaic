import { Loader2, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Image } from '@/components/ui/image';
import { ROLE_LABELS, ROLE_TONES, sceneRole, sceneState } from '@/lib/storyboard';

// One scene of the ad: its place in the arc, the picture it was drawn as, and
// once it has been filmed, that picture as a moving cut.
export default function StoryboardScene({
  shot,
  index,
  shots,
  canRedraw,
  onRedraw,
  redrawLabel = 'Redraw',
  busy,
}) {
  const role = sceneRole(shot, index, shots);
  const state = sceneState(shot);
  const copy = shot.kind === 'broll' ? shot.insert : shot.line;

  return (
    <li className="flex gap-3 rounded-card border border-line bg-canvas p-2.5">
      <div className="relative aspect-[9/16] w-[62px] shrink-0 overflow-hidden rounded-chip border border-line bg-tint">
        {shot.clip_url ? (
          <video
            src={shot.clip_url}
            poster={shot.frame_url}
            muted
            loop
            autoPlay
            playsInline
            preload="metadata"
            className="absolute inset-0 h-full w-full object-cover"
            aria-label={`Scene ${index + 1} cut`}
          />
        ) : shot.frame_url ? (
          <Image
            src={shot.frame_url}
            alt={`Scene ${index + 1}`}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <Loader2 size={14} strokeWidth={1.75} className="animate-spin text-brand" />
          </div>
        )}
        <span className="absolute left-1 top-1 rounded-chip bg-[#121218]/72 px-1.5 t-caption text-white">
          {index + 1}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn('rounded-chip px-1.5 py-0.5 t-caption', ROLE_TONES[role])}>
            {ROLE_LABELS[role]}
          </span>
          <span className="t-caption text-ink-muted">{shot.seconds || 5}s</span>
          <span className="ml-auto inline-flex items-center gap-1 t-caption text-ink-muted">
            {state.key === 'filmed' ? (
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
            ) : state.key === 'drawing' ? (
              <Loader2 size={10} strokeWidth={2} className="animate-spin text-brand" />
            ) : null}
            {state.label}
          </span>
        </div>

        <p className="t-body-sm text-ink">{copy || '—'}</p>
        {shot.kind !== 'broll' && shot.action ? (
          <p className="t-caption text-ink-muted">{shot.action}</p>
        ) : null}

        {canRedraw && onRedraw ? (
          <button
            type="button"
            onClick={onRedraw}
            disabled={busy}
            className="inline-flex items-center gap-1 t-caption text-ink-muted transition-colors hover:text-ink disabled:opacity-40"
          >
            <RefreshCw size={11} strokeWidth={2} className={busy ? 'animate-spin' : ''} />
            {busy ? 'Redrawing…' : redrawLabel}
          </button>
        ) : null}
      </div>
    </li>
  );
}