import { AlertTriangle, Loader2 } from 'lucide-react';
import VideoTile from '@/components/VideoTile';
import Btn from '@/components/Btn';
import { formatDuration } from '@/lib/format';

export default function JobTile({ job, index, onPlay, onRetry }) {
  if (job.status === 'complete') {
    return (
      <VideoTile
        src={job.thumbnail_url}
        alt={`Video ${index + 1}`}
        caption={`9:16 · ${formatDuration(job.duration_s || 24)}`}
        onClick={onPlay}
        className="aspect-[9/16]"
      />
    );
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

  return (
    <div className="flex aspect-[9/16] flex-col justify-between rounded-card border border-line bg-tint p-4">
      <p className="t-caption text-ink-muted">Video {index + 1}</p>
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