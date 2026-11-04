import { AlertTriangle, Check, ChevronLeft, ChevronRight, MoveHorizontal } from 'lucide-react';
import TakeSlot from '@/components/projects/TakeSlot';
import { projectStack, takeTransform, REEL } from '@/components/projects/useReel';
import { creatorFirstName, statusInfo } from '@/lib/reelProjects';

const pad = (n) => String(n).padStart(2, '0');

/** The 3D stage. Stateless: takes the object from useReel(). */
export default function ProjectReel({ projects, reel, onPlay }) {
  const { pos, active, intro, dragging, kx, stageWidth, stageRef, stageHandlers } = reel;
  const small = stageWidth < 640;
  const sel = projects[active];
  const name = creatorFirstName(sel.creator);
  const frac = pos - Math.round(pos);
  const nameOpacity = Math.max(0, 1 - Math.abs(frac) * 2.4) * Math.min(1, intro * 1.5);
  const nameSize = Math.round(
    Math.min(240, stageWidth * 0.22, (stageWidth * 1.55) / Math.max(4, name.length))
  );
  const st = statusInfo(sel);
  const atStart = active === 0;
  const atEnd = active === projects.length - 1;

  return (
    <section
      ref={stageRef}
      aria-label="Project reel. Use the left and right arrow keys to move between projects."
      tabIndex={0}
      {...stageHandlers}
      className="relative select-none overflow-hidden rounded-panel border border-line bg-canvas"
      style={{
        height: REEL.STAGE_H,
        touchAction: 'pan-y',
        overscrollBehaviorX: 'contain',
        cursor: dragging ? 'grabbing' : 'grab',
      }}
    >
      {/* giant outlined creator name */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-12 z-0 text-center">
        <span
          className="reel-bigname inline-block whitespace-nowrap font-semibold leading-none"
          style={{
            fontSize: nameSize,
            letterSpacing: '-0.05em',
            opacity: nameOpacity,
            transform: `translateX(${(-frac * 120).toFixed(1)}px)`,
          }}
        >
          {name}
        </span>
      </div>

      {/* floor */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 z-[1] h-[46px] w-[520px] -ml-[260px] rounded-[50%]"
        style={{ top: 498, background: 'var(--reel-floor)', filter: 'blur(16px)' }}
      />
      <div
        aria-hidden="true"
        className="absolute left-1/2 z-[1] h-[70px] w-[640px] -ml-[320px] rounded-[50%] border border-line"
        style={{ top: 486 }}
      />

      {/* stacks */}
      {projects.map((project, i) => {
        const s = projectStack(i, { pos, intro, kx, small });
        if (!s) return null;
        const takes = project.takes.slice(0, 3);
        const creatorName = project.creator?.name || 'unnamed';
        return (
          <div
            key={project.id}
            className="absolute left-1/2"
            style={{
              top: REEL.ANCHOR_TOP,
              width: REEL.TILE_W,
              height: REEL.TILE_H,
              margin: `${-REEL.TILE_H / 2}px 0 0 ${-REEL.TILE_W / 2}px`,
              transform: s.transform,
              transformOrigin: '50% 100%',
              zIndex: s.zIndex,
              opacity: s.opacity,
              pointerEvents: s.clickable ? 'auto' : 'none',
              willChange: 'transform, opacity',
            }}
          >
            {takes.map((take, j) => {
              const t = takeTransform(j, s.fan, small);
              const canPlay = s.center && take.state === 'video';
              return (
                <button
                  key={take.id}
                  type="button"
                  tabIndex={s.center ? 0 : -1}
                  onClick={() => {
                    if (reel.wasDragged()) return;
                    if (canPlay) onPlay(take.videoUrl);
                    else reel.select(i);
                  }}
                  aria-label={`${canPlay ? 'Play' : 'Show'} ${project.title}, take ${j + 1}, with AI creator ${creatorName}`}
                  className="absolute inset-0 rounded-card border-0 bg-transparent p-0"
                  style={{
                    transform: t.transform,
                    transformOrigin: '50% 100%',
                    zIndex: t.zIndex,
                    boxShadow: t.shadow,
                    cursor: dragging ? 'grabbing' : 'pointer',
                  }}
                >
                  <TakeSlot
                    take={take}
                    creator={project.creator}
                    index={j}
                    total={project.takes.length}
                    playing={s.center && j === 0 && !reel.reducedMotion}
                  />
                  <span
                    className="pointer-events-none absolute inset-0 rounded-card bg-canvas"
                    style={{ opacity: t.dim }}
                  />
                </button>
              );
            })}
          </div>
        );
      })}

      {/* hint */}
      <span className="absolute left-4 top-4 z-[500] inline-flex items-center gap-2 rounded-chip border border-line bg-raised px-2.5 py-1.5 t-caption text-ink-muted">
        <MoveHorizontal size={14} strokeWidth={1.75} />
        Drag, swipe or scrub the timeline
      </span>

      {/* bottom overlay */}
      <div className="absolute inset-x-4 bottom-4 z-[500] flex flex-wrap items-end justify-between gap-4 md:inset-x-6 md:bottom-6">
        <div aria-live="polite" className="flex min-w-0 max-w-[520px] flex-col gap-1.5">
          <span className={`inline-flex items-center gap-1.5 self-start rounded-chip px-2 py-1 t-caption text-ink ${st.chip}`}>
            {sel.status === 'rendering' ? <span className="reel-live h-1.5 w-1.5 rounded-full bg-link" /> : null}
            {sel.status === 'ready' ? <Check size={12} strokeWidth={2.6} className="text-success" /> : null}
            {sel.status === 'failed' ? <AlertTriangle size={12} strokeWidth={2} className="text-danger" /> : null}
            {st.text}
          </span>
          <h2 className="line-clamp-2 t-h2 text-ink">{sel.title}</h2>
          <span className="line-clamp-2 t-body-sm text-ink-muted">
            With AI creator {sel.creator?.name || ''} · {sel.format} · {sel.date}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="t-caption tabular-nums text-ink-muted">
            {pad(active + 1)} / {pad(projects.length)}
          </span>
          <ReelButton label="Previous project" onClick={reel.prev} disabled={atStart} Icon={ChevronLeft} />
          <ReelButton label="Next project" onClick={reel.next} disabled={atEnd} Icon={ChevronRight} />
        </div>
      </div>
    </section>
  );
}

function ReelButton({ label, onClick, disabled, Icon }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-11 w-11 place-items-center rounded-btn border border-line bg-raised text-ink transition-colors hover:bg-tint-strong disabled:pointer-events-none disabled:opacity-40"
    >
      <Icon size={20} strokeWidth={1.75} />
    </button>
  );
}
