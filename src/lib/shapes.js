// A 3D layer painted in 2D: shapes and extruded type drawn into a canvas with
// lit gradients, so the stage, the exploded view and the export all show the
// same element without a WebGL renderer.

import { MATERIALS } from '@/lib/layers';

const TAU = Math.PI * 2;

function rgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

export function rgba(hex, alpha = 1) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function lighten(hex, amount) {
  const [r, g, b] = rgb(hex);
  const to = (v) => Math.round(v + (255 - v) * amount);
  return `rgb(${to(r)}, ${to(g)}, ${to(b)})`;
}

export function darken(hex, amount) {
  const [r, g, b] = rgb(hex);
  const to = (v) => Math.round(v * (1 - amount));
  return `rgb(${to(r)}, ${to(g)}, ${to(b)})`;
}

// The lit surface of a shape: bright on the upper left, falling to shadow.
function gloss(ctx, cx, cy, r, base) {
  const g = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.04, cx, cy, r);
  g.addColorStop(0, lighten(base, 0.78));
  g.addColorStop(0.34, lighten(base, 0.28));
  g.addColorStop(0.76, base);
  g.addColorStop(1, darken(base, 0.46));
  return g;
}

function specular(ctx, cx, cy, r, strength = 1) {
  const g = ctx.createRadialGradient(cx - r * 0.42, cy - r * 0.46, 0, cx - r * 0.42, cy - r * 0.46, r * 0.42);
  g.addColorStop(0, `rgba(255,255,255,${0.85 * strength})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
}

function starPath(ctx, cx, cy, outer, inner, points = 14) {
  ctx.beginPath();
  for (let i = 0; i <= points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / (points * 2)) * TAU - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function blobPath(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i <= 96; i += 1) {
    const angle = (i / 96) * TAU;
    const wobble = 1 + Math.sin(angle * 3) * 0.1 + Math.cos(angle * 2 + 1) * 0.06;
    const x = cx + Math.cos(angle) * r * wobble;
    const y = cy + Math.sin(angle) * r * wobble;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function polygon(ctx, points, fill) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintShape(ctx, shape, cx, cy, r, base) {
  switch (shape) {
    case 'torus': {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, TAU);
      ctx.lineWidth = r * 0.4;
      ctx.strokeStyle = gloss(ctx, cx, cy, r, base);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - r * 0.1, cy - r * 0.14, r * 0.72, Math.PI * 1.1, Math.PI * 1.75);
      ctx.lineWidth = r * 0.1;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.stroke();
      return;
    }
    case 'ring': {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.82, 0, TAU);
      ctx.lineWidth = r * 0.17;
      ctx.strokeStyle = gloss(ctx, cx, cy, r, base);
      ctx.stroke();
      return;
    }
    case 'knot': {
      ctx.lineCap = 'round';
      [
        { rx: r * 0.78, ry: r * 0.3, rot: -0.5, w: r * 0.26 },
        { rx: r * 0.78, ry: r * 0.3, rot: 1.1, w: r * 0.26 },
        { rx: r * 0.78, ry: r * 0.3, rot: 2.6, w: r * 0.26 },
      ].forEach((loop) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(loop.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, loop.rx, loop.ry, 0, 0, TAU);
        ctx.lineWidth = loop.w;
        ctx.strokeStyle = gloss(ctx, cx, cy, r, base);
        ctx.stroke();
        ctx.restore();
      });
      return;
    }
    case 'blob': {
      blobPath(ctx, cx, cy, r * 0.92);
      ctx.fillStyle = gloss(ctx, cx, cy, r, base);
      ctx.fill();
      specular(ctx, cx, cy, r * 0.92, 0.5);
      return;
    }
    case 'coin': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.16, r * 0.86, r * 0.9, 0, 0, TAU);
      ctx.fillStyle = darken(base, 0.45);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.86, 0, TAU);
      ctx.fillStyle = gloss(ctx, cx, cy, r, base);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.6, 0, TAU);
      ctx.strokeStyle = rgba('#000000', 0.14);
      ctx.lineWidth = Math.max(1, r * 0.02);
      ctx.stroke();
      specular(ctx, cx, cy, r * 0.86, 0.7);
      return;
    }
    case 'badge': {
      starPath(ctx, cx, cy, r * 0.98, r * 0.78);
      ctx.fillStyle = gloss(ctx, cx, cy, r, base);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.44, 0, TAU);
      ctx.fillStyle = darken(base, 0.22);
      ctx.fill();
      return;
    }
    case 'cube': {
      const s = r * 0.95;
      polygon(ctx, [[cx, cy - s], [cx + s * 0.72, cy - s * 0.42], [cx, cy + s * 0.06], [cx - s * 0.72, cy - s * 0.42]], lighten(base, 0.4));
      polygon(ctx, [[cx, cy + s * 0.06], [cx + s * 0.72, cy - s * 0.42], [cx + s * 0.72, cy + s * 0.48], [cx, cy + s * 0.98]], darken(base, 0.3));
      polygon(ctx, [[cx - s * 0.72, cy - s * 0.42], [cx, cy + s * 0.06], [cx, cy + s * 0.98], [cx - s * 0.72, cy + s * 0.48]], base);
      return;
    }
    case 'capsule': {
      const w = r * 0.62;
      const h = r * 0.78;
      const g = ctx.createLinearGradient(cx - w, cy, cx + w, cy);
      g.addColorStop(0, lighten(base, 0.5));
      g.addColorStop(0.45, base);
      g.addColorStop(1, darken(base, 0.42));
      ctx.beginPath();
      ctx.roundRect(cx - w, cy - h, w * 2, h * 2, w);
      ctx.fillStyle = g;
      ctx.fill();
      return;
    }
    case 'cone': {
      const g = ctx.createLinearGradient(cx - r * 0.8, 0, cx + r * 0.8, 0);
      g.addColorStop(0, lighten(base, 0.45));
      g.addColorStop(0.5, base);
      g.addColorStop(1, darken(base, 0.4));
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.72, cy + r * 0.6);
      ctx.ellipse(cx, cy + r * 0.6, r * 0.72, r * 0.24, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.6, r * 0.72, r * 0.24, 0, 0, TAU);
      ctx.fillStyle = darken(base, 0.42);
      ctx.fill();
      return;
    }
    default: {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.9, 0, TAU);
      ctx.fillStyle = gloss(ctx, cx, cy, r, base);
      ctx.fill();
      specular(ctx, cx, cy, r * 0.9);
    }
  }
}

function paintType(ctx, layer, w, h, base) {
  const text = String(layer.text || ' ').slice(0, 24);
  const family = layer.font ? `"${layer.font}", "Inter Tight", system-ui, sans-serif` : '"Archivo Black", "Inter Tight", system-ui, sans-serif';
  const weight = layer.weight || 700;
  let size = Math.min(h * 0.6, w * 0.6);
  ctx.font = `${weight} ${size}px ${family}`;
  const measured = ctx.measureText(text).width || 1;
  const target = w * 0.9;
  if (measured > target) size *= target / measured;
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const depth = Math.max(3, size * 0.13);
  for (let i = Math.ceil(depth); i > 0; i -= 1) {
    ctx.fillStyle = darken(base, 0.5 - (i / depth) * 0.18);
    ctx.fillText(text, w / 2 + i * 0.32, h / 2 + i);
  }

  const g = ctx.createLinearGradient(0, h / 2 - size * 0.5, 0, h / 2 + size * 0.5);
  g.addColorStop(0, lighten(base, 0.6));
  g.addColorStop(0.48, base);
  g.addColorStop(1, darken(base, 0.3));
  ctx.fillStyle = g;
  ctx.fillText(text, w / 2, h / 2);

  ctx.lineWidth = Math.max(1, size * 0.012);
  ctx.strokeStyle = rgba('#ffffff', 0.35);
  ctx.strokeText(text, w / 2, h / 2);
}

// Paints one layer into a canvas sized to the layer's box.
export function paintElement(canvas, layer, { selected = false } = {}) {
  if (!canvas || !layer) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const preset = MATERIALS[layer.material] || MATERIALS.chrome;
  const base = layer.color || preset.color;

  if (layer.type === 'text3d') {
    paintType(ctx, layer, w, h, base);
  } else {
    const radius = Math.min(w, h) * 0.4;
    paintShape(ctx, layer.shape, w / 2, h / 2, radius, base);
    if (preset.emissive) {
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(w / 2, h / 2, radius * 0.4, w / 2, h / 2, radius * 1.2);
      glow.addColorStop(0, rgba(base, 0.32));
      glow.addColorStop(1, rgba(base, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  if (selected) {
    ctx.strokeStyle = rgba('#7d97ff', 0.9);
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.012);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.46, 0, TAU);
    ctx.stroke();
  }
}