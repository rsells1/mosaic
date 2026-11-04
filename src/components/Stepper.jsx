import { Check } from 'lucide-react';

const DEFAULT_STEPS = ['Product', 'Style & creator', 'Videos'];

export default function Stepper({ step, steps = DEFAULT_STEPS }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 md:gap-3">
      {steps.map((label, index) => {
        const number = index + 1;
        const active = number === step;
        const done = number < step;
        return (
          <li key={label} className="flex items-center gap-2 md:gap-3">
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full t-caption ${
                active
                  ? 'bg-brand text-white'
                  : done
                    ? 'bg-brand-soft text-ink'
                    : 'border border-line bg-raised text-ink-muted'
              }`}
            >
              {done ? <Check size={13} strokeWidth={2.5} /> : number}
            </span>
            <span
              className={`t-body-sm ${active ? 'text-ink' : 'text-ink-muted'} ${number === 2 ? 'hidden sm:inline' : ''}`}
            >
              {label}
            </span>
            {index < steps.length - 1 ? (
              <span className="h-px w-4 bg-line md:w-8" aria-hidden="true" />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}