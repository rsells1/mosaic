import { X } from 'lucide-react';

export default function Chip({ children, onRemove, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-soft text-ink',
    neutral: 'border border-line bg-raised text-ink',
    coral: 'bg-coral-soft text-ink',
  };

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-chip px-2 py-1 t-caption ${tones[tone] || tones.brand}`}
    >
      {children}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove"
          className="text-ink-muted transition-colors hover:text-ink"
        >
          <X size={12} strokeWidth={2} />
        </button>
      ) : null}
    </span>
  );
}