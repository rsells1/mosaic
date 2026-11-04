import { ChevronLeft, ChevronRight, MoveHorizontal } from 'lucide-react';
import AssetCard from '@/components/brand/AssetCard';
import { projectItem, WHEEL } from '@/components/brand/useAssetWheel';

const pad = (n) => String(n).padStart(2, '0');

/**
 * The 3D asset wheel stage. Stateless: pass it the `wheel` object from useAssetWheel().
 */
export default function AssetWheel({ assets, wheel }) {
  const { pos, intro, active, radius, dragging, auto, introDone, stageRef, stageHandlers, stageWidth } = wheel;
  const small = stageWidth < 560;
  const N = assets.length;
  const selected = assets[active] || assets[0];
  const placed = assets.map((asset, index) => ({
    asset,
    index,
    place: projectItem(index, { pos, count: N, radius, intro, small }),
  }));

  return (
    <section
      ref={stageRef}
      aria-label="Asset wheel. Use the left and right arrow keys to spin."
      className="asset-stage relative h-[620px] min-w-0 select-none overflow-hidden rounded-panel border border-line bg-canvas"
      {...stageHandlers}
      style={{ flex: '999 1 560px', touchAction: 'pan-y', cursor: dragging ? 'grabbing' : 'grab' }}
    >
      <div
        className="absolute left-4 right-4 top-4 flex flex-wrap items-center justify-end gap-2 sm:justify-between"
        style={{ zIndex: 2000 }}
      >
        <span className="hidden items-center gap-2 rounded-chip border border-line bg-raised px-2.5 py-1.5 t-caption text-ink-muted sm:inline-flex">
          <MoveHorizontal size={14} strokeWidth={1.75} />
          Drag to spin · click any asset
        </span>
        <button
          type="button"
          aria-pressed={auto}
          onClick={() => wheel.setAuto(!auto)}
          className="inline-flex min-h-10 items-center gap-2 rounded-btn border border-line bg-raised px-3 py-2 t-label text-ink transition-colors hover:bg-tint"
        >
          <span
            className={`relative inline-block h-4 w-7 rounded-full ${auto ? 'bg-brand' : 'bg-tint-strong'}`}
          >
            <span
              className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-[left] duration-200"
              style={{ left: auto ? 14 : 2 }}
            />
          </span>
          Auto-spin
        </button>
      </div>

      <div
        aria-hidden="true"
        className="absolute rounded-[50%] border border-line"
        style={{
          left: `calc(50% - ${radius}px)`,
          top: WHEEL.CY + WHEEL.ECY - WHEEL.ERY,
          width: 2 * radius,
          height: 2 * WHEEL.ERY,
        }}
      />
      <div
        aria-hidden="true"
        className="absolute rounded-[50%] border border-dashed border-line opacity-60"
        style={{
          left: `calc(50% - ${radius}px)`,
          top: WHEEL.CY + WHEEL.ECY - WHEEL.ERY + 18,
          width: 2 * radius,
          height: 2 * WHEEL.ERY,
        }}
      />

      {placed.map(({ asset, index, place }) => {
        if (!place.onWheel) return null;
        const isActive = index === active;
        const size = isActive ? 10 : 6;
        return (
          <span
            key={`tick-${asset.id}`}
            aria-hidden="true"
            className={`absolute rounded-full ${
              isActive ? 'bg-brand' : place.depth > 0.5 ? 'bg-ink-muted' : 'bg-line'
            }`}
            style={{
              left: `calc(50% + ${place.x.toFixed(1)}px)`,
              top: place.tickTop,
              width: size,
              height: size,
              margin: `${-size / 2}px 0 0 ${-size / 2}px`,
              zIndex: Math.round(place.depth * 1000),
            }}
          />
        );
      })}

      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '50%',
          top: 432,
          width: 240,
          height: 28,
          marginLeft: -120,
          borderRadius: '50%',
          background: 'rgba(18,18,24,0.45)',
          filter: 'blur(12px)',
          zIndex: 900,
        }}
      />

      {placed.map(({ asset, index, place }) => {
        if (!place.onWheel) return null;
        const front = index === active && introDone;
        return (
          <button
            key={asset.id}
            type="button"
            onClick={() => wheel.select(index)}
            aria-label={`${asset.typeLabel}: ${asset.name}${front ? ' (in front)' : ''}`}
            tabIndex={place.clickable ? 0 : -1}
            style={{
              position: 'absolute',
              left: '50%',
              top: WHEEL.CY,
              width: WHEEL.CARD_W,
              height: WHEEL.CARD_H,
              margin: `${-WHEEL.CARD_H / 2}px 0 0 ${-WHEEL.CARD_W / 2}px`,
              padding: 0,
              border: 0,
              background: 'transparent',
              borderRadius: 16,
              transform: place.transform,
              transformOrigin: '50% 50%',
              zIndex: place.zIndex,
              opacity: place.opacity,
              boxShadow: front ? '0 28px 64px rgba(18,18,24,0.45)' : '0 10px 28px rgba(18,18,24,0.22)',
              cursor: 'pointer',
              pointerEvents: place.clickable ? 'auto' : 'none',
              willChange: 'transform, opacity',
            }}
          >
            <AssetCard asset={asset} height={WHEEL.CARD_H} playing={front} />
            {front ? (
              <span
                className="pointer-events-none absolute border-2 border-brand"
                style={{ inset: -2, borderRadius: 18 }}
              />
            ) : null}
          </button>
        );
      })}

      <div
        className="absolute bottom-5 left-4 right-4 flex items-center justify-center gap-4"
        style={{ zIndex: 2000 }}
      >
        <WheelButton label="Previous asset" onClick={wheel.prev}>
          <ChevronLeft size={20} strokeWidth={1.75} />
        </WheelButton>
        <div aria-live="polite" className="flex min-w-[200px] flex-col gap-0.5 text-center">
          <span className="line-clamp-1 t-h3 text-ink">{selected?.name}</span>
          <span className="t-caption tabular-nums text-ink-muted">
            {selected?.typeLabel} · {pad(active + 1)} / {pad(N)}
          </span>
        </div>
        <WheelButton label="Next asset" onClick={wheel.next}>
          <ChevronRight size={20} strokeWidth={1.75} />
        </WheelButton>
      </div>
    </section>
  );
}

function WheelButton({ label, onClick, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-btn border border-line bg-raised text-ink transition-colors hover:bg-tint"
    >
      {children}
    </button>
  );
}
