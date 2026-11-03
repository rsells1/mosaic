import { AlertTriangle, Check, Loader2, Minus } from 'lucide-react';
import { STATUS_LABELS } from '@/lib/formats';

const MAP = {
  complete: { Icon: Check, className: 'text-success' },
  generating: { Icon: Loader2, className: 'text-ink-muted', spin: true },
  failed: { Icon: AlertTriangle, className: 'text-danger' },
  draft: { Icon: Minus, className: 'text-ink-muted' },
};

export default function StatusBadge({ status }) {
  const item = MAP[status] || MAP.draft;
  const { Icon } = item;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-chip border border-line bg-raised px-2 py-1 t-caption ${item.className}`}
    >
      <Icon size={14} strokeWidth={1.75} className={item.spin ? 'animate-spin' : ''} />
      {STATUS_LABELS[status] || status}
    </span>
  );
}