import { AlertTriangle, Download, Loader2 } from 'lucide-react';
import { Image } from '@/components/ui/image';
import PlayTriangle from '@/components/PlayTriangle';
import Btn from '@/components/Btn';
import { formatDuration } from '@/lib/format';

// One ad tile holds both layers: the picture ad on top, the video underneath.
function StillLayer({ job, index, headline, onPlay }) {
  return (
    <div className="group relative aspect-[9/16] w-full overflow-hidden rounded-card border border-line bg-tint">
      <Image
        src={job.image_url}
        alt={`Ad ${index + 1}`}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {headline ? (
        <p className="absolute inset-x-2 top-2 rounded-chip bg-[#121218]/72 px-2 py-1 t-caption leading-snug text-white backdrop-blur-sm">
          {headline}
        </p>
      ) : null}
      {onPlay ? (
        <button
          type="button"
          onClick={onPlay}
          aria-label={`Play video ${index + 1}`}
          className="absolute inset-0 grid place-items-center text-white"
          style={{ filter: 'drop-shadow(0 2px 10px rgba(0,0,0,0.35))' }}
        >
          <PlayTriangle size={26} className="transition-transform duration-200 group-hover:scale-110" />
        </button>
      ) : null}
      <span className="pointer-events-none absolute bottom-2 left-2 rounded-chip bg-[#121218]/72 px-2 py-[3px] t-caption text-white backdrop-blur-sm">
        {onPlay ? `9:16 · ${formatDuration(job.duration_s || 24)}` : 'Still · 9:16'}
      </span>
      {onPlay ? (
        <a
          href={job.image_url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Download still ${index + 1}`}
          className="absolute bottom-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-[#121218]/72 text-white backdrop-blur-sm"
        >
          <Download size={13} strokeWidth={2} />
        </a>
      ) : null}
    </div>
  );
}

export default function JobTile({ job, index, headline, onPlay, onRetry }) {
  if (job.status === 'complete') {
    return <StillLayer job={job} index={index} headline={headline} onPlay={onPlay} />;
  }

  if (job.status === 'failed') {
    return (
      <div className="flex aspect-[9/16] flex-col justify-between rounded-card border border-line bg-raised p-4">
        <div className="space-y-2">
          <AlertTriangle size={20} strokeWidth={1.75} className="text-danger" />
          <p className="t-body-sm text-ink">{job.error_message || 'Rendering stopped.'}</p>
          <p className="t-caption text-ink-muted">10 credits were refunded.</p>
        </div>
        <Btn variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Btn>
      </div>
    );
  }

  // While rendering: show the still as soon as it lands, with the video's
  // progress underneath it.
  if (job.image_url) {
    return (
      <div className="space-y-2">
        <StillLayer job={job} index={index} headline={headline} />
        <div className="space-y-1.5">
          <div className="h-1 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-brand transition-all duration-700"
              style={{ width: `${Math.max(4, Math.min(100, job.progress || 0))}%` }}
            />
          </div>
          <p className="t-caption text-ink-muted">{job.current_step_label || 'Queued'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex aspect-[9/16] flex-col justify-between rounded-card border border-line bg-tint p-4">
      <p className="t-caption text-ink-muted">Ad {index + 1}</p>
      <div className="grid place-items-center">
        <Loader2 size={20} strokeWidth={1.75} className="animate-spin text-brand" />
      </div>
      <div className="space-y-2">
        <div className="h-1 w-full overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-brand transition-all duration-700"
            style={{ width: `${Math.max(4, Math.min(100, job.progress || 0))}%` }}
          />
        </div>
        <p className="t-body-sm text-ink-muted">{job.current_step_label || 'Queued'}</p>
      </div>
    </div>
  );
}