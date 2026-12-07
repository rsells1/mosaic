// The studio's layer document and its renderer. The same drawing code paints
// text on the stage and into the exported PNG, so
// what you see is exactly what ships.

export const FRAME = {
  '9:16': [1080, 1920],
  '4:5': [1080, 1350],
  '3:4': [1080, 1440],
  '2:3': [1000, 1500],
  '1:1': [1080, 1080],
  '1.91:1': [1200, 628],
  '16:9': [1920, 1080],
};

export const FONTS = [
  'Inter Tight',
  'Archivo Black',
  'Bebas Neue',
  'Anton',
  'Playfair Display',
  'DM Serif Display',
  'Instrument Serif',
  'Space Grotesk',
  'Syne',
  'Caveat',
  'Permanent Marker',
];

export const BLEND_MODES = [
  ['normal', 'Normal'],
  ['multiply', 'Multiply'],
  ['screen', 'Screen'],
  ['overlay', 'Overlay'],
  ['soft-light', 'Soft light'],
  ['hard-light', 'Hard light'],
  ['color-dodge', 'Dodge'],
  ['difference', 'Difference'],
  ['luminosity', 'Luminosity'],
];

export const SHAPES = [
  ['sphere', 'Sphere'],
  ['torus', 'Torus'],
  ['knot', 'Knot'],
  ['blob', 'Blob'],
  ['coin', 'Coin'],
  ['badge', 'Starburst'],
  ['cube', 'Cube'],
  ['capsule', 'Capsule'],
  ['ring', 'Ring'],
  ['cone', 'Cone'],
];

export const MATERIALS = {
  chrome: { label: 'Chrome', color: '#e8ecf4', metalness: 1, roughness: 0.08 },
  gold: { label: 'Gold', color: '#f5c451', metalness: 1, roughness: 0.18 },
  glass: { label: 'Glass', color: '#cfe3ff', metalness: 0, roughness: 0.02, transmission: 1, thickness: 1.2 },
  clay: { label: 'Clay', color: '#ff8a65', metalness: 0, roughness: 0.85 },
  matte: { label: 'Matte', color: '#2f5bff', metalness: 0.1, roughness: 0.55 },
  pearl: { label: 'Pearl', color: '#fff4fb', metalness: 0.2, roughness: 0.2, iridescence: 1 },
  neon: { label: 'Neon', color: '#ff2fd0', metalness: 0, roughness: 0.4, emissive: true },
};

const uid = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

let fontsLoaded = false;
export function loadFonts() {
  if (fontsLoaded || typeof document === 'undefined') return;
  fontsLoaded = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  // Single-weight display faces reject a weight axis, so each family asks only
  // for what it has.
  link.href = `https://fonts.googleapis.com/css2?${FONTS
    .map((font) =>
      ['Archivo Black', 'Bebas Neue', 'Anton', 'DM Serif Display', 'Instrument Serif', 'Permanent Marker'].includes(font)
        ? `family=${font.replace(/ /g, '+')}`
        : `family=${font.replace(/ /g, '+')}:wght@400;700`
    )
    .join('&')}&display=swap`;
  document.head.appendChild(link);
}

