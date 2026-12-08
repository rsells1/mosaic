// The brand's own ad templates: past ads and layouts the advertiser uploaded
// (Photoshop files, PDFs, images, Figma frames). The director reads each one
// into a reusable layout system — where the headline, product, logo and
// graphic devices sit, the type hierarchy, the colour blocking — and Ad Studio
// builds new ads on that system: the planner picks a template per concept,
// and every still is generated (or composed by the director agent) to its
// layout, with the ad's own scene, product and words.
//
// A template is a layout reference only. Its photo, its words and above all
// any product in it are never carried into a new ad.

import { direct } from './studioDirector.ts';

const clip = (value, chars) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, chars);
const list = (value) => (Array.isArray(value) ? value : []);
const http = (url) => /^https?:\/\//.test(String(url || ''));
// A sentence, ending in a full stop.
const sentence = (value, chars) => {
  const text = clip(value, chars);
  return text && !/[.!?]$/.test(text) ? `${text}.` : text;
};

// --- The kit's templates --------------------------------------------------------

export function templatesOf(brand) {
  return list(brand?.templates).filter((template) => template?.id && http(template.url));
}

// The templates a campaign may build on: the ones the user picked, all of the
// kit's when they left it to the director, none when they turned them off.
export function campaignTemplates(campaign, brand) {
  const all = templatesOf(brand);
  if (campaign?.template_mode === 'off') return [];
  const picked = list(campaign?.template_ids).map(String);
  return picked.length ? all.filter((template) => picked.includes(template.id)) : all;
}

// The template an ad follows: its concept's pick, when that template is still
// in the kit and allowed for the campaign. Stills only: a video's first frame
// carries no type.
export function templateFor(creative, campaign, brand) {
  if (creative?.kind === 'video') return null;
  const concepts = list(campaign?.concepts);
  const index = Number(creative?.concept_index);
  const concept = concepts.find((item) => item?.index === index) || concepts[index] || null;
  const id = String(creative?.template_id || concept?.template_id || '');
  if (!id) return null;
  return campaignTemplates(campaign, brand).find((template) => template.id === id) || null;
}

// --- Reading a template -----------------------------------------------------------

export const TEMPLATE_SPEC_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'One sentence: what kind of ad this template is and how it is built.' },
    kind: { type: 'string', description: 'A short label, e.g. "product hero", "offer", "testimonial", "before/after panel", "UGC frame", "feature callouts".' },
    layout: { type: 'string', description: 'Where everything sits, as fractions of the frame: the photo or product, the headline, supporting copy, badges, the logo, the call to action, and the margins.' },
    type: { type: 'string', description: 'The type system: the hierarchy, typeface styles (and names when known), case, weight, relative sizes, alignment, line lengths.' },
    devices: { type: 'string', description: 'Graphic devices: colour blocks and panels, pills and buttons, badges and stickers, frames and borders, shapes, arrows, dividers, textures — with their colours.' },
    photo: { type: 'string', description: 'How the picture is used: full-bleed scene, cut-out product on a colour panel, a framed photo, a split with a solid panel, etc.' },
    copy: { type: 'string', description: 'The copy pattern, as slots: e.g. "3–5 word benefit headline / one-line proof / price badge / CTA pill". Not the words themselves.' },
    use_for: { type: 'string', description: 'What kind of message or concept this template suits best.' },
  },
  required: ['summary', 'layout', 'type', 'devices', 'photo', 'copy'],
};

const textFacts = (template) =>
  list(template?.layout?.text)
    .slice(0, 30)
    .map((item) => {
      const box = ['x', 'y', 'w', 'h'].map((key) => Number(item?.[key] || 0).toFixed(2)).join(', ');
      return `- "${clip(item?.text, 80)}"${item?.font ? ` · ${clip(item.font, 40)}` : ''}${item?.size ? ` · ${Math.round(item.size)}px` : ''}${item?.color ? ` · ${item.color}` : ''} · box ${box}`;
    });

