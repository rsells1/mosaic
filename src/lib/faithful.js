// Rebuilds a freshly split layer document from the original frame's pixels, so
// splitting an ad into layers changes nothing you can see and nothing in it is
// redrawn.
//
// A split ("extract" mode) comes with a mask per element — the subject, each
// object, each block of type — outlined on the original by a segmentation
// model, and a heal plate of the scene behind them. From those this makes:
// - each element: the original's own pixels inside its mask, cropped to it;
// - the background: the original, with the heal plate let in only where an
//   element was lifted off;
// - each block of type: its original lettering, shown until its words or style
//   are edited.
// Splits made before extraction (a "clean" frame and a "plate") are rebuilt the
// older way, further down.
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

// An outline grown by `grow` pixels (stamped round a ring, so thin shapes like
// lettering grow as much as big ones), with a soft edge.
function grownMask(cut, W, H, grow) {
  const hard = canvasOf(W, H);
  const hctx = hard.getContext('2d');
  hctx.drawImage(cut, 0, 0);
  for (const r of [grow / 2, grow]) {
    for (let k = 0; k < 12; k += 1) {
      const t = (k / 12) * Math.PI * 2;
      hctx.drawImage(cut, Math.round(Math.cos(t) * r), Math.round(Math.sin(t) * r));
    }
  }
  const mask = canvasOf(W, H);
  const ctx = mask.getContext('2d');
  ctx.filter = `blur(${Math.max(1, Math.round(grow / 3))}px)`;
  ctx.drawImage(hard, 0, 0);
  ctx.filter = 'none';
  ctx.drawImage(cut, 0, 0);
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

// --- Extraction: cutting the original's own pixels with a mask ---------------------

// A mask's coverage per pixel (0–255): its transparency when it has any,
// otherwise its brightness (white = keep).
function coverage(mask) {
  const data = mask.getContext('2d').getImageData(0, 0, mask.width, mask.height).data;
  const out = new Uint8ClampedArray(data.length / 4);
  let transparent = false;
  for (let i = 3; i < data.length; i += 4 * 97) if (data[i] < 250) { transparent = true; break; }
  for (let i = 0, j = 0; i < data.length; i += 4, j += 1) {
    out[j] = transparent ? data[i + 3] : Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }
  return out;
}

// `image` (W×H) cut with a mask of the same size, cropped to what the mask
// keeps. Returns { canvas, box } with box in fractions of the frame, or null.
export function cutWithMask(image, mask) {
  const W = image.width;
  const H = image.height;
  const keep = coverage(mask);
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (keep[y * W + x] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - 2);
  y0 = Math.max(0, y0 - 2);
  x1 = Math.min(W - 1, x1 + 2);
  y1 = Math.min(H - 1, y1 + 2);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const pixels = image.getContext('2d').getImageData(x0, y0, w, h);
  const p = pixels.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = keep[(y + y0) * W + (x + x0)];
      p[(y * w + x) * 4 + 3] = Math.round((p[(y * w + x) * 4 + 3] * a) / 255);
    }
  }
  const canvas = canvasOf(w, h);
  canvas.getContext('2d').putImageData(pixels, 0, 0);
  return { canvas, box: { x: x0 / W, y: y0 / H, w: w / W, h: h / H } };
}

// --- Making masks reliable ------------------------------------------------------------
//
// A segmentation model can return several matches for one name (every "text"
// in the frame, both cups), hard pixel edges that sit just inside the object,
// and outlines that overlap each other. These turn that into one clean,
// exclusive mask per element.

const blank = (W, H) => new Uint8ClampedArray(W * H);

// Bounding box and area of what a coverage array keeps.
function extent(keep, W, H) {
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  let area = 0;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (keep[y * W + x] > 24) {
        area += 1;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1, area };
}

const nearPx = (near, W, H, pad) =>
  near
    ? {
        x0: Math.max(0, Math.floor((near.x - pad) * W)),
        y0: Math.max(0, Math.floor((near.y - pad) * H)),
        x1: Math.min(W - 1, Math.ceil((near.x + near.w + pad) * W)),
        y1: Math.min(H - 1, Math.ceil((near.y + near.h + pad) * H)),
      }
    : null;

