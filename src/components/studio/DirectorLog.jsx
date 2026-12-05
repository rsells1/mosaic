import { useEffect, useRef } from 'react';
import { AlertTriangle, Brain, CheckCircle2, Cpu, PenLine, Rocket, Shuffle, Sparkles } from 'lucide-react';

const ICONS = {
  start: Rocket,
  strategy: Brain,
  route: Cpu,
  plan: Sparkles,
  write: PenLine,
  render: Rocket,
  ready: CheckCircle2,
  done: CheckCircle2,
  remix: Shuffle,
  warn: AlertTriangle,
  error: AlertTriangle,
};

const TONES = {
  ready: 'text-success',
  done: 'text-success',
  warn: 'text-coral',
  error: 'text-danger',
  strategy: 'text-link',
  route: 'text-[#c4b5fd]',
};

const time = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

export default function DirectorLog({ log = [], live }) {
  const end = useRef(null);
  const rows = log.slice(-60);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [rows.length]);

  return (
    <div className="studio-panel flex max-h-[520px] flex-col rounded-card">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <p className="inline-flex items-center gap-2 t-label text-ink">
          <Brain size={15} /> Director's log
        </p>
        {live ? (
          <span className="inline-flex items-center gap-1.5 t-caption text-ink-muted">
            <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-success" /> Live
          </span>
        ) : null}
      </div>
      <ol className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {rows.map((row, index) => {
          const Icon = ICONS[row.kind] || Sparkles;
          return (
            <li key={`${row.at}-${index}`} className="flex animate-fade-up gap-3">
              <Icon size={14} className={`mt-0.5 shrink-0 ${TONES[row.kind] || 'text-ink-muted'}`} />
              <div className="min-w-0">
                <p className="t-body-sm text-ink">{row.text}</p>
                <p className="font-mono t-caption text-ink-muted">{time(row.at)}</p>
              </div>
            </li>
          );
        })}
        <li ref={end} aria-hidden="true" />
      </ol>
    </div>
  );
}
