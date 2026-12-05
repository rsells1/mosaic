import { useEffect, useRef } from 'react';
import { ensureFont, snapshots } from '@/lib/layers';
import { paintElement } from '@/lib/shapes';

// A 3D layer on the stage: its element painted into its own canvas inside the
// layer's box. The canvas is registered so export can paint it into the PNG.
export default function Layer3D({ layer }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    let live = true;

    const paint = () => {
      if (!live) return;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(32, Math.round(rect.width || 1));
      const h = Math.max(32, Math.round(rect.height || 1));
      const scale = Math.min(2, 1024 / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      paintElement(canvas, layer);
      snapshots.set(layer.id, canvas);
    };

    paint();
    if (layer.type === 'text3d') ensureFont(layer).then(paint).catch(() => {});

    return () => {
      live = false;
      snapshots.delete(layer.id);
    };
  }, [layer]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={`block h-full w-full ${layer.spin && layer.type !== 'text3d' ? 'layer3d-turn' : ''}`}
    />
  );
}