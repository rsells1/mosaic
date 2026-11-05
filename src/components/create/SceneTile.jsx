import { Loader2, RefreshCw } from 'lucide-react';
import { Image } from '@/components/ui/image';

// One scene of an ad: its picture, what it says, and whether it has been
// animated yet.
export default function SceneTile({ shot, index, canRedraw, redrawLabel = 'Redraw', onRedraw }) {
  const label = shot.kind === 'broll' ? 'Product' : `Cut ${index + 1}`;
  const state = shot.clip_url ? 'Animated' : shot.frame_url ? 'Scene ready' : 'Drawing';

  return (
    <div className="w-[128px] shrink-0 space-y-1.5">
      <div className="relative aspect-[9/16] overflow-hidden rounded-card border border-line bg-tint">
        {shot.frame_url ? (
          <Image
            src={shot.frame_url}
            alt={label}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <Loader2 size={16} strokeWidth={1.75} className="animate-spin text-brand" />
          </div>
        )}
        <span className="absolute left-1.5 top-1.5 rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-white backdrop-blur-sm">
          {label}
        </span>
        {shot.line ? (
          <p
            className="absolute inset-x-1.5 bottom-1.5 max-h-9 overflow-hidden t-caption leading-snug text-white"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.6)' }}
          >
            {shot.line}
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-1">
        <span className="t-caption text-ink-muted">{state}</span>
        {canRedraw && onRedraw ? (
          <button
            type="button"
            onClick={onRedraw}
            className="inline-flex items-center gap-1 t-caption text-ink-muted transition-colors hover:text-ink"
          >
            <RefreshCw size={11} strokeWidth={2} />
            {redrawLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}