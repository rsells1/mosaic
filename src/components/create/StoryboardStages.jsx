import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { STAGES, stageOf } from '@/lib/storyboard';

// Where the ad is in its journey, from the written direction to the finished
// file, so the user always knows what the storyboard is waiting on.
export default function StoryboardStages({ status, filmed = 0 }) {
  const current = stageOf(status, filmed);

  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {STAGES.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={label} className="flex items-center gap-1.5">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-chip px-2 py-1 t-caption',
                active
                  ? 'bg-brand text-white'
                  : done
                    ? 'bg-brand-soft text-brand'
                    : 'bg-tint text-ink-muted'
              )}
            >
              {done ? <Check size={11} strokeWidth={2.5} /> : <span>{index + 1}</span>}
              {label}
            </span>
            {index < STAGES.length - 1 ? <span className="h-px w-3 bg-line" /> : null}
          </li>
        );
      })}
    </ol>
  );
}