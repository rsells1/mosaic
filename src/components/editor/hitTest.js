import { loadImage } from '@/lib/layers';

// Alpha samplers per image, so a click on the transparent part of a cut-out
// falls through to the layer underneath.
const samplers = new Map();

function sampler(src) {
  if (samplers.has(src)) return samplers.get(src);
  const entry = { ready: false, data: null, w: 0, h: 0 };
  samplers.set(src, entry);
  loadImage(src)
    .then((img) => {
      const w = 256;
      const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * 256));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      try {
        entry.data = ctx.getImageData(0, 0, w, h).data;
        entry.w = w;
        entry.h = h;
      } catch (error) {
        entry.data = null; // Cross-origin: treat the whole box as solid.
      }
      entry.ready = true;
    })
    .catch(() => {
      entry.ready = true;
    });
  return entry;
}

// Point (fractions of the frame) → the top-most layer under it.
export function layerAt(doc, fx, fy) {
  const W = doc.width;
  const H = doc.height;
  for (let i = doc.layers.length - 1; i >= 0; i -= 1) {
    const layer = doc.layers[i];
    if (!layer.visible) continue;
    const cx = (layer.x + layer.w / 2) * W;
    const cy = (layer.y + layer.h / 2) * H;
    const angle = (-(layer.rotation || 0) * Math.PI) / 180;
    const dx = fx * W - cx;
    const dy = fy * H - cy;
    const lx = dx * Math.cos(angle) - dy * Math.sin(angle);
    const ly = dx * Math.sin(angle) + dy * Math.cos(angle);
    const bw = layer.w * W;
    const bh = layer.h * H;
    if (Math.abs(lx) > bw / 2 || Math.abs(ly) > bh / 2) continue;
    if (layer.type === 'image' && layer.role !== 'background') {
      const s = sampler(layer.src);
      if (s.data) {
        // object-fit: cover inside the box.
        const scale = Math.max(bw / s.w, bh / s.h);
        const px = Math.floor((lx + (s.w * scale) / 2) / scale);
        const py = Math.floor((ly + (s.h * scale) / 2) / scale);
        if (px >= 0 && py >= 0 && px < s.w && py < s.h) {
          const alpha = s.data[(py * s.w + px) * 4 + 3];
          if (alpha < 24) continue;
        }
      }
    }
    return layer;
  }
  return null;
}

export function warmSamplers(doc) {
  for (const layer of doc.layers) {
    if (layer.type === 'image' && layer.role !== 'background') sampler(layer.src);
  }
}
