import { useState } from 'react';
import { Clapperboard, Eye, RotateCw } from 'lucide-react';
import { modelLabel } from '@/lib/studio';

const VERDICT = {
  approve: ['Approved', 'bg-emerald-500/15 text-emerald-300'],
  reshoot: ['Re-shot', 'bg-coral/20 text-coral'],
  ship: ['Shipped', 'bg-emerald-500/15 text-emerald-300'],
  retake: ['Retake', 'bg-coral/20 text-coral'],
};

// What the director saw at each step: frame reviews, takes, verdicts and the
// prompt the video model was actually given.
export default function DirectorReview({ creative, catalog }) {
  const [showPrompt, setShowPrompt] = useState(false);
  const entries = Array.isArray(creative.review) ? creative.review : [];
  const prompt = creative.render?.final_motion || '';
  const reviewing = ['frame_review', 'film_review'].includes(creative.render?.stage);
  if (!entries.length && !prompt && !reviewing) return null;

  return (
    <div className="rounded-card border border-white/10 bg-white/[0.02] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 t-caption uppercase tracking-[0.14em] text-ink-muted">
          <Clapperboard size={13} /> Director's review
        </span>
        {reviewing ? (
          <span className="inline-flex items-center gap-1.5 t-caption text-link">
            <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-link" />
            {creative.render?.stage === 'frame_review' ? 'Looking at the frame' : 'Watching the take'}
          </span>
        ) : null}
      </div>

      <ol className="mt-3 space-y-2.5">
        {entries.map((entry, index) => {
          const [label, tone] = VERDICT[entry.verdict] || [entry.verdict, 'bg-white/10 text-ink'];
          return (
            <li key={`${entry.at}-${index}`} className="flex gap-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.06] text-ink-muted">
                {entry.stage === 'frame' ? <Eye size={12} /> : <RotateCw size={12} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="t-label text-ink">
                    {entry.stage === 'frame' ? 'Frame' : 'Take'} {entry.take}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 t-caption ${tone}`}>{label}</span>
                  {entry.score ? <span className="font-mono t-caption text-ink-muted">{entry.score}/10</span> : null}
                </div>
                {entry.note ? <p className="mt-0.5 t-body-sm text-ink-muted">{entry.note}</p> : null}
                {entry.issues?.length && ['reshoot', 'retake'].includes(entry.verdict) ? (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 t-caption text-ink-muted">
                    {entry.issues.slice(0, 4).map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {prompt ? (
        <div className="mt-3 border-t border-white/[0.06] pt-2">
          <button type="button" onClick={() => setShowPrompt(!showPrompt)} className="t-caption text-ink-muted hover:text-ink">
            {showPrompt ? 'Hide' : 'Show'} the directed prompt
            {creative.render?.final_model ? ` · ${modelLabel(catalog, creative.render.final_model)}` : ''}
          </button>
          {showPrompt ? (
            <p className="mt-2 whitespace-pre-wrap rounded-btn bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed text-ink-muted">
              {prompt}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