// How much of `keep` lies inside `box`.
function inside(keep, W, box) {
  let n = 0;
  for (let y = box.y0; y <= box.y1; y += 1) for (let x = box.x0; x <= box.x1; x += 1) if (keep[y * W + x] > 24) n += 1;
  return n;
}

// The matches that belong to the element: those lying mostly where the frame
// read placed it (or covering most of that place), merged. With no place
// known, all of them. A single match that spreads far beyond the place (one
// mask of every word in the frame) is trimmed to a generous margin round it;
// a subject never is, so a person or product is never cut short.
export function pickMasks(coverages, near, W, H, { trim = true } = {}) {
  const items = coverages.map((keep) => ({ keep, ext: extent(keep, W, H) })).filter((item) => item.ext);
  if (!items.length) return null;
  const box = nearPx(near, W, H, 0.02);
  let chosen = items;
  if (box) {
    const boxArea = (box.x1 - box.x0 + 1) * (box.y1 - box.y0 + 1);
    const scored = items.map((item) => {
      const hit = inside(item.keep, W, box);
      return { ...item, hit, share: hit / item.ext.area, fill: hit / boxArea };
    });
    chosen = scored.filter((item) => item.share >= 0.35 || item.fill >= 0.25);
    if (!chosen.length) {
      const best = scored.reduce((a, b) => (b.hit > a.hit ? b : a));
      chosen = best.hit > 0 ? [best] : [];
    }
  }
  if (!chosen.length) return null;
  const merged = blank(W, H);
  for (const { keep } of chosen) for (let j = 0; j < keep.length; j += 1) if (keep[j] > merged[j]) merged[j] = keep[j];
  if (trim && box) {
    const ext = extent(merged, W, H);
    const wide = nearPx(near, W, H, 0.05);
    const spread = ((ext.x1 - ext.x0 + 1) * (ext.y1 - ext.y0 + 1)) / ((wide.x1 - wide.x0 + 1) * (wide.y1 - wide.y0 + 1));
    if (spread > 2.5) {
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) if (x < wide.x0 || x > wide.x1 || y < wide.y0 || y > wide.y1) merged[y * W + x] = 0;
      }
    }
  }
  return merged;
}

// Grows a mask by `r` pixels (a square max filter, done in two passes), so the
// soft edge pixels of the original — anti-aliased lettering, hair, a bottle's
// rim — stay with the element instead of being shaved off.
export function grow(keep, W, H, r) {
  if (r < 1) return keep;
  const row = blank(W, H);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k += 1) if (keep[y * W + k] > m) m = keep[y * W + k];
      row[y * W + x] = m;
    }
  }
  const out = blank(W, H);
  for (let x = 0; x < W; x += 1) {
    for (let y = 0; y < H; y += 1) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(H - 1, y + r); k += 1) if (row[k * W + x] > m) m = row[k * W + x];
      out[y * W + x] = m;
    }
  }
  return out;
}

// `keep` minus what `over` takes (an element on top owns its pixels).
function minus(keep, over) {
  const out = new Uint8ClampedArray(keep);
  for (let j = 0; j < out.length; j += 1) if (over[j]) out[j] = Math.round((out[j] * (255 - over[j])) / 255);
  return out;
}