export function templateReadPrompt(template) {
  const text = textFacts(template);
  const layers = list(template?.layout?.layers)
    .slice(0, 30)
    .map((item) => `- ${clip(item?.name, 40)} (${item?.kind || 'layer'}) · box ${['x', 'y', 'w', 'h'].map((key) => Number(item?.[key] || 0).toFixed(2)).join(', ')}`);
  return [
    'You are a senior art director. The image is one of a brand\'s own ad templates — a layout its designers reuse to make many ads.',
    `It is ${template.width && template.height ? `${template.width}×${template.height}px` : 'a'} ${template.format === 'psd' ? 'Photoshop file' : template.format === 'figma' ? 'Figma frame' : template.format === 'pdf' ? 'PDF page' : 'image'}${template.name ? ` named "${clip(template.name, 80)}"` : ''}.`,
    text.length ? `Its text layers, as the file records them (boxes are fractions of the frame: x, y, w, h):\n${text.join('\n')}` : '',
    layers.length ? `Its other layers:\n${layers.join('\n')}` : '',
    'Above all describe its COMPOSITION — where each element sits and how big, the reading order, balance and margins — which is what new ads will take from it. Describe it as a reusable layout system that another designer could follow to build a NEW ad for a different product shot, scene and words, and have it look like it came from the same brand system.',
    'Be concrete and spatial: give positions and sizes as fractions of the frame, name colours as hex where you can read them, and say what each element does. Describe the system, not this instance: do not describe the specific product, photo or words in it except as examples of the slots they fill.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function cleanSpec(out) {
  return {
    summary: clip(out?.summary, 300),
    kind: clip(out?.kind, 60),
    layout: clip(out?.layout, 900),
    type: clip(out?.type, 600),
    devices: clip(out?.devices, 600),
    photo: clip(out?.photo, 400),
    copy: clip(out?.copy, 300),
    use_for: clip(out?.use_for, 300),
  };
}

export async function readTemplate(client, template) {
  const { out } = await direct(client, { prompt: templateReadPrompt(template), schema: TEMPLATE_SPEC_SCHEMA, fileUrls: [template.url] });
  const spec = cleanSpec(out);
  if (!spec.layout && !spec.summary) throw new Error('The template could not be read.');
  return spec;
}

// --- Using templates ------------------------------------------------------------------

// For the planner: the templates it can assign to concepts.
export function templateSheet(templates) {
  if (!templates.length) return '';
  return [
    'BRAND TEMPLATES (the brand\'s own ad layouts — how its static ads look):',
    ...templates.map(
      (template) =>
        `- ${template.id}: "${clip(template.name, 60)}"${template.spec?.kind ? ` — ${template.spec.kind}` : ''}${template.aspect ? ` (${template.aspect})` : ''}. ${sentence(template.spec?.summary, 220)}${template.spec?.use_for ? ` Suits: ${sentence(template.spec.use_for, 160)}` : ''}`
    ),
  ].join('\n');
}

export const TEMPLATE_PLAN_RULE =
  'For every concept, set template_id to the brand template whose layout best carries that concept\'s message (its static ads are built on that layout); use the brand\'s templates for most concepts — they are how this brand\'s ads look — and spread them across concepts when several fit. Leave it empty only when no template suits the concept at all.';

// What a template lends an ad: its composition only — where things sit, how
// big, in what order — never its colours, typefaces, graphic devices or
// picture. Those come from the brand kit and this ad's own content.
const COMPOSITION_ONLY =
  'Take only its composition from it: the placement and proportions of the picture, the headline, supporting copy, logo and call to action, the reading order and hierarchy, the balance, spacing and margins. Do NOT copy it literally: not its colours, typefaces, badges, stickers, pills, panels, shapes, textures, photo, words, product or people. Colours and type come from the brand kit; the picture, product and words are this ad\'s own.';

export function templateComposition(template) {
  const spec = template?.spec || {};
  return [
    spec.layout ? `Composition: ${sentence(spec.layout, 900)}` : '',
    spec.photo ? `How the picture sits in the frame: ${sentence(spec.photo, 300)}` : '',
    spec.copy ? `Copy slots: ${sentence(spec.copy, 300)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

// For the image model: the template as words only. Its picture is never
// passed as a reference, so the model cannot copy it.
export function templateFrameLine(template) {
  const composition = templateComposition(template);
  if (!composition) return '';
  return [
    'Lay this ad out on the composition of one of the brand\'s own ad layouts —',
    `${clip(composition, 1000)}`,
    'Follow that arrangement loosely, as a layout guide: the scene, product, colours and words are this ad\'s own, and the picture stays one real, natural photograph. Do not add badges, stickers, pills, boxes or panels because a layout mentions a slot; leave the space clean.',
    'If the layout was made for a different shape, adapt its arrangement to this frame.',
  ].join(' ');
}

// For the director agent's brief: the template as a composition guide.
export function templateBrief(template, mount = '') {
  const boxes = list(template?.layout?.text)
    .slice(0, 30)
    .map((item) => `- a text slot at ${['x', 'y', 'w', 'h'].map((key) => Number(item?.[key] || 0).toFixed(2)).join(', ')}${item?.size ? ` · ${Math.round(item.size)}px in a ${template.height || '?'}px-tall frame` : ''}`);
  return [
    `Compose this ad on the layout of the brand's template "${clip(template.name, 80)}"${mount ? ` (picture: ${mount} — look at it for its composition only)` : ''}${template.width && template.height ? `, ${template.width}×${template.height}px` : ''}.`,
    COMPOSITION_ONLY,
    templateComposition(template),
    template?.spec?.type ? `Its type hierarchy, for relative sizes and order only (set the words in the brand kit's fonts and colours): ${sentence(template.spec.type, 400)}` : '',
    boxes.length ? `Where its text sits (boxes are fractions of the frame: x, y, w, h):\n${boxes.join('\n')}` : '',
    'Treat it as a sketch of where things go, adapted to the delivery size and to this ad\'s picture: a new ad that shares its structure, not a copy of it with the photo swapped. If following it would cover the product or crowd the picture, let the picture win.',
  ]
    .filter(Boolean)
    .join('\n');
}

// --- Figma ---------------------------------------------------------------------------

// The file key and (optional) node of a Figma link.
export function parseFigmaUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    return null;
  }
  if (!/(^|\.)figma\.com$/i.test(url.hostname)) return null;
  const match = url.pathname.match(/^\/(?:file|design|board|proto)\/([A-Za-z0-9]+)/);
  if (!match) return null;
  const node = String(url.searchParams.get('node-id') || '').replace(/-/g, ':');
  return { key: match[1], node: /^\d+:\d+$/.test(node) ? node : '' };
}