// Typefaces outside the editor's own list — a brand's fonts — loaded from their
// file when the kit has one, otherwise from Google Fonts.
const registered = new Set();
export function registerFonts(fonts) {
  if (typeof document === 'undefined') return;
  for (const font of Array.isArray(fonts) ? fonts : []) {
    const family = String(font?.family || '').trim();
    if (!family || FONTS.includes(family) || registered.has(family)) continue;
    registered.add(family);
    if (/^https?:\/\//.test(String(font.url || '')) && typeof FontFace !== 'undefined') {
      const face = new FontFace(family, `url(${font.url})`);
      face
        .load()
        .then((loaded) => document.fonts.add(loaded))
        .catch(() => {});
    } else {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}:wght@300;400;500;600;700;800;900&display=swap`;
      document.head.appendChild(link);
    }
  }
}

export function fontString(layer, px) {
  return `${layer.italic ? 'italic ' : ''}${layer.weight || 700} ${Math.max(1, px)}px "${layer.font || 'Inter Tight'}"`;
}

export async function ensureFont(layer) {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await document.fonts.load(fontString(layer, 40), layer.text || 'A');
  } catch (error) {
    // Falls back to the system face.
  }
}

// --- Adjustments ---------------------------------------------------------------

// The light and colour settings of a picture layer, and what "as it was" is.
export const ADJUST_DEFAULTS = { brightness: 1, contrast: 1, saturate: 1, warmth: 0, blur: 0 };

export const isAdjusted = (layer) => Object.entries(ADJUST_DEFAULTS).some(([key, value]) => (layer[key] ?? value) !== value);

// A layer's adjustments as a CSS / canvas filter, for a frame frameW px wide.
// Warmth tints toward amber (sepia) or blue (a hue turn with less sepia).
export function filterOf(layer, frameW) {
  const parts = [];
  const b = layer.brightness ?? 1;
  const c = layer.contrast ?? 1;
  const s = layer.saturate ?? 1;
  const warm = layer.warmth ?? 0;
  const blur = layer.blur ?? 0;
  if (warm > 0) parts.push(`sepia(${(warm * 0.45).toFixed(3)})`);
  if (warm < 0) parts.push(`sepia(${(-warm * 0.3).toFixed(3)}) hue-rotate(${Math.round(-warm * 170)}deg)`);
  if (b !== 1) parts.push(`brightness(${b})`);
  if (c !== 1) parts.push(`contrast(${c})`);
  if (s !== 1 || warm) parts.push(`saturate(${(s * (1 + Math.abs(warm) * 0.15)).toFixed(3)})`);
  if (blur > 0) parts.push(`blur(${(blur * frameW * 0.012).toFixed(2)}px)`);
  return parts.join(' ');
}

// --- Layer factories ----------------------------------------------------------

const base = (patch) => ({
  rotation: 0,
  opacity: 1,
  blend: 'normal',
  visible: true,
  locked: false,
  ...patch,
});

export function imageLayer({ src, name = 'Image', role = 'upload', x = 0, y = 0, w = 1, h = 1 }) {
  return base({ id: uid('img'), type: 'image', name, role, src, x, y, w, h, shadow: role === 'element' ? 0.35 : 0 });
}

export function textLayer(doc, patch = {}) {
  return base({
    id: uid('text'),
    type: 'text',
    name: 'Headline',
    text: 'Your headline here',
    font: 'Archivo Black',
    size: 0.085,
    weight: 700,
    color: '#ffffff',
    align: 'left',
    uppercase: false,
    italic: false,
    letter: -0.01,
    line: 1.05,
    bg: '',
    stroke: 0,
    strokeColor: '#000000',
    shadow: 0.25,
    x: 0.08,
    y: 0.1,
    w: 0.84,
    h: 0.2 * (doc.width / doc.height),
    ...patch,
  });
}

export function shape3dLayer(doc, patch = {}) {
  const w = 0.36;
  return base({
    id: uid('3d'),
    type: 'shape3d',
    name: '3D shape',
    shape: 'torus',
    material: 'chrome',
    color: MATERIALS.chrome.color,
    rx: 0.4,
    ry: 0.6,
    rz: 0,
    spin: true,
    x: 0.6,
    y: 0.08,
    w,
    h: w * (doc.width / doc.height),
    ...patch,
  });
}

export function text3dLayer(doc, patch = {}) {
  const w = 0.8;
  return base({
    id: uid('3dt'),
    type: 'text3d',
    name: '3D text',
    text: 'NEW',
    material: 'gold',
    color: MATERIALS.gold.color,
    depth: 0.35,
    rx: -0.15,
    ry: 0.25,
    rz: 0,
    spin: false,
    x: 0.1,
    y: 0.62,
    w,
    h: w * 0.4 * (doc.width / doc.height),
    ...patch,
  });
}

// An ad that has not been split yet opens as one picture.
export function docFromCreative(creative) {
  const [width, height] = FRAME[creative?.aspect_ratio] || FRAME['9:16'];
  return {
    version: 1,
    width,
    height,
    aspect: creative?.aspect_ratio || '9:16',
    source: creative?.image_url || '',
    objects: [],
    flat: true,
    layers: creative?.image_url
      ? [imageLayer({ src: creative.image_url, name: 'Original', role: 'background' })]
      : [],
  };
}

// --- Drawing ------------------------------------------------------------------

const images = new Map();
export function loadImage(src) {
  if (!src) return Promise.reject(new Error('no image'));
  if (images.has(src)) return images.get(src);
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
  images.set(src, promise);
  promise.catch(() => images.delete(src));
  return promise;
}

function wrap(ctx, text, maxWidth) {
  const out = [];
  for (const para of String(text || '').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = words[0];
    for (const word of words.slice(1)) {
      const test = `${line} ${word}`;
      if (ctx.measureText(test).width <= maxWidth) line = test;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

// Paints a text layer into a box of boxW × boxH pixels. frameW is the width of
// the whole frame in the same pixels: type size is a fraction of it.
export function drawText(ctx, layer, boxW, boxH, frameW) {
  const px = Math.max(4, (layer.size || 0.08) * frameW);
  const text = layer.uppercase ? String(layer.text || '').toUpperCase() : String(layer.text || '');
  ctx.save();
  ctx.font = fontString(layer, px);
  try {
    ctx.letterSpacing = `${(layer.letter || 0) * px}px`;
  } catch (error) {
    // Older canvases: no tracking.
  }
  ctx.textBaseline = 'alphabetic';
  const pad = layer.bg ? px * 0.45 : 0;
  const lines = wrap(ctx, text, Math.max(10, boxW - pad * 2));
  const lineH = px * (layer.line || 1.08);
  const blockH = lines.length * lineH;
  const top = Math.max(0, (boxH - blockH) / 2);
  const widths = lines.map((line) => ctx.measureText(line).width);
  const xFor = (w) =>
    layer.align === 'center' ? (boxW - w) / 2 : layer.align === 'right' ? boxW - pad - w : pad;

  if (layer.bg) {
    const maxW = Math.max(...widths, 0);
    const bx = layer.align === 'center' ? (boxW - maxW) / 2 - pad : layer.align === 'right' ? boxW - maxW - pad * 2 : 0;
    ctx.fillStyle = layer.bg;
    roundRect(ctx, bx, top - pad * 0.6, maxW + pad * 2, blockH + pad * 1.2, px * 0.45);
    ctx.fill();
  }

  lines.forEach((line, index) => {
    const x = xFor(widths[index]);
    const y = top + index * lineH + px * 0.88;
    if (layer.shadow) {
      ctx.shadowColor = `rgba(0,0,0,${Math.min(0.9, layer.shadow)})`;
      ctx.shadowBlur = px * 0.35 * layer.shadow * 2;
      ctx.shadowOffsetY = px * 0.06;
    }
    if (layer.stroke) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = layer.stroke * px * 0.2;
      ctx.strokeStyle = layer.strokeColor || '#000';
      ctx.strokeText(line, x, y);
    }
    ctx.fillStyle = layer.color || '#fff';
    ctx.fillText(line, x, y);
    ctx.shadowColor = 'transparent';
  });
  ctx.restore();
}

// Draws an image to cover a box, like object-fit: cover.
function drawCover(ctx, img, w, h) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

// The 3D layers register their live canvases here so export can read them.
export const snapshots = new Map();

export async function composeDoc(doc, { scale = 1 } = {}) {
  const W = Math.round(doc.width * scale);
  const H = Math.round(doc.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const bw = layer.w * W;
    const bh = layer.h * H;
    ctx.save();
    ctx.globalAlpha = layer.opacity ?? 1;
    ctx.globalCompositeOperation = layer.blend && layer.blend !== 'normal' ? layer.blend : 'source-over';
    ctx.translate(layer.x * W + bw / 2, layer.y * H + bh / 2);
    ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
    ctx.translate(-bw / 2, -bh / 2);

    if (layer.flip && layer.type === 'image') {
      ctx.translate(bw, 0);
      ctx.scale(-1, 1);
    }

    if (layer.type === 'image') {
      const img = await loadImage(layer.src);
      const filter = filterOf(layer, W);
      if (filter) ctx.filter = filter;
      if (layer.shadow) {
        ctx.shadowColor = `rgba(0,0,0,${Math.min(0.8, layer.shadow)})`;
        ctx.shadowBlur = W * 0.03 * layer.shadow;
        ctx.shadowOffsetY = W * 0.012 * layer.shadow;
      }
      drawCover(ctx, img, bw, bh);
    } else if (layer.type === 'text' && layer.raster) {
      ctx.drawImage(await loadImage(layer.raster), 0, 0, bw, bh);
    } else if (layer.type === 'text') {
      await ensureFont(layer);
      drawText(ctx, layer, bw, bh, W);
    } else {
      const live = snapshots.get(layer.id);
      if (live) {
        try {
          ctx.drawImage(live, 0, 0, bw, bh);
        } catch (error) {
          // A 3D layer that is not on screen is skipped.
        }
      }
    }
    ctx.restore();
  }
  return canvas;
}

export function canvasBlob(canvas, type = 'image/png') {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))), type, 0.95)
  );
}

export function layerLabel(layer) {
  if (layer.type === 'text') return 'Text';
  if (layer.type === 'shape3d') return '3D shape';
  if (layer.type === 'text3d') return '3D text';
  return { background: 'Background', subject: 'Cut-out', element: 'AI element', extract: 'Extracted', upload: 'Image' }[layer.role] || 'Image';
}

export const mentionKey = (layer) => `@${String(layer.name || 'layer').replace(/\s+/g, '_')}`;
