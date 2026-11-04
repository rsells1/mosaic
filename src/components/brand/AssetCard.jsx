import { memo, useState } from 'react';
import { Package, Sparkles } from 'lucide-react';

/**
 * One brand-kit asset, rendered as a card that fills its box.
 * Sizes inside scale with the card via container query units (cqw),
 * so the same component works in the wheel (210×280), grid and detail panel.
 */
function AssetCard({ asset: a, width = '100%', height = 290, playing = false }) {
  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        containerType: 'size',
        borderRadius: 16,
        overflow: 'hidden',
        background: a.bg,
        color: a.ink,
        userSelect: 'none',
      }}
    >
      <Body a={a} playing={playing} />
      <span style={chip({ top: 8, left: 8 })}>{a.typeLabel}</span>
    </div>
  );
}

export default memo(AssetCard);

const fill = (extra) => ({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  ...extra,
});

const chip = (pos) => ({
  position: 'absolute',
  ...pos,
  background: 'rgba(18,18,24,0.72)',
  color: '#F5F4F0',
  fontSize: 12,
  lineHeight: '16px',
  fontWeight: 500,
  letterSpacing: '0.01em',
  padding: '2px 6px',
  borderRadius: 6,
});

const center = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const PADDING = { logo: '18%', icon: '30%' };

function Body({ a, playing }) {
  const [broken, setBroken] = useState(false);

  if (a.type === 'color') return <Swatch a={a} />;
  if (a.type === 'font') return <Specimen a={a} />;
  if (a.type === 'clip') return <Clip a={a} playing={playing} />;

  if (!a.imageUrl || broken) {
    return (
      <div style={{ ...center, flexDirection: 'column', gap: 8, padding: '12cqw', textAlign: 'center' }}>
        {a.type === 'product' ? (
          <Package size={36} strokeWidth={1.75} />
        ) : (
          <Sparkles size={36} strokeWidth={1.75} />
        )}
        <span style={{ fontSize: 'clamp(12px, 6cqw, 18px)', lineHeight: 1.25, fontWeight: 500 }}>{a.name}</span>
      </div>
    );
  }

  const photo = a.type === 'product' || a.type === 'image';
  return (
    <img
      src={a.imageUrl}
      alt=""
      draggable={false}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      style={fill({
        objectFit: photo ? 'cover' : 'contain',
        padding: PADDING[a.type] || 0,
      })}
    />
  );
}

function Swatch({ a }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '6cqw',
        right: '6cqw',
        bottom: '6cqw',
        background: 'rgba(255,255,255,0.94)',
        color: '#121218',
        borderRadius: 10,
        padding: '3.5cqw 4.5cqw',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <span style={{ fontSize: 'clamp(12px, 6.4cqw, 22px)', lineHeight: 1.2, fontWeight: 600, letterSpacing: '-0.01em' }}>
        {a.name}
      </span>
      <span style={{ fontSize: 'clamp(12px, 5cqw, 16px)', lineHeight: 1.3, fontWeight: 500, color: '#5C5C66', fontVariantNumeric: 'tabular-nums' }}>
        {a.hex}
      </span>
    </div>
  );
}

function Specimen({ a }) {
  const base = { fontFamily: a.family, color: a.ink };
  return (
    <div style={{ ...center, flexDirection: 'column', gap: '2cqw', paddingBottom: '6cqw', textAlign: 'center' }}>
      <span style={{ ...base, fontWeight: 600, fontSize: '44cqw', lineHeight: 1, letterSpacing: '-0.03em' }}>Aa</span>
      <span style={{ ...base, fontSize: 'clamp(12px, 6.4cqw, 22px)', lineHeight: 1.2, fontWeight: 600, padding: '0 6cqw' }}>
        {a.name}
      </span>
      <span style={{ ...base, fontSize: 'clamp(12px, 4.6cqw, 15px)', lineHeight: 1.3, opacity: 0.8 }}>AaBbCc 0123</span>
    </div>
  );
}

// Only the card in front plays, so a kit full of footage doesn't decode every clip at once.
function Clip({ a, playing }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#121218', overflow: 'hidden' }}>
      {a.videoUrl ? (
        <video
          key={playing ? 'playing' : 'still'}
          src={a.videoUrl}
          poster={a.poster || undefined}
          autoPlay={playing}
          muted
          loop
          playsInline
          preload="metadata"
          style={fill({ objectFit: 'cover' })}
        />
      ) : null}
      {!playing ? (
        <div style={center}>
          <svg viewBox="0 0 44 44" aria-hidden="true" style={{ width: '20cqw', height: '20cqw' }}>
            <circle cx="22" cy="22" r="22" fill="rgba(18,18,24,0.6)" />
            <path d="M18 14 L31 22 L18 30 Z" fill="#F5F4F0" />
          </svg>
        </div>
      ) : null}
    </div>
  );
}
