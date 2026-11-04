import { useEffect, useRef } from 'react';
import CreatorAvatar from '@/components/projects/CreatorAvatar';
import { statusInfo } from '@/lib/reelProjects';

const SEGMENT_MIN = 156;

/** Editor-style strip: one segment per project, with a draggable Cobalt playhead. */
export default function ProjectTimeline({ projects, reel }) {
  const N = projects.length;
  const scroller = useRef(null);
  const playFrac = N > 0 ? (Math.max(0, Math.min(N - 1, reel.pos)) + 0.5) / N : 0.5;

  // Keep the active segment in view when the strip is wider than the page.
  useEffect(() => {
    const el = scroller.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const center = ((reel.active + 0.5) / N) * el.scrollWidth;
    el.scrollTo({
      left: center - el.clientWidth / 2,
      behavior: reel.reducedMotion ? 'auto' : 'smooth',
    });
  }, [reel.active, N, reel.reducedMotion]);

  return (
    <section aria-label="Project timeline" className="flex flex-col gap-2">
      <div className="flex justify-between gap-4 t-caption text-ink-muted">
        <span>Newest</span>
        <span className="hidden sm:inline">Timeline · drag the playhead</span>
        <span>Oldest</span>
      </div>
      <div ref={scroller} className="no-scrollbar overflow-x-auto px-0.5 pb-1 pt-3.5">
        <div
          {...reel.scrubHandlers}
          className="relative grid gap-2"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, N)}, minmax(${SEGMENT_MIN}px, 1fr))`,
            touchAction: 'pan-x',
            cursor: 'ew-resize',
          }}
        >
          {projects.map((project, i) => {
            const on = i === reel.active;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => reel.goTo(i)}
                aria-label={`${project.title}, ${project.date}`}
                aria-current={on ? 'true' : undefined}
                className={`relative flex h-[72px] items-center gap-2 overflow-hidden rounded-btn border p-2 text-left text-ink transition-colors ${
                  on ? 'border-brand bg-brand-soft' : 'border-line bg-raised hover:border-ink-muted'
                }`}
              >
                <CreatorAvatar creator={project.creator} size={32} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[13px] font-semibold leading-[18px]">{project.title}</span>
                  <span className="truncate t-caption font-normal text-ink-muted">{project.date}</span>
                </span>
                <span
                  className="absolute inset-x-0 bottom-0 h-[3px]"
                  style={{ background: statusInfo(project).bar }}
                />
              </button>
            );
          })}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 -top-3.5 z-[5] -ml-px w-0.5 bg-brand"
            style={{ left: `${(playFrac * 100).toFixed(3)}%` }}
          >
            <span
              className="absolute -left-1.5 top-0 h-3.5 w-3.5 bg-brand"
              style={{ borderRadius: '4px 4px 7px 7px' }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