const maskCanvas = (keep, W, H) => {
  const canvas = canvasOf(W, H);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(W, H);
  for (let j = 0; j < keep.length; j += 1) {
    image.data[j * 4] = 255;
    image.data[j * 4 + 1] = 255;
    image.data[j * 4 + 2] = 255;
    image.data[j * 4 + 3] = keep[j];
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
};

// Where elements were lifted off: the union of their masks, grown a little.
function liftedMask(masks, W, H, grown) {
  const union = blank(W, H);
  for (const mask of masks) {
    const keep = mask instanceof Uint8ClampedArray ? mask : coverage(mask);
    for (let j = 0; j < keep.length; j += 1) if (keep[j] > union[j]) union[j] = keep[j];
  }
  return grownMask(maskCanvas(union, W, H), W, H, grown);
}

// The heal plate is a re-render and can come back nudged a few pixels, which
// shows as a seam where it is let in. Finds the shift that best lines it up
// with the original away from the lifted elements, and applies it.
export function alignPlate(original, plate, lifted) {
  const W = original.width;
  const H = original.height;
  const step = Math.max(2, Math.round(Math.min(W, H) / 270));
  const a = original.getContext('2d').getImageData(0, 0, W, H).data;
  const b = plate.getContext('2d').getImageData(0, 0, W, H).data;
  const lum = (d, i) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  const margin = 16;
  const cost = (dx, dy) => {
    let sum = 0;
    let n = 0;
    for (let y = margin; y < H - margin; y += step) {
      for (let x = margin; x < W - margin; x += step) {
        const j = y * W + x;
        if (lifted[j] > 0) continue;
        sum += Math.abs(lum(a, j * 4) - lum(b, ((y + dy) * W + (x + dx)) * 4));
        n += 1;
      }
    }
    return n ? sum / n : Infinity;
  };
  let best = { dx: 0, dy: 0, c: cost(0, 0) };
  for (const stride of [4, 1]) {
    const cx = best.dx;
    const cy = best.dy;
    const reach = stride === 4 ? 12 : 3;
    for (let dy = cy - reach; dy <= cy + reach; dy += stride) {
      for (let dx = cx - reach; dx <= cx + reach; dx += stride) {
        if (Math.abs(dx) > margin || Math.abs(dy) > margin || (dx === best.dx && dy === best.dy)) continue;
        const c = cost(dx, dy);
        if (c < best.c - 0.05) best = { dx, dy, c };
      }
    }
  }
  if (!best.dx && !best.dy) return plate;
  const out = canvasOf(W, H);
  const ctx = out.getContext('2d');
  ctx.drawImage(plate, 0, 0);
  ctx.drawImage(plate, -best.dx, -best.dy);
  return out;
}

async function extractedDoc(doc, upload, name) {
  const { fidelity } = doc;
  const W = doc.width;
  const H = doc.height;
  const original = frameOf(await loadImage(fidelity.source), W, H);
  const healImg = fidelity.heal ? await loadImage(fidelity.heal).catch(() => null) : null;
  let heal = healImg ? frameOf(healImg, W, H) : null;
  const stamp = Date.now();
  const save = async (canvas, part) => upload(new File([await pngOf(canvas)], `${name}-${part}-${stamp}.png`, { type: 'image/png' }));

  // Every match the model returned for each element, picked and merged.
  const picked = new Map();
  await Promise.all(
    doc.layers
      .filter((layer) => layer.mask || layer.masks?.length)
      .map(async (layer) => {
        const urls = layer.masks?.length ? layer.masks : [layer.mask];
        const imgs = await Promise.all(urls.map((url) => loadImage(url).catch(() => null)));
        const coverages = imgs.filter(Boolean).map((img) => coverage(frameOf(img, W, H)));
        const keep = coverages.length ? pickMasks(coverages, layer.near, W, H, { trim: layer.role !== 'subject' }) : null;
        if (keep) picked.set(layer.id, keep);
      })
  );

  // Soft edges kept: type grows a touch more (its anti-aliasing is wide).
  const r = Math.max(1, Math.round(W / 900));
  const grown = new Map([...picked].map(([layerId, keep]) => {
    const layer = doc.layers.find((item) => item.id === layerId);
    return [layerId, grow(keep, W, H, layer?.type === 'text' ? r * 2 : r)];
  }));

  // Each pixel belongs to one element: type over objects over the subject, so
  // moving a person never drags a headline (or the cup in their hand) along.
  const ids = (test) => doc.layers.filter((layer) => grown.has(layer.id) && test(layer)).map((layer) => layer.id);
  const textIds = ids((layer) => layer.type === 'text');
  const partIds = ids((layer) => layer.type !== 'text' && layer.role !== 'subject');
  const owned = new Map(grown);
  const unionOf = (list) => {
    const union = blank(W, H);
    for (const layerId of list) {
      const keep = grown.get(layerId);
      for (let j = 0; j < keep.length; j += 1) if (keep[j] > union[j]) union[j] = keep[j];
    }
    return union;
  };
  if (textIds.length) {
    const type = unionOf(textIds);
    for (const layerId of [...partIds, ...ids((layer) => layer.role === 'subject')]) owned.set(layerId, minus(owned.get(layerId), type));
  }
  if (partIds.length) {
    const things = unionOf(partIds);
    for (const layerId of ids((layer) => layer.role === 'subject')) owned.set(layerId, minus(owned.get(layerId), things));
  }

  // The background: the original, with the heal plate (lined up first) let in
  // only where an element was lifted off, so moving or hiding one leaves no hole.
  const background = canvasOf(W, H);
  background.getContext('2d').drawImage(original, 0, 0);
  if (heal && grown.size) {
    const lifted = unionOf([...grown.keys()]);
    heal = alignPlate(original, heal, grow(lifted, W, H, Math.max(8, Math.round(W * 0.02))));
    paintThrough(background, heal, liftedMask([lifted], W, H, Math.max(6, Math.round(W * 0.016))));
  }

  const layers = await Promise.all(
    doc.layers.map(async (layer, index) => {
      if (layer.role === 'background' && layer.type === 'image') return { ...layer, src: await save(background, 'background') };
      if (!('mask' in layer) && !('masks' in layer)) return layer;
      const keep = owned.get(layer.id);
      const cut = keep ? cutWithMask(original, maskCanvas(keep, W, H)) : null;
      const rest = { ...layer };
      delete rest.mask;
      delete rest.masks;
      delete rest.near;
      if (layer.type === 'text') {
        if (cut) return { ...rest, ...cut.box, raster: await save(cut.canvas, `text-${index}`) };
        // No outline came back: lift the words by comparing with the heal plate.
        if (heal) return { ...rest, raster: await save(liftText(original, heal, layer, W, H), `text-${index}`) };
        return null;
      }
      if (!cut) return null;
      return { ...rest, ...cut.box, src: await save(cut.canvas, `${layer.role}-${index}`) };
    })
  );
  return { ...doc, fidelity: { ...fidelity, done: true }, layers: layers.filter(Boolean) };
}

// Returns the document with every layer rebuilt from the original pixels, or
// throws (the caller keeps the document as it came).
export async function faithfulDoc(doc, upload, name = 'layer') {
  const fidelity = doc?.fidelity;
  if (!fidelity || fidelity.done || !fidelity.source) return doc;
  if (fidelity.mode === 'extract') return extractedDoc(doc, upload, name);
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

// The Extract tool: lift one object out of a layer with its mask. Returns the
// lifted layer's picture and place, and the source layer's picture with the
// heal plate let in only where the object was (or as it was, without a plate).
export async function extractFromLayer(layer, maskUrl, healUrl, upload, name = 'extract', maskUrls = []) {
  const img = await loadImage(layer.src);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const original = canvasOf(W, H);
  original.getContext('2d').drawImage(img, 0, 0);
  const urls = maskUrls.length ? maskUrls : [maskUrl];
  const imgs = (await Promise.all(urls.map((url) => loadImage(url).catch(() => null)))).filter(Boolean);
  const merged = pickMasks(imgs.map((item) => coverage(frameOf(item, W, H))), null, W, H);
  if (!merged) throw new Error('Nothing of that was found in the layer.');
  const keep = grow(merged, W, H, Math.max(1, Math.round(W / 900)));
  const mask = maskCanvas(keep, W, H);
  const cut = cutWithMask(original, mask);
  if (!cut) throw new Error('Nothing of that was found in the layer.');
  const stamp = Date.now();
  const save = async (canvas, part) => upload(new File([await pngOf(canvas)], `${name}-${part}-${stamp}.png`, { type: 'image/png' }));
  let healed = '';
  const healImg = healUrl ? await loadImage(healUrl).catch(() => null) : null;
  if (healImg) {
    const rest = canvasOf(W, H);
    rest.getContext('2d').drawImage(original, 0, 0);
    const plate = alignPlate(original, frameOf(healImg, W, H), grow(keep, W, H, Math.max(8, Math.round(W * 0.02))));
    paintThrough(rest, plate, liftedMask([keep], W, H, Math.max(6, Math.round(W * 0.016))));
    healed = await save(rest, 'healed');
  }
  return {
    src: await save(cut.canvas, 'object'),
    x: layer.x + cut.box.x * layer.w,
    y: layer.y + cut.box.y * layer.h,
    w: cut.box.w * layer.w,
    h: cut.box.h * layer.h,
    healed,
  };
}
