import { useEffect, useRef } from 'react';
import { ensureFont } from '@/lib/layers';
import { paintElement } from '@/lib/shapes';

// One 3D element: a shape or extruded type, painted lit, sized to fill its box.
export function Element({ layer, selected = false, className = '', style }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    let live = true;
    const paint = () => {
      if (live) paintElement(canvas, layer, { selected });
    };
    paint();
    if (layer?.type === 'text3d') ensureFont(layer).then(paint).catch(() => {});
    return () => {
      live = false;
    };
  }, [layer, selected]);

  return (
    <canvas
      ref={ref}
      width={512}
      height={512}
      aria-hidden
      className={className}
      style={{ objectFit: 'contain', ...style }}
    />
  );
}

export default Element;