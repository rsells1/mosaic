import { useState } from 'react';
import { Film, LayoutPanelLeft } from 'lucide-react';
import { ASPECT_INFO, modelLabel } from '@/lib/studio';

const PHASES = [
  ['board', 'Board'],
  ['frames', 'Frames'],
  ['board_review', 'Check'],
  ['voice', 'Voice'],
  ['clips', 'Shots'],
  ['clip_review', 'Dailies'],
  ['cut', 'Cut'],
  ['captions', 'Captions'],
  ['done', 'Done'],
];

// Where one shot is: drawn, checked, filmed, approved.
function shotState(shot) {
  if (!shot.frame_url) return shot.prev_frame ? ['Redrawing', 'text-coral', true] : ['Drawing', 'text-link', true];
  if (shot.clip_checked) return ['Approved take', 'text-emerald-300', false];
  if (shot.clip_done) return ['Filmed', 'text-ink', false];
  if (shot.clip_req || shot.meta_req) return [shot.prev_clip ? 'Retaking' : 'Filming', 'text-link', true];
  if (shot.frame_ok) return ['Frame approved', 'text-emerald-300', false];
  return ['Drawn', 'text-ink', false];
}

// The storyboard behind a video ad: every shot's frame, its line, where it is
// in the pipeline, and its take once filmed.
export default function Storyboard({ creative, catalog }) {
  const [playing, setPlaying] = useState(null);
  const [showPrompts, setShowPrompts] = useState(false);
  const film = creative.render?.film;
  const shots = Array.isArray(film?.shots) ? film.shots.filter((shot) => !shot.dead) : [];
  const phase = film?.phase || (creative.status === 'ready' ? 'done' : '');
  if (!film) return null;

  const info = ASPECT_INFO[creative.aspect_ratio] || ASPECT_INFO['9:16'];
  const step = PHASES.findIndex(([key]) => key === phase);

  return (
    <div className="rounded-card border border-white/10 bg-white/[0.02] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 t-caption uppercase tracking-[0.14em] text-ink-muted">
          <LayoutPanelLeft size={13} /> Storyboard
        </span>
        <span className="t-caption text-ink-muted">
          {shots.length ? `${shots.length} shots` : 'Boarding'}
          {film.seconds ? ` · ${Math.round(film.seconds)}s` : ''}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {PHASES.map(([key, label], index) => (
          <span
            key={key}
            className={`rounded-full px-2 py-0.5 t-caption ${
              index < step || phase === 'done'
                ? 'bg-white/[0.06] text-ink-muted'
                : index === step
                  ? 'bg-link/15 text-link'
                  : 'text-white/30'
            }`}
          >
            {label}
          </span>
        ))}
      </div>

      {film.story ? <p className="mt-2 t-body-sm text-ink-muted">{film.story}</p> : null}

      {shots.length ? (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {shots.map((shot) => {
            const [state, tone, live] = shotState(shot);
            const canPlay = Boolean(shot.clip_url && shot.clip_done);
            const isPlaying = playing === shot.n && canPlay;
            return (
              <button
                key={shot.n}
                type="button"
                onClick={() => canPlay && setPlaying(isPlaying ? null : shot.n)}
                className={`w-[132px] shrink-0 text-left ${canPlay ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <div
                  className="relative overflow-hidden rounded-btn border border-white/10 bg-black/40"
                  style={{ aspectRatio: `${info.w} / ${info.h}` }}
                >
                  {isPlaying ? (
                    <video src={shot.clip_url} className="h-full w-full object-cover" autoPlay loop muted playsInline />
                  ) : shot.frame_url || shot.prev_frame ? (
                    <img
                      src={shot.frame_url || shot.prev_frame}
                      alt=""
                      className={`h-full w-full object-cover ${shot.frame_url ? '' : 'opacity-40'}`}
                    />
                  ) : (
                    <div className="reel-shimmer h-full w-full" />
                  )}
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-white">
                    {shot.n} · {shot.role}
                  </span>
                  {canPlay && !isPlaying ? (
                    <span className="absolute bottom-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white">
                      <Film size={11} />
                    </span>
                  ) : null}
                </div>
                <div className={`mt-1 inline-flex items-center gap-1 t-caption ${tone}`}>
                  {live ? <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-current" /> : null}
                  {state}
                </div>
                <p className="line-clamp-3 t-caption text-ink-muted">
                  {shot.line ? `“${shot.line}”` : <span className="italic">No line</span>}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}

      {shots.some((shot) => shot.motion || shot.frame_prompt) ? (
        <div className="mt-2 border-t border-white/[0.06] pt-2">
          <button type="button" onClick={() => setShowPrompts(!showPrompts)} className="t-caption text-ink-muted hover:text-ink">
            {showPrompts ? 'Hide' : 'Show'} the shot prompts
          </button>
          {showPrompts ? (
            <ol className="mt-2 space-y-2">
              {film.continuity ? (
                <li className="rounded-btn bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed text-ink-muted">
                  <span className="text-ink">Continuity · </span>
                  {film.continuity}
                </li>
              ) : null}
              {shots.map((shot) => (
                <li key={shot.n} className="rounded-btn bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed text-ink-muted">
                  <span className="text-ink">
                    Shot {shot.n} · {modelLabel(catalog, shot.clip_model || shot.model)}
                  </span>
                  <div className="mt-1">Frame: {shot.frame_prompt}</div>
                  {shot.motion ? <div className="mt-1">Motion: {shot.motion}</div> : null}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
