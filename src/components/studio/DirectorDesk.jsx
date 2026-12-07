import { useState } from 'react';
import { BadgeCheck, Clapperboard, ExternalLink, Eye, Film, RotateCw, Sparkles, Wrench } from 'lucide-react';

const KIND = {
  start: [Sparkles, 'text-link'],
  message: [Clapperboard, 'text-ink'],
  tool: [Wrench, 'text-ink-muted'],
  pass: [BadgeCheck, 'text-emerald-300'],
  review: [RotateCw, 'text-coral'],
  error: [RotateCw, 'text-coral'],
};

const RESULT = {
  satisfied: ['Passed review', 'bg-emerald-500/15 text-emerald-300'],
  needs_revision: ['Revising', 'bg-coral/20 text-coral'],
  evaluating: ['Being graded', 'bg-link/15 text-link'],
  max_iterations_reached: ['Best of 3 rounds', 'bg-white/10 text-ink'],
  failed: ['Did not pass', 'bg-coral/20 text-coral'],
  interrupted: ['Stopped', 'bg-white/10 text-ink'],
};

const MODEL_NAME = { 'claude-haiku-5-5': 'Haiku', 'claude-sonnet-5-5': 'Sonnet', 'claude-opus-5-5': 'Opus' };

const time = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

// The director at work on one ad: what it is doing, every frame and take it
// made (redraws and retakes included), what the grader said, and the full trace.
export default function DirectorDesk({ creative, onPick }) {
  const [open, setOpen] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const agent = creative.render?.agent;
  if (!agent?.session_id) return null;

  const working = ['queued', 'keyframe', 'motion'].includes(creative.status);
  const log = Array.isArray(agent.log) ? agent.log : [];
  const shown = showAll ? log : log.slice(-8);
  const takes = Array.isArray(agent.takes) ? agent.takes : [];
  const result = RESULT[agent.outcome?.result];
  const round = Number(agent.outcome?.iteration) + 1 || 0;
  const usd = (Number(agent.agent_usd) || 0) + (Number(agent.fal_usd) || 0);
  const setSize = Number(agent.set_size) || 1;
  // A finished ad of a set carries its share; while the set is in work the cost is the whole session's.
  const settled = agent.phase === 'done' && setSize > 1;

  return (
    <div className="rounded-card border border-white/10 bg-white/[0.02] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 t-caption uppercase tracking-[0.14em] text-ink-muted">
          <Clapperboard size={13} /> Director{MODEL_NAME[agent.model] ? ` · ${MODEL_NAME[agent.model]}` : ''}
        </span>
        <div className="flex items-center gap-1.5">
          {result ? (
            <span className={`rounded-full px-2 py-0.5 t-caption ${result[1]}`}>
              {result[0]}
              {round > 1 && agent.outcome?.result !== 'max_iterations_reached' ? ` · round ${round}` : ''}
            </span>
          ) : null}
          {working ? (
            <span className="inline-flex items-center gap-1.5 t-caption text-link">
              <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-link" />
              {creative.stage_label || 'Working'}
            </span>
          ) : null}
        </div>
      </div>

      {setSize > 1 ? (
        <p className="mt-1 t-caption text-ink-muted">
          Built in one session with {setSize - 1} other {setSize === 2 ? 'ad' : 'ads'} of this concept
          {agent.key ? ` · ${agent.key === 'ad-1' ? 'the lead ad' : `derived from the lead (${agent.key})`}` : ''}
        </p>
      ) : null}
      {agent.story ? <p className="mt-2 t-body-sm text-ink">{agent.story}</p> : null}

      {takes.length ? (
        <div className="mt-3">
          <div className="t-caption text-ink-muted">Everything it made · {takes.length}</div>
          <div className="mt-1.5 flex gap-2 overflow-x-auto pb-1">
            {takes.map((take, index) => {
              const video = take.kind === 'video';
              const playing = open === index && video;
              return (
                <button
                  key={take.url}
                  type="button"
                  title={take.note || ''}
                  onClick={() => (video ? setOpen(playing ? null : index) : onPick ? onPick(take.url) : window.open(take.url, '_blank', 'noopener'))}
                  className="relative h-24 w-[68px] shrink-0 overflow-hidden rounded-btn border border-white/10 bg-black/40"
                >
                  {video ? (
                    playing ? (
                      <video src={take.url} className="h-full w-full object-cover" autoPlay loop muted playsInline />
                    ) : (
                      <>
                        <video src={`${take.url}#t=0.5`} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                        <span className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white">
                          <Film size={10} />
                        </span>
                      </>
                    )
                  ) : (
                    <img src={take.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  )}
                  <span className="absolute left-1 top-1 rounded bg-black/60 px-1 font-mono text-[9px] text-white">{index + 1}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {shown.length ? (
        <ol className="mt-3 space-y-1.5">
          {shown.map((entry, index) => {
            const [Icon, tone] = KIND[entry.kind] || KIND.message;
            const looked = entry.kind === 'tool' && /^Looked at|^Pulled frames/.test(entry.text);
            return (
              <li key={`${entry.at}-${index}`} className="flex gap-2">
                {looked ? <Eye size={12} className="mt-0.5 shrink-0 text-link" /> : <Icon size={12} className={`mt-0.5 shrink-0 ${tone}`} />}
                <span className={`t-caption ${entry.kind === 'tool' ? 'text-ink-muted' : tone}`}>{entry.text}</span>
                <span className="ml-auto shrink-0 font-mono text-[10px] text-white/30">{time(entry.at)}</span>
              </li>
            );
          })}
        </ol>
      ) : null}
      {log.length > 8 ? (
        <button type="button" onClick={() => setShowAll(!showAll)} className="mt-1.5 t-caption text-ink-muted hover:text-ink">
          {showAll ? 'Show the latest' : `Show all ${log.length} steps`}
        </button>
      ) : null}

      {agent.outcome?.explanation && !working ? (
        <div className="mt-3 rounded-btn bg-black/30 p-2.5 t-caption leading-relaxed text-ink-muted">
          <span className="text-ink">Grader · </span>
          {agent.outcome.explanation}
        </div>
      ) : null}
      {agent.notes ? (
        <div className="mt-2 rounded-btn bg-black/30 p-2.5 t-caption leading-relaxed text-ink-muted">
          <span className="text-ink">Director's notes · </span>
          {agent.notes}
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
        <span className="t-caption text-ink-muted">
          {usd ? `$${usd.toFixed(2)} ${settled ? 'for this ad' : setSize > 1 ? 'spent so far on the set' : 'spent'}` : ''}
          {agent.active_seconds ? `${usd ? ' · ' : ''}${Math.round(agent.active_seconds / 60)} min of work` : ''}
        </span>
        {agent.trace_url ? (
          <a
            href={agent.trace_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 t-caption text-link hover:underline"
          >
            Full trace <ExternalLink size={11} />
          </a>
        ) : null}
      </div>
    </div>
  );
}
