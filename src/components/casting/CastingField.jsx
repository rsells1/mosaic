import { memo } from 'react';
import { Move, Shuffle } from 'lucide-react';
import CreatorImage from '@/components/casting/CreatorImage';
import { FIELD } from '@/components/casting/useCastingField';

const FACE = { x: 0.5, y: 0.42 };

// Memoized because every tile moves on every frame while its picture stays the same.
const Portrait = memo(function Portrait({ src, name }) {
  return (
    <span className="absolute inset-0 block overflow-hidden rounded-full bg-tint-strong">
      {src ? (
        <CreatorImage
          src={src}
          width={280}
          height={280}
          focalPoint={FACE}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center t-h2 text-ink-muted">{name.charAt(0)}</span>
      )}
    </span>
  );
});

const firstName = (name) => String(name || '').split(/\s+/)[0];

/** The pannable fisheye field. Stateless: takes `field` from useCastingField(). */
export default function CastingField({ creators, field, visibleCount, onClearFilters }) {
  const { layout, focus, hasMatch, intro, dragging, small, fieldScale, stageRef, handlers } = field;
  const sel = creators[focus];

  return (
    <section
      ref={stageRef}
      aria-label="Casting field. Use the arrow keys to move between AI creators."
      tabIndex={0}
      {...handlers}
      className="relative w-full select-none overflow-hidden rounded-panel border border-line bg-canvas"
      style={{
        height: small ? FIELD.STAGE_H_SMALL : FIELD.STAGE_H,
        // On a phone, vertical swipes keep scrolling the page.
        touchAction: small ? 'pan-y' : 'none',
        cursor: dragging ? 'grabbing' : 'grab',
      }}
    >
      <Ring size={560 * fieldScale} className="border border-line" />
      <Ring size={360 * fieldScale} className="border border-line" />
      <Ring size={210 * fieldScale} className="cast-breathe border border-dashed border-line" />

      {layout.map((p) => {
        const creator = creators[p.k];
        const focused = hasMatch && p.k === focus;
        const scale = p.scale * fieldScale * (0.55 + 0.45 * intro);
        const opacity = p.fade * (p.match ? 1 : 0.14) * Math.min(1, intro * 1.6);
        const showName = (focused || p.scale > 0.95) && p.match;
        return (
          <button
            key={creator.id}
            type="button"
            onClick={() => field.select(p.k)}
            aria-label={`Audition ${creator.name}, AI creator${creator.vibe ? `, ${creator.vibe}` : ''}`}
            tabIndex={p.match && p.scale > 0.6 ? 0 : -1}
            className="absolute left-1/2 top-1/2 rounded-full bg-transparent p-0"
            style={{
              width: FIELD.TILE,
              height: FIELD.TILE,
              margin: `${-FIELD.TILE / 2}px 0 0 ${-FIELD.TILE / 2}px`,
              transform: `translate(${(p.px * fieldScale).toFixed(1)}px, ${(p.py * fieldScale).toFixed(1)}px) scale(${scale.toFixed(3)})`,
              opacity,
              visibility: opacity <= 0 ? 'hidden' : 'visible',
              zIndex: Math.round(p.scale * 100) + (focused ? 200 : 0),
              cursor: 'pointer',
              pointerEvents: p.match && p.fade > 0.3 ? 'auto' : 'none',
              willChange: 'transform, opacity',
              boxShadow: focused
                ? '0 0 0 3px var(--bg), 0 0 0 6px var(--brand), var(--reel-shadow-front)'
                : '0 0 0 1px var(--line)',
            }}
          >
            <Portrait src={creator.avatar_image} name={creator.name} />
            {showName ? (
              <span
                className={`absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-chip px-2 py-0.5 t-caption text-white ${
                  focused ? 'bg-brand' : 'bg-[#121218]/80'
                }`}
              >
                {focused ? `AI creator · ${firstName(creator.name)}` : firstName(creator.name)}
              </span>
            ) : null}
          </button>
        );
      })}

      {/* viewfinder */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 z-[900] h-[176px] w-[176px]"
        style={{
          margin: `${-88 * fieldScale}px 0 0 ${-88 * fieldScale}px`,
          transform: `scale(${fieldScale})`,
        }}
      >
        <span className="absolute left-0 top-0 h-[26px] w-[26px] rounded-tl-[6px] border-l-2 border-t-2 border-ink" />
        <span className="absolute right-0 top-0 h-[26px] w-[26px] rounded-tr-[6px] border-r-2 border-t-2 border-ink" />
        <span className="absolute bottom-0 left-0 h-[26px] w-[26px] rounded-bl-[6px] border-b-2 border-l-2 border-ink" />
        <span className="absolute bottom-0 right-0 h-[26px] w-[26px] rounded-br-[6px] border-b-2 border-r-2 border-ink" />
      </div>

      {!hasMatch ? (
        <div className="absolute inset-x-6 top-1/2 z-[950] mx-auto max-w-[320px] -translate-y-1/2 rounded-card border border-line bg-raised p-5 text-center">
          <p className="t-label text-ink">No AI creators match those filters</p>
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-2 t-label text-link underline-offset-2 hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : null}

      {/* overlays */}
      <div className="pointer-events-none absolute inset-x-4 top-4 z-[1000] flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 rounded-chip border border-line bg-raised px-2.5 py-1.5 t-caption text-ink">
          <span className="reel-live h-2 w-2 rounded-full bg-coral" />
          Casting · {visibleCount} AI creators in the field
        </span>
        <button
          type="button"
          onClick={field.shuffle}
          disabled={visibleCount < 2}
          className="pointer-events-auto inline-flex min-h-10 items-center gap-2 rounded-btn border border-line bg-raised px-3 text-[13px] font-medium text-ink transition-colors hover:bg-tint-strong disabled:opacity-40"
        >
          <Shuffle size={16} strokeWidth={1.75} />
          Surprise me
        </button>
      </div>
      <div className="pointer-events-none absolute inset-x-4 bottom-4 z-[1000] flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 rounded-chip border border-line bg-raised px-2.5 py-1.5 t-caption text-ink-muted">
          <Move size={14} strokeWidth={1.75} />
          Drag anywhere to explore · whoever lands in frame auditions
        </span>
        {hasMatch ? (
          <span className="t-caption text-ink-muted">
            In frame: <span className="text-ink">{sel?.name}</span>
          </span>
        ) : null}
      </div>
    </section>
  );
}

function Ring({ size, className }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 top-1/2 rounded-full ${className}`}
      style={{ width: size, height: size, margin: `${-size / 2}px 0 0 ${-size / 2}px` }}
    />
  );
}