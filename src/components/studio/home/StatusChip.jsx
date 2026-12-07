import { CAMPAIGN_STATUS } from '@/lib/studio';
import { cn } from '@/lib/utils';

const TONES = {
  planning: { chip: 'bg-brand-soft text-ink', dot: 'bg-brand studio-pulse' },
  rendering: { chip: 'bg-brand-soft text-ink', dot: 'bg-brand studio-pulse' },
  complete: { chip: 'bg-tint text-success', dot: 'bg-success' },
  failed: { chip: 'bg-tint text-danger', dot: 'bg-danger' },
  planned: { chip: 'bg-tint-strong text-ink', dot: 'bg-ink' },
  draft: { chip: 'bg-tint text-ink-muted', dot: 'bg-ink-muted' },
};

export default function StatusChip({ status }) {
  const tone = TONES[status] || TONES.draft;
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium', tone.chip)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', tone.dot)} />
      {CAMPAIGN_STATUS[status] || status}
    </span>
  );
}