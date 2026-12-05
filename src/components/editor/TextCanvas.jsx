import { useEffect, useRef, useState } from 'react';
import { drawText, ensureFont } from '@/lib/layers';

// A text layer, painted with the same code as the export.
export default function TextCanvas({ layer, width, height, frameW }) {
  const ref = useRef(null);
  const [fontTick, setFontTick] = useState(0);

  useEffect(() => {
    let live = true;
    ensureFont(layer).then(() => live && setFontTick((n) => n + 1));
    return () => {
      live = false;
    };
  }, [layer.font, layer.weight, layer.italic]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || width < 1 || height < 1) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawText(ctx, layer, width, height, frameW);
  }, [layer, width, height, frameW, fontTick]);

  return <canvas ref={ref} style={{ width, height, display: 'block' }} />;
}
