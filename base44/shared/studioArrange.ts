// "Make it fit": the director looks at the ad as composed in the editor and
// adjusts its layers — place, scale, angle, flip, light and colour, shadow
// and stacking order — so the whole frame reads as one believable scene that
// makes sense for the ad. It never redraws a layer: every change is a setting
// the user can see and undo in the editor.

import { direct } from './studioDirector.ts';
import { SCENE_CHECK } from './studioScene.ts';

export const ARRANGE_CREDITS = 1;

const clip = (value, chars) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, chars);
const num = (value, min, max) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};

export const ARRANGE_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', description: 'One or two sentences: what was wrong with the frame and what the changes fix.' },
    changes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          rotation: { type: 'number' },
          flip: { type: 'boolean' },
          brightness: { type: 'number' },
          contrast: { type: 'number' },
          saturate: { type: 'number' },
          warmth: { type: 'number' },
          blur: { type: 'number' },
          shadow: { type: 'number' },
          opacity: { type: 'number' },
          visible: { type: 'boolean' },
          why: { type: 'string' },
        },
        required: ['id'],
      },
    },
    order: { type: 'array', items: { type: 'string' }, description: 'Every layer id, back to front, only if the stacking order should change.' },
  },
  required: ['verdict', 'changes'],
};

const describe = (layer) => {
  const box = `x ${layer.x.toFixed(3)}, y ${layer.y.toFixed(3)}, w ${layer.w.toFixed(3)}, h ${layer.h.toFixed(3)}`;
  const look = [
    layer.rotation ? `rotation ${Math.round(layer.rotation)}°` : '',
    layer.flip ? 'flipped' : '',
    layer.brightness !== 1 ? `brightness ${layer.brightness}` : '',
    layer.contrast !== 1 ? `contrast ${layer.contrast}` : '',
    layer.saturate !== 1 ? `saturation ${layer.saturate}` : '',
    layer.warmth ? `warmth ${layer.warmth}` : '',
    layer.blur ? `blur ${layer.blur}` : '',
    layer.shadow ? `shadow ${layer.shadow}` : '',
    layer.opacity !== 1 ? `opacity ${layer.opacity}` : '',
    layer.visible ? '' : 'HIDDEN',
  ]
    .filter(Boolean)
    .join(', ');
  const what = layer.type === 'text' ? `text "${clip(layer.text, 80)}"` : layer.type === 'image' ? `${layer.role || 'image'} picture` : '3D element';
  return `- [${layer.number}] id ${layer.id} · "${clip(layer.name, 40)}" · ${what} · ${box}${look ? ` · ${look}` : ''}${layer.locked ? ' · LOCKED' : ''}`;
};

// Cleans what the editor sent about its layers.
export function layerFacts(layers) {
  return (Array.isArray(layers) ? layers : []).slice(0, 30).map((layer, index) => ({
    number: index + 1,
    id: clip(layer?.id, 60),
    name: clip(layer?.name, 60),
    type: ['image', 'text', 'shape3d', 'text3d'].includes(layer?.type) ? layer.type : 'image',
    role: clip(layer?.role, 20),
    text: clip(layer?.text, 200),
    x: num(layer?.x, -1, 2) ?? 0,
    y: num(layer?.y, -1, 2) ?? 0,
    w: num(layer?.w, 0, 3) ?? 1,
    h: num(layer?.h, 0, 3) ?? 1,
    rotation: num(layer?.rotation, -180, 180) ?? 0,
    flip: Boolean(layer?.flip),
    brightness: num(layer?.brightness, 0, 3) ?? 1,
    contrast: num(layer?.contrast, 0, 3) ?? 1,
    saturate: num(layer?.saturate, 0, 3) ?? 1,
    warmth: num(layer?.warmth, -1, 1) ?? 0,
    blur: num(layer?.blur, 0, 1) ?? 0,
    shadow: num(layer?.shadow, 0, 1) ?? 0,
    opacity: num(layer?.opacity, 0, 1) ?? 1,
    visible: layer?.visible !== false,
    locked: Boolean(layer?.locked),
  }));
}

