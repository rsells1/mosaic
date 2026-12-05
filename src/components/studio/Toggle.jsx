import { cn } from '@/lib/utils';

// A pill that is on or off. Used for platforms, aspects and filters.
export default function Toggle({ on = false, onClick = undefined, children = null, className = '', ...props }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 t-label transition-all',
        on
          ? 'border-transparent bg-white text-[#0b0b10]'
          : 'border-white/10 bg-white/[0.03] text-ink-muted hover:border-white/25 hover:text-ink',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
