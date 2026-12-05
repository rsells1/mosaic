import { useEffect, useRef, useState } from 'react';
import TextCanvas from '@/components/editor/TextCanvas';
import { Element } from '@/components/editor/Shape3D';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function content(layer, width, height) {
  if (layer.type === 'image') {
    return (
      <img src={layer.src} alt="" draggable={false} className="h-full w-full select-none object-cover" />
    );
  }
  if (layer.type === 'text') {
    return <TextCanvas layer={layer} width={width} height={height} frameW={1080} />;
  }
  return <Element layer={layer} className="h-full w-full" />;
}

function Plane({ layer, frameW, frameH, z, selected, onSelect }) {
  const width = Math.max(2, layer.w * frameW);
  const height = Math.max(2, layer.h * frameH);
  return (
    <div
      style={{
        position: 'absolute',
        left: layer.x * frameW,
        top: layer.y * frameH,
        width,
        height,
        transform: `translateZ(${z}px) rotate(${layer.rotation || 0}deg)`,
        opacity: layer.opacity ?? 1,
        transformStyle: 'preserve-3d',
      }}
    >
      <div
        onClick={(event) => {
          event.stopPropagation();
          onSelect(layer.id);
        }}
        className="relative h-full w-full cursor-pointer overflow-hidden"
        style={{
          outline: selected ? '1px solid rgba(125,151,255,0.9)' : '1px solid rgba(255,255,255,0.16)',
          background: 'rgba(12,12,18,0.9)',
          boxShadow: selected
            ? '0 0 0 1px rgba(125,151,255,0.45), 0 18px 46px rgba(0,0,0,0.6), 0 0 40px rgba(47,91,255,0.28)'
            : '0 16px 40px rgba(0,0,0,0.55)',
        }}
      >
        {content(layer, width, height)}
      </div>
      <span
        className={`absolute -top-6 left-0 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11px] ${
          selected ? 'bg-[#2f5bff] text-white' : 'bg-black/60 text-white/80'
        }`}
      >
        {layer.name}
      </span>
    </div>
  );
}

// The layer stack pulled apart in depth: every layer is a plane in its own
// place, and dragging turns the whole stack to read the gap between them.
export default function Exploded({ doc, selected, onSelect, gap = 0.55 }) {
  const box = useRef(null);
  const drag = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [tilt, setTilt] = useState({ x: -8, y: 24 });

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const visible = doc.layers.filter((layer) => layer.visible);
  const frameW =
    size.w > 0 && size.h > 0
      ? Math.max(80, Math.min(size.w * 0.42, size.h * 0.52 * (doc.width / doc.height)))
      : 0;
  const frameH = frameW * (doc.height / doc.width);
  const step = 16 + gap * 44;
  const depth = ((visible.length - 1) * step) / 2;

  const start = (event) => {
    drag.current = { x: event.clientX, y: event.clientY, tx: tilt.x, ty: tilt.y };
  };
  const move = (event) => {
    const held = drag.current;
    if (!held) return;
    setTilt({
      x: clamp(held.tx - (event.clientY - held.y) * 0.2, -40, 40),
      y: clamp(held.ty + (event.clientX - held.x) * 0.28, -70, 70),
    });
  };
  const end = () => {
    drag.current = null;
  };

  return (
    <div
      ref={box}
      className="relative h-full w-full touch-none select-none overflow-hidden"
      style={{ background: '#07070b', perspective: '1500px' }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onClick={() => onSelect('')}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.055) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
        style={{ background: 'linear-gradient(to top, #07070b, transparent)' }}
      />
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          style={{
            width: frameW || 1,
            height: frameH || 1,
            transformStyle: 'preserve-3d',
            transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
            transition: drag.current ? 'none' : 'transform 240ms ease-out',
          }}
        >
          {visible.map((layer, index) => (
            <Plane
              key={layer.id}
              layer={layer}
              frameW={frameW}
              frameH={frameH}
              z={index * step - depth}
              selected={layer.id === selected}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
      <span className="pointer-events-none absolute bottom-4 right-4 font-mono text-[11px] text-white/35">
        drag to turn the stack
      </span>
    </div>
  );
}