export function arrangePrompt({ facts, width, height, brief, focus, ask }) {
  const target = focus ? facts.find((layer) => layer.id === focus) : null;
  return [
    'You are the art director finishing a social ad in a layer editor. The first image is the ad exactly as it is composed now. The second is the same frame with every layer outlined and numbered.',
    `The frame is ${width}×${height}px. Boxes are fractions of the frame (x, y = top-left corner).`,
    brief ? `What this ad is: ${brief}` : '',
    'The layers, back to front:',
    ...facts.map(describe),
    '',
    target
      ? `Adjust ONLY layer [${target.number}] "${target.name}" (id ${target.id}) so it belongs in this frame; leave every other layer as it is.`
      : 'Adjust the layers so the ad makes sense as one finished piece.',
    ask ? `The user asks: "${clip(ask, 400)}". Do that first, within the rules below.` : '',
    'What "makes sense" means:',
    '- A product or object sits ON something in the scene (a counter, table, hand, floor) at a believable size for that place and camera distance, its base on the surface line, with a soft contact shadow (shadow 0.2–0.5). Nothing floats, nothing is giant or tiny next to the scene, nothing is cut off by the frame edge unless deliberately cropped.',
    '- Its light matches the background: if it is brighter, flatter, more saturated, warmer or cooler than the scene, correct it with brightness (1 = as is, 0.6–1.4), contrast (0.6–1.4), saturate (0–2) and warmth (−1 cool … 1 warm, usually within ±0.3). If the light in the scene comes from the other side, flip it.',
    '- People and products face into the frame, toward the copy or the viewer, not out of the edge.',
    '- Copy sits on calm, uncluttered parts of the picture, readable, never over the product or a face, inside the safe area (about 6% from every edge; for 9:16 keep the top 12% and bottom 18% clear of words). Keep headline above supporting text above the call to action unless the layout clearly intends otherwise. Do not resize text boxes to change the type size much; move them.',
    '- The background fills the whole frame (x 0, y 0, w 1, h 1 or larger) and stays at the back.',
    '- Elements do not collide or overlap awkwardly; the eye goes headline → product → call to action.',
    `- ${SCENE_CHECK}`,
    'Rules: change only what needs changing — return a change only for layers you adjust, with only the fields you change. Keep each layer\'s aspect ratio when you resize it (scale w and h by the same factor, remembering h is a fraction of the frame height). Never touch LOCKED layers. Do not hide layers unless one plainly breaks the ad. Give a short "why" for each change and a one-or-two-sentence verdict. Return "order" only if the stacking order must change.',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

// Keeps only sane, known fields; boxes stay on the frame; text keeps its shape.
export function cleanChanges(out, facts) {
  const byId = new Map(facts.map((layer) => [layer.id, layer]));
  const changes = [];
  for (const raw of Array.isArray(out?.changes) ? out.changes : []) {
    const layer = byId.get(String(raw?.id || ''));
    if (!layer || layer.locked) continue;
    const patch = {};
    const put = (key, value) => {
      if (value !== undefined && value !== layer[key]) patch[key] = value;
    };
    let w = num(raw.w, 0.02, 3);
    let h = num(raw.h, 0.02, 3);
    if (layer.type !== 'image' || layer.role !== 'background') {
      // One scale for both sides, so nothing is stretched.
      if (w !== undefined || h !== undefined) {
        const scale = w !== undefined && h !== undefined ? Math.sqrt((w / layer.w) * (h / layer.h)) : w !== undefined ? w / layer.w : h / layer.h;
        if (Number.isFinite(scale) && scale > 0) {
          w = layer.w * scale;
          h = layer.h * scale;
        }
      }
    }
    put('x', num(raw.x, -0.5, 1.2));
    put('y', num(raw.y, -0.5, 1.2));
    put('w', w);
    put('h', h);
    put('rotation', num(raw.rotation, -180, 180));
    if (typeof raw.flip === 'boolean') put('flip', raw.flip);
    if (layer.type === 'image') {
      put('brightness', num(raw.brightness, 0.4, 1.8));
      put('contrast', num(raw.contrast, 0.4, 1.8));
      put('saturate', num(raw.saturate, 0, 2));
      put('warmth', num(raw.warmth, -1, 1));
      put('blur', num(raw.blur, 0, 1));
    }
    put('shadow', num(raw.shadow, 0, 1));
    put('opacity', num(raw.opacity, 0.1, 1));
    if (typeof raw.visible === 'boolean') put('visible', raw.visible);
    if (Object.keys(patch).length) changes.push({ id: layer.id, patch, why: clip(raw.why, 200) });
  }
  const ids = facts.map((layer) => layer.id);
  const order = Array.isArray(out?.order) ? out.order.map(String) : [];
  const validOrder = order.length === ids.length && ids.every((id) => order.includes(id)) && order.join() !== ids.join() ? order : null;
  return { verdict: clip(out?.verdict, 400), changes, order: validOrder };
}

export async function arrangeLayers(client, { frameUrl, mapUrl, layers, width, height, brief, focus, ask }) {
  const facts = layerFacts(layers);
  if (!facts.length) throw new Error('There are no layers to arrange.');
  const prompt = arrangePrompt({ facts, width, height, brief, focus, ask });
  const { out } = await direct(client, { prompt, schema: ARRANGE_SCHEMA, fileUrls: [frameUrl, mapUrl].filter(Boolean) });
  return cleanChanges(out, focus ? facts.filter((layer) => layer.id === focus) : facts);
}
