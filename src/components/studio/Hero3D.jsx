import { useMemo, useRef, useState } from 'react';
import { Element } from '@/components/editor/Shape3D';

const SAMPLE = [
  { top: '#2f5bff', bottom: '#120a3a', kicker: 'NEW DROP', line: 'Glow that\nlasts all day', cta: 'Shop now' },
  { top: '#ff6b4a', bottom: '#3a0d12', kicker: '48 HRS ONLY', line: '40% off\neverything', cta: 'Claim offer' },
  { top: '#16c79a', bottom: '#062a24', kicker: 'REAL REVIEW', line: '"I stopped\nhitting snooze"', cta: 'Try it free' },
  { top: '#a855f7', bottom: '#1e0b33', kicker: 'BEFORE / AFTER', line: 'Day 1 vs\nDay 30', cta: 'See results' },
  { top: '#f5c451', bottom: '#33240a', kicker: 'BESTSELLER', line: 'The one\neveryone asks for', cta: 'Get yours' },
];

const CARDS = [
  { left: 1, top: 20, width: 21, rot: -9, z: -160, delay: 0 },
  { left: 24, top: 6, width: 25, rot: -3, z: 70, delay: 0.9 },
  { left: 54, top: 24, width: 21, rot: 8, z: -110, delay: 1.8 },
  { left: 12, top: 56, width: 19, rot: -6, z: -260, delay: 2.7 },
  { left: 61, top: 60, width: 19, rot: 6, z: -240, delay: 3.6 },
];

const ORBS = [
  {
    layer: { type: 'shape3d', shape: 'knot', material: 'chrome', color: '#e8ecf4' },
    left: 46,
    top: 2,
    size: 74,
    delay: 0.4,
  },
  {
    layer: { type: 'shape3d', shape: 'coin', material: 'gold', color: '#f5c451' },
    left: 43,
    top: 62,
    size: 62,
    delay: 1.4,
  },
  {
    layer: { type: 'shape3d', shape: 'badge', material: 'neon', color: '#ff2fd0' },
    left: 2,
    top: 40,
    size: 54,
    delay: 2.2,
  },
];

// A stand-in ad, for accounts that have not rendered yet.
function SampleCard({ ad }) {
  return (
    <div
      className="relative h-full w-full"
      style={{ background: `linear-gradient(160deg, ${ad.top}, ${ad.bottom})` }}
    >
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(circle at 62% 34%, rgba(255,255,255,0.5), transparent 62%)',
        }}
      />
      <span className="absolute left-3 top-3 font-mono text-[9px] tracking-[0.16em] text-white/85">
        {ad.kicker}
      </span>
      <p className="absolute inset-x-3 bottom-12 whitespace-pre-line text-[13px] font-black leading-[1.05] text-white">
        {ad.line}
      </p>
      <span className="absolute bottom-4 left-3 rounded-full bg-white px-3 py-1 text-[9px] font-bold text-[#111]">
        {ad.cta}
      </span>
    </div>
  );
}

function AdCard({ cover, ad, config }) {
  return (
    <div
      className="absolute"
      style={{
        left: `${config.left}%`,
        top: `${config.top}%`,
        width: `${config.width}%`,
        transform: `translateZ(${config.z}px) rotate(${config.rot}deg)`,
        transformStyle: 'preserve-3d',
      }}
    >
      <div style={{ animation: `hero-float 7s ease-in-out ${config.delay}s infinite` }}>
        <div className="relative aspect-[9/16] overflow-hidden rounded-[14px] border border-white/15 shadow-[0_30px_70px_rgba(0,0,0,0.6)]">
          {cover ? (
            <img src={cover} alt="" className="h-full w-full object-cover" />
          ) : (
            <SampleCard ad={ad} />
          )}
        </div>
      </div>
    </div>
  );
}

// The studio's floating wall of finished ads, turning a little with the pointer.
export default function Hero3D({ covers = [] }) {
  const box = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const ads = useMemo(() => CARDS.map((_, i) => covers[i] || ''), [covers]);

  const move = (event) => {
    const el = box.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTilt({
      x: (event.clientX - rect.left) / rect.width - 0.5,
      y: (event.clientY - rect.top) / rect.height - 0.5,
    });
  };

  return (
    <div
      ref={box}
      className="relative h-full w-full overflow-hidden"
      onPointerMove={move}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <div className="absolute inset-0" style={{ perspective: '1200px' }}>
        <div
          className="absolute inset-0"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateY(${tilt.x * 16}deg) rotateX(${tilt.y * -10}deg)`,
            transition: 'transform 400ms ease-out',
          }}
        >
          {CARDS.map((config, index) => (
            <AdCard key={index} cover={ads[index]} ad={SAMPLE[index]} config={config} />
          ))}
          {ORBS.map((orb, index) => (
            <div
              key={`orb-${index}`}
              className="absolute"
              style={{
                left: `${orb.left}%`,
                top: `${orb.top}%`,
                width: `${orb.size}px`,
                height: `${orb.size}px`,
                transform: `translateZ(${120 + index * 40}px)`,
                animation: `hero-float 6s ease-in-out ${orb.delay}s infinite`,
              }}
            >
              <Element layer={orb.layer} className="h-full w-full" />
            </div>
          ))}
        </div>
      </div>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(70% 60% at 70% 20%, rgba(185,199,255,0.16), transparent 70%)',
        }}
      />
    </div>
  );
}