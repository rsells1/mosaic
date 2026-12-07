// Rebuilds a freshly split layer document from the original frame's pixels, so
// splitting an ad into layers changes nothing you can see.
//
// The models only fill in what was hidden: `clean` is the frame with its words
// painted out, `plate` the frame without its subject, `subject` a cut-out. From
// those and the original this makes:
// - the background: the original, with the clean frame let in only under the
//   words and the plate only under the subject;
// - the subject: the original's own pixels inside the cut-out's outline;
// - each block of type: the original pixels of those words (lifted off the
//   background by comparing the original with the clean frame), shown until
//   the text or its style is edited.
import { loadImage } from '@/lib/layers';

const canvasOf = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
};

// The same mapping the stage and the export use (object-fit: cover).
function frameOf(img, W, H) {
  const canvas = canvasOf(W, H);
  const ctx = canvas.getContext('2d');
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  return canvas;
}

const boxPx = (layer, W, H, pad = 0) => {
  const x = Math.max(0, Math.floor((layer.x - pad) * W));
  const y = Math.max(0, Math.floor((layer.y - pad) * H));
  const r = Math.min(W, Math.ceil((layer.x + layer.w + pad) * W));
  const b = Math.min(H, Math.ceil((layer.y + layer.h + pad) * H));
  return { x, y, w: Math.max(1, r - x), h: Math.max(1, b - y) };
};

// A soft-edged mask: filled boxes, feathered.
function boxMask(boxes, W, H, feather) {
  const mask = canvasOf(W, H);
  const ctx = mask.getContext('2d');
  ctx.filter = `blur(${feather}px)`;
  ctx.fillStyle = '#fff';
  boxes.forEach((box) => ctx.fillRect(box.x, box.y, box.w, box.h));
  return mask;
}

// The cut-out's outline, grown a little so the plate covers the subject's edge.
function grownMask(cut, W, H, grow) {
  const mask = canvasOf(W, H);
  const ctx = mask.getContext('2d');
  ctx.filter = `blur(${grow}px)`;
  for (let i = 0; i < 4; i += 1) ctx.drawImage(cut, 0, 0);
  return mask;
}

// `source` shown through `mask` onto `target`.
function paintThrough(target, source, mask) {
  const W = target.width;
  const H = target.height;
  const tmp = canvasOf(W, H);
  const ctx = tmp.getContext('2d');
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  target.getContext('2d').drawImage(tmp, 0, 0);
}

const hex = (value) => {
  const m = String(value || '').replace('#', '');
  const full = m.length === 3 ? m.split('').map((c) => c + c).join('') : m.slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : null;
};

// The words of one block, lifted off the background: where the original
// differs from the clean frame is ink; how much it differs is its opacity.
function liftText(original, clean, layer, W, H) {
  const box = boxPx(layer, W, H);
  const out = canvasOf(box.w, box.h);
  const octx = out.getContext('2d');
  const src = original.getContext('2d').getImageData(box.x, box.y, box.w, box.h);
  const bg = clean.getContext('2d').getImageData(box.x, box.y, box.w, box.h);
  const ink = hex(layer.color);
  const s = src.data;
  const c = bg.data;
  const diffAt = (i) => Math.max(Math.abs(s[i] - c[i]), Math.abs(s[i + 1] - c[i + 1]), Math.abs(s[i + 2] - c[i + 2]));
  // The box's rim is background in both frames: how much they differ there is
  // noise (the fill is never pixel-identical), not ink.
  const rim = [];
  for (let x = 0; x < box.w; x += 1) rim.push(diffAt(x * 4), diffAt(((box.h - 1) * box.w + x) * 4));
  for (let y = 0; y < box.h; y += 1) rim.push(diffAt(y * box.w * 4), diffAt((y * box.w + box.w - 1) * 4));
  rim.sort((a, b) => a - b);
  const floor = Math.min(60, Math.max(12, (rim[Math.floor(rim.length * 0.9)] || 0) + 6));
  for (let i = 0; i < s.length; i += 4) {
    const diff = diffAt(i);
    let alpha;
    if (ink && !layer.bg) {
      // How far towards the ink colour this pixel has moved from the background.
      const span = Math.max(40, Math.abs(ink[0] - c[i]), Math.abs(ink[1] - c[i + 1]), Math.abs(ink[2] - c[i + 2]));
      alpha = Math.min(1, Math.max(0, (diff - floor) / span));
    } else {
      alpha = Math.min(1, Math.max(0, (diff - floor) / 48));
    }
    if (alpha < 0.04) {
      s[i + 3] = 0;
      continue;
    }
    // Un-mix the background so the edge pixels keep the ink's own colour.
    for (let k = 0; k < 3; k += 1) {
      s[i + k] = Math.max(0, Math.min(255, Math.round((s[i + k] - (1 - alpha) * c[i + k]) / alpha)));
    }
    s[i + 3] = Math.round(alpha * 255);
  }
  octx.putImageData(src, 0, 0);
  return out;
}

const pngOf = (canvas) =>
  new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not save a layer'))), 'image/png'));

// Returns the document with every layer rebuilt from the original pixels, or
// throws (the caller keeps the document as it came).
export async function faithfulDoc(doc, upload, name = 'layer') {
  const fidelity = doc?.fidelity;
  if (!fidelity || fidelity.done || !fidelity.source) return doc;
  const W = doc.width;
  const H = doc.height;
  const [srcImg, cleanImg, plateImg, cutImg] = await Promise.all([
    loadImage(fidelity.source),
    fidelity.clean ? loadImage(fidelity.clean) : null,
    fidelity.plate ? loadImage(fidelity.plate) : null,
    fidelity.subject ? loadImage(fidelity.subject) : null,
  ]);
  const original = frameOf(srcImg, W, H);
  const clean = cleanImg ? frameOf(cleanImg, W, H) : null;
  const texts = doc.layers.filter((layer) => layer.type === 'text');
  const feather = Math.max(2, Math.round(W * 0.006));

  // The background: the original, opened up only where something was lifted off it.
  const background = canvasOf(W, H);
  background.getContext('2d').drawImage(original, 0, 0);
  if (clean && texts.length) {
    paintThrough(background, clean, boxMask(texts.map((layer) => boxPx(layer, W, H, 0.006)), W, H, feather));
  }
  let cut = null;
  if (cutImg) {
    cut = frameOf(cutImg, W, H);
    if (plateImg) paintThrough(background, frameOf(plateImg, W, H), grownMask(cut, W, H, Math.max(4, Math.round(W * 0.012))));
  }

  // The subject: the original's pixels in the cut-out's shape. Where words lay
  // over it, the cut-out's own (word-free) pixels stay.
  let subject = null;
  if (cut) {
    subject = canvasOf(W, H);
    const sctx = subject.getContext('2d');
    sctx.drawImage(cut, 0, 0);
    const exact = canvasOf(W, H);
    const ectx = exact.getContext('2d');
    ectx.drawImage(original, 0, 0);
    ectx.globalCompositeOperation = 'destination-in';
    ectx.drawImage(cut, 0, 0);
    ectx.globalCompositeOperation = 'destination-out';
    texts.forEach((layer) => {
      const box = boxPx(layer, W, H, 0.004);
      ectx.fillRect(box.x, box.y, box.w, box.h);
    });
    sctx.drawImage(exact, 0, 0);
  }

  const stamp = Date.now();
  const save = async (canvas, part) => upload(new File([await pngOf(canvas)], `${name}-${part}-${stamp}.png`, { type: 'image/png' }));
  const [bgUrl, subjectUrl, ...textUrls] = await Promise.all([
    save(background, 'background'),
    subject ? save(subject, 'subject') : '',
    ...texts.map((layer, i) => (clean ? save(liftText(original, clean, layer, W, H), `text-${i + 1}`) : '')),
  ]);

  const rasters = new Map(texts.map((layer, i) => [layer.id, textUrls[i] || '']));
  return {
    ...doc,
    fidelity: { ...fidelity, done: true },
    layers: doc.layers.map((layer) => {
      if (layer.role === 'background' && layer.type === 'image') return { ...layer, src: bgUrl };
      if (layer.role === 'subject' && subjectUrl) return { ...layer, src: subjectUrl };
      if (layer.type === 'text') return { ...layer, raster: rasters.get(layer.id) || '' };
      return layer;
    }),
  };
}

// Changing what a block of type says or how it is set re-sets it as live text.
export const TEXT_STYLE_KEYS = ['text', 'font', 'size', 'weight', 'color', 'align', 'uppercase', 'italic', 'letter', 'line', 'bg', 'stroke', 'strokeColor', 'shadow'];
export const restyles = (patch) => TEXT_STYLE_KEYS.some((key) => key in (patch || {}));