const FRAME_TYPES = ['FRAME', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE'];

// The frames a Figma node holds, one level into pages and sections.
export function figmaFrames(node, limit = 12) {
  const out = [];
  const walk = (item, depth) => {
    if (!item || out.length >= limit) return;
    if (FRAME_TYPES.includes(item.type) && depth > 0) {
      out.push(item);
      return;
    }
    if (['DOCUMENT', 'CANVAS', 'SECTION'].includes(item.type) || depth === 0) {
      for (const child of list(item.children)) walk(child, depth + 1);
    }
  };
  if (FRAME_TYPES.includes(node?.type)) out.push(node);
  else walk(node, 0);
  return out.filter((frame) => frame.absoluteBoundingBox?.width > 40 && frame.absoluteBoundingBox?.height > 40).slice(0, limit);
}

const hex = (color) =>
  color
    ? `#${[color.r, color.g, color.b].map((v) => Math.round((Number(v) || 0) * 255).toString(16).padStart(2, '0')).join('')}`
    : '';

// The type a Figma frame sets: every text node, boxed as fractions of the frame.
export function figmaText(frame, limit = 40) {
  const box = frame.absoluteBoundingBox || { x: 0, y: 0, width: 1, height: 1 };
  const out = [];
  const walk = (item) => {
    if (!item || out.length >= limit || item.visible === false) return;
    if (item.type === 'TEXT' && item.characters) {
      const b = item.absoluteBoundingBox || box;
      const fill = list(item.fills).find((paint) => paint?.type === 'SOLID' && paint.visible !== false);
      out.push({
        text: clip(item.characters, 200),
        font: clip(item.style?.fontFamily, 60),
        weight: Number(item.style?.fontWeight) || 0,
        size: Number(item.style?.fontSize) || 0,
        color: hex(fill?.color),
        x: (b.x - box.x) / box.width,
        y: (b.y - box.y) / box.height,
        w: b.width / box.width,
        h: b.height / box.height,
      });
      return;
    }
    for (const child of list(item.children)) walk(child);
  };
  walk(frame);
  return out;
}

const aspectLabel = (w, h) => {
  const ratio = w / h;
  const known = [['9:16', 9 / 16], ['4:5', 0.8], ['1:1', 1], ['1.91:1', 1.91], ['16:9', 16 / 9], ['2:3', 2 / 3], ['3:4', 0.75]];
  const near = known.find(([, value]) => Math.abs(value - ratio) / value < 0.03);
  return near ? near[0] : `${Math.round(w)}:${Math.round(h)}`;
};

export { aspectLabel };

// Exports the frames of a Figma link as pictures, with their type. The token
// is the user's own, used for these requests only and never kept.
export async function importFigma({ url, token, store }) {
  const parsed = parseFigmaUrl(url);
  if (!parsed) throw new Error('That is not a Figma file link.');
  if (!token) throw new Error('A Figma access token is needed to export the frames.');
  const api = async (path) => {
    const res = await fetch(`https://api.figma.com/v1/${path}`, { headers: { 'X-Figma-Token': token }, signal: AbortSignal.timeout(30000) });
    if (res.status === 403 || res.status === 401) throw new Error('Figma refused the token, or it cannot open this file.');
    if (res.status === 404) throw new Error('Figma could not find that file.');
    if (!res.ok) throw new Error(`Figma answered ${res.status}.`);
    return res.json();
  };

  // The frames to export: the linked node's, or every page's top-level frames.
  let root;
  if (parsed.node) {
    const res = await api(`files/${parsed.key}/nodes?ids=${encodeURIComponent(parsed.node)}`);
    root = res?.nodes?.[parsed.node]?.document;
  } else {
    root = (await api(`files/${parsed.key}?depth=3`))?.document;
  }
  let frames = figmaFrames(root);
  if (!frames.length) throw new Error('No frames were found at that link.');

  // Their full trees, for the type each one sets.
  const ids = frames.map((frame) => frame.id);
  const full = await api(`files/${parsed.key}/nodes?ids=${encodeURIComponent(ids.join(','))}`).catch(() => null);
  frames = frames.map((frame) => full?.nodes?.[frame.id]?.document || frame);

  const longest = Math.max(...frames.map((frame) => Math.max(frame.absoluteBoundingBox.width, frame.absoluteBoundingBox.height)));
  const scale = Math.max(0.5, Math.min(2, 1600 / longest));
  const images = (await api(`images/${parsed.key}?ids=${encodeURIComponent(ids.join(','))}&format=png&scale=${scale.toFixed(2)}`))?.images || {};

  const out = [];
  for (const frame of frames) {
    const picture = images[frame.id];
    if (!picture) continue;
    const stored = await store(picture, `figma-${parsed.key}-${frame.id.replace(/\W/g, '-')}`);
    if (!stored) continue;
    const { width, height } = frame.absoluteBoundingBox;
    out.push({
      name: clip(frame.name, 80) || 'Figma frame',
      format: 'figma',
      url: stored,
      source_url: `https://www.figma.com/design/${parsed.key}/?node-id=${frame.id.replace(':', '-')}`,
      width: Math.round(width),
      height: Math.round(height),
      aspect: aspectLabel(width, height),
      layout: { text: figmaText(frame) },
    });
  }
  if (!out.length) throw new Error('Figma did not export any of the frames.');
  return out;
}
