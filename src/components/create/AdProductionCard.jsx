import { useState } from 'react';
import { AlertTriangle, Loader2, Play } from 'lucide-react';
import Btn from '@/components/Btn';
import SceneTile from '@/components/create/SceneTile';
import DirectionSheet from '@/components/create/DirectionSheet';
import { formatDuration } from '@/lib/format';

function Status({ label, tone }) {
  return (
    <span
      className={
        tone === 'action'
          ? 'rounded-chip bg-brand-soft px-2 py-1 t-caption text-brand'
          : 'rounded-chip bg-tint px-2 py-1 t-caption text-ink-muted'
      }
    >
      {label}
    </span>
  );
}

// One ad in production: its direction, its scenes, where the render has got to,
// and the one action that moves it on.
export default function AdProductionCard({
  job,
  index,
  headline,
  onPlay,
  onRetry,
  onBuild,
  onRedraw,
  building,
}) {
  const [edits, setEdits] = useState([]);
  const scenes = Array.isArray(job.render?.shots) ? job.render.shots : [];
  const state = job.status;
  const direction = state === 'direction';
  const storyboard = state === 'storyboard';
  const done = state === 'complete';
  const failed = state === 'failed';
  const rendering = !done && !failed && !storyboard && !direction;
  const seconds = scenes.reduce((sum, shot) => sum + (Number(shot.seconds) || 0), 0);
  const animated = scenes.filter((shot) => shot.clip_url).length;
  const photos = new Set(scenes.filter((shot) => shot.kind === 'broll').map((shot) => shot.photo));

  const edit = (beatIndex, patch) =>
    setEdits((prev) => {
      const next = [...prev];
      next[beatIndex] = { ...(next[beatIndex] || {}), ...patch };
      return next;
    });

  return (
    <section className="rounded-panel border border-line bg-raised p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="t-caption text-ink-muted">Ad {index + 1}</p>
          <h3 className="mt-1 t-h3 text-ink">{headline || 'Your ad'}</h3>
          <p className="mt-1 t-body-sm text-ink-muted">
            {scenes.length
              ? `${scenes.length} beats · ${seconds}s · 9:16`
              : '9:16 · writing the ad'}
          </p>
        </div>
        {direction ? <Status label="Direction" tone="action" /> : null}
        {done ? <Status label="Ready" /> : null}
        {storyboard ? <Status label="Scenes ready" tone="action" /> : null}
        {failed ? <Status label="Stopped" /> : null}
        {rendering ? (
          <span className="inline-flex items-center gap-1.5 t-caption text-ink-muted">
            <Loader2 size={13} strokeWidth={1.75} className="animate-spin text-brand" />
            Rendering
          </span>
        ) : null}
      </header>

      {direction ? <DirectionSheet shots={scenes} edits={edits} onChange={edit} /> : null}

      {!direction && scenes.length > 0 ? (
        <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-1">
          {scenes.map((shot, sceneIndex) => (
            <SceneTile
              key={`${job.id}-${sceneIndex}`}
              shot={shot}
              index={sceneIndex}
              canRedraw={storyboard}
              redrawLabel={shot.kind === 'broll' ? 'Swap photo' : 'Redraw'}
              onRedraw={
                shot.kind === 'broll' && photos.size < 2
                  ? undefined
                  : () => onRedraw(sceneIndex, shot.kind === 'broll')
              }
            />
          ))}
        </div>
      ) : null}

      {rendering ? (
        <div className="mt-4 space-y-2">
          <div className="h-1 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-brand transition-all duration-700"
              style={{ width: `${Math.max(4, Math.min(100, job.progress || 0))}%` }}
            />
          </div>
          <p className="t-caption text-ink-muted">
            {job.current_step_label || 'Queued'}
            {animated > 0 && scenes.length > 0
              ? ` · ${animated} of ${scenes.length} cuts filmed`
              : ''}
          </p>
        </div>
      ) : null}

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {direction ? (
          <>
            <p className="max-w-[52ch] t-body-sm text-ink-muted">
              This is the ad the video model is told to shoot, beat by beat. Change any line or action
              you want, then approve it: the scenes are drawn from your version.
            </p>
            <Btn onClick={() => onBuild(edits)} disabled={building}>
              {building ? 'Starting the scenes…' : 'Approve direction'}
            </Btn>
          </>
        ) : null}

        {storyboard ? (
          <>
            <p className="max-w-[46ch] t-body-sm text-ink-muted">
              Redraw any scene you are not happy with. Building films {scenes.length} cuts from these
              scenes and stitches them into one file.
            </p>
            <Btn onClick={() => onBuild()} disabled={building}>
              {building ? 'Starting the render…' : 'Build video'}
            </Btn>
          </>
        ) : null}

        {done ? (
          <>
            <p className="t-body-sm text-ink-muted">
              9:16 · {formatDuration(job.duration_s || seconds || 0)} · {scenes.length} cuts
            </p>
            <Btn onClick={onPlay}>
              <Play size={16} strokeWidth={2} />
              Play video
            </Btn>
          </>
        ) : null}

        {failed ? (
          <>
            <p className="flex items-center gap-2 t-body-sm text-danger">
              <AlertTriangle size={15} strokeWidth={1.75} />
              {job.error_message || 'Rendering stopped.'}
            </p>
            <Btn variant="secondary" onClick={onRetry}>
              Try again
            </Btn>
          </>
        ) : null}

        {rendering ? <span className="t-caption text-ink-muted">You can leave this page.</span> : null}
      </footer>
    </section>
  );
}