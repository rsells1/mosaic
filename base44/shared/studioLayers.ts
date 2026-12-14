// Layers for a finished ad. A rendered frame comes back flat; the studio splits
// it into parts a designer can work with — a clean background plate, the cut
// out subject or product, and the words as live, editable type — and then
// edits any one part on request without touching the others.
//
// A split must not change the ad, and nothing in it is redrawn. Every element —
// the subject, each object, each block of type — is extracted onto its own
// layer: a segmentation model (SAM 3) draws its outline on the ORIGINAL frame,
// and the editor cuts the original's own pixels with that outline
// (lib/faithful.js). The only generated pixels are a "heal" plate of the scene
// behind those elements, shown only where an element used to be, so moving or
// hiding one leaves no hole. A block of type shows its original lettering until
// its words or style are edited, when it is re-set as live text in the matched
// (brand) font.
//
// Every operation is a small graph of fal steps (edit, generate, cut out) that
// can run side by side. A step that a model refuses moves on to the next model
// in its chain. The job lives on the ad, so the browser can leave and come
// back, and one call advances it as far as the time budget allows.

import { falStatus, falSubmit, storeFile } from './fal.ts';
import { imageRequest } from './studioModels.ts';
import { direct } from './studioDirector.ts';

const listOf = (res) => (Array.isArray(res) ? res : res?.items || []);
const clip = (value, chars) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, chars);
const num = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const LAYER_CREDITS = { decompose: 4, edit: 2, element: 2, extract: 3, backdrop: 2 };

const EDIT_CHAIN = ['nano_banana_pro', 'nano_banana', 'seedream_45'];
const MAKE_CHAIN = ['nano_banana_pro', 'flux_2_pro', 'nano_banana'];
const CUTOUT_CHAIN = [
  { id: 'fal-ai/birefnet/v2', input: (url) => ({ image_url: url, output_format: 'png' }) },
  { id: 'fal-ai/bria/background/remove', input: (url) => ({ image_url: url }) },
];

// Outlines an element on the original frame; every model returns masks, never
// new pixels. First SAM 3 by name alone, every match it finds: a box from the
// frame read is only a rough guess, and a box prompt clips the outline to it,
// which is how elements came out with pieces cut off. The editor picks the
// matches that belong to the element by where they sit. Then SAM 3 with a
// generous box, then EVF-SAM by name.
const SEGMENT_CHAIN = [
  {
    id: 'fal-ai/sam-3/image',
    input: (url, item) => ({ image_url: url, prompt: item.prompt, apply_mask: false, return_multiple_masks: true, max_masks: 8, output_format: 'png' }),
  },
  {
    id: 'fal-ai/sam-3/image',
    input: (url, item) => ({
      image_url: url,
      prompt: item.prompt,
      ...(item.wide ? { box_prompts: [item.wide] } : {}),
      apply_mask: false,
      output_format: 'png',
    }),
  },
  { id: 'fal-ai/evf-sam', input: (url, item) => ({ image_url: url, prompt: item.prompt, mask_only: true, fill_holes: true }) },
];
const MAX_MASKS = 8;
// Every mask a segmentation result holds, whatever shape the model returns.
export const masksOf = (data) => {
  const found = [
    ...listOf(data?.masks).map((mask) => (typeof mask === 'string' ? mask : mask?.url)),
    data?.mask?.url,
    listOf(data?.masks).length ? '' : data?.image?.url,
  ].filter((url) => httpUrl(url));
  return [...new Set(found)].slice(0, MAX_MASKS);
};

const GREEN =
  'on a perfectly flat, plain chroma-key green (#00b140) background that fills the rest of the frame, with no shadow, no floor, no reflection and no text';

export const FRAME = {
  '9:16': [1080, 1920],
  '4:5': [1080, 1350],
  '3:4': [1080, 1440],
  '2:3': [1000, 1500],
  '1:1': [1080, 1080],
  '1.91:1': [1200, 628],
  '16:9': [1920, 1080],
};

const httpUrl = (value) => (/^https?:\/\//.test(String(value || '')) ? String(value) : '');

// --- Reading the frame ------------------------------------------------------

const READ_SCHEMA = {
  type: 'object',
  properties: {
    texts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          w: { type: 'number' },
          h: { type: 'number' },
          lines: { type: 'number' },
          color: { type: 'string' },
          weight: { type: 'number' },
          align: { type: 'string', enum: ['left', 'center', 'right'] },
          uppercase: { type: 'boolean' },
          style: { type: 'string', enum: ['sans', 'serif', 'display', 'condensed', 'script', 'mono'] },
          font: { type: 'string' },
          letter_spacing: { type: 'number' },
          background: { type: 'string' },
        },
        required: ['text', 'x', 'y', 'w', 'h'],
      },
    },
    subject: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        w: { type: 'number' },
        h: { type: 'number' },
      },
    },
    objects: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } },
        required: ['name'],
      },
    },
    background: { type: 'string' },
  },
  required: ['texts', 'subject'],
};

const readPrompt = (fonts) => [
  'You are a production designer taking apart a finished ad image into layers.',
  'Find every piece of graphic text laid over the picture (headlines, captions, badges, prices, call-to-action pills). Do NOT include printing that belongs to a product\'s own packaging or label.',
  `For each text block give: the exact text (keep line breaks as "\\n"), its bounding box as fractions of the image (x, y = top-left corner, w, h; all 0–1), the number of lines, the text colour as a hex, the font weight (100–900), alignment, whether it is set in capitals, the closest style (sans, serif, display, condensed, script, mono), font: the typeface from this list that matches it best — ${fonts.join(', ')} — (the brand's own fonts come first; prefer them when the letterforms fit), letter_spacing as a fraction of the type size (0 for normal, about 0.1 for wide tracking), and the hex colour of any solid pill or box behind it (empty if none). Measure the boxes tightly around the letters.`,
  'Then name the main subject (the person, or the product if no person) with its bounding box, list up to five other distinct objects a designer might want to move, each with a short name (e.g. "coffee cup", "plant") and its bounding box, and describe the background in a few words. Leave out anything that is part of the background itself (walls, floor, sky, table surface).',
].join('\n');

const STYLE_FONTS = {
  sans: 'Inter Tight',
  serif: 'Playfair Display',
  display: 'Archivo Black',
  condensed: 'Bebas Neue',
  script: 'Caveat',
  mono: 'Space Grotesk',
};

// The fonts a split can set type in: the brand's own first, then the editor's.
const EDITOR_FONTS = ['Inter Tight', 'Archivo Black', 'Bebas Neue', 'Anton', 'Playfair Display', 'DM Serif Display', 'Instrument Serif', 'Space Grotesk', 'Syne', 'Caveat', 'Permanent Marker'];

export function brandFonts(brand) {
  const details = (Array.isArray(brand?.font_details) ? brand.font_details : []).filter((font) => font?.family);
  const fonts = details.length ? details : (Array.isArray(brand?.fonts) ? brand.fonts : []).filter(Boolean).map((family) => ({ family: String(family) }));
  const seen = new Set();
  return fonts
    .map((font) => ({ family: clip(font.family, 60), role: clip(font.role, 20), url: httpUrl(font.file_url) }))
    .filter((font) => font.family && !seen.has(font.family.toLowerCase()) && seen.add(font.family.toLowerCase()))
    .slice(0, 6);
}

export async function readFrame(client, imageUrl, kit = []) {
  const candidates = [...kit.map((font) => font.family), ...EDITOR_FONTS.filter((font) => !kit.some((k) => k.family === font))];
  try {
    const { out } = await direct(client, { prompt: readPrompt(candidates), schema: READ_SCHEMA, fileUrls: [imageUrl] });
    const texts = listOf(out?.texts)
      .map((item) => ({
        text: String(item?.text || '').replace(/\\n/g, '\n').trim().slice(0, 200),
        x: num(item?.x, 0, 1, 0.08),
        y: num(item?.y, 0, 1, 0.08),
        w: num(item?.w, 0.05, 1, 0.8),
        h: num(item?.h, 0.02, 1, 0.1),
        lines: Math.round(num(item?.lines, 1, 8, 1)),
        color: /^#[0-9a-f]{3,8}$/i.test(item?.color || '') ? item.color : '#ffffff',
        weight: Math.round(num(item?.weight, 100, 900, 700) / 100) * 100,
        align: ['left', 'center', 'right'].includes(item?.align) ? item.align : 'left',
        uppercase: Boolean(item?.uppercase),
        style: STYLE_FONTS[item?.style] ? item.style : 'sans',
        font: candidates.find((font) => font.toLowerCase() === String(item?.font || '').trim().toLowerCase()) || '',
        letter: num(item?.letter_spacing, -0.1, 0.4, 0),
        background: /^#[0-9a-f]{3,8}$/i.test(item?.background || '') ? item.background : '',
      }))
      .filter((item) => item.text)
      .slice(0, 8);
    const read = {
      texts,
      subject: {
        name: clip(out?.subject?.name, 60) || 'subject',
        x: num(out?.subject?.x, 0, 1, 0.2),
        y: num(out?.subject?.y, 0, 1, 0.2),
        w: num(out?.subject?.w, 0.05, 1, 0.6),
        h: num(out?.subject?.h, 0.05, 1, 0.6),
      },
      parts: listOf(out?.objects)
        .map((item) => (typeof item === 'string' ? { name: item } : item))
        .map((item) => ({
          name: clip(item?.name, 40),
          ...(Number.isFinite(Number(item?.w)) && item?.w !== undefined && item?.w !== null
            ? { x: num(item.x, 0, 1, 0), y: num(item.y, 0, 1, 0), w: num(item.w, 0.02, 1, 0.2), h: num(item.h, 0.02, 1, 0.2) }
            : {}),
        }))
        .filter((item) => item.name)
        .slice(0, 5),
      background: clip(out?.background, 160),
    };
    return { ...read, objects: read.parts.map((part) => part.name) };
  } catch (error) {
    return { texts: [], subject: { name: 'subject', x: 0.2, y: 0.2, w: 0.6, h: 0.6 }, parts: [], objects: [], background: '' };
  }
}

// The pixel size of an image, read from its header (PNG, JPEG, WebP), so boxes
// can be given to the segmentation model in pixels. 0×0 when unknown.
export async function imageSize(url) {
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-262143' }, signal: AbortSignal.timeout(10000) });
    const b = new Uint8Array(await res.arrayBuffer());
    const u16 = (i) => (b[i] << 8) | b[i + 1];
    const u32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    if (b[0] === 0x89 && b[1] === 0x50) return { w: u32(16), h: u32(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length - 9) {
        if (b[i] !== 0xff) break;
        const marker = b[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { w: u16(i + 7), h: u16(i + 5) };
        i += 2 + u16(i + 2);
      }
      return { w: 0, h: 0 };
    }
    if (String.fromCharCode(...b.slice(8, 12)) === 'WEBP') {
      const kind = String.fromCharCode(...b.slice(12, 16));
      if (kind === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
      if (kind === 'VP8 ') return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
      if (kind === 'VP8L') {
        const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
        return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
  } catch {
    // Unknown: boxes are left out and the model works from the name alone.
  }
  return { w: 0, h: 0 };
}

// What a split extracts, in stacking order (bottom first): objects, the subject,
// then the type. Each gets a SAM prompt and, when the frame's size is known, a box.
export function splitElements(read, size = { w: 0, h: 0 }) {
  const box = (item, pad) =>
    size?.w && size?.h && Number.isFinite(item?.w)
      ? {
          x_min: Math.max(0, Math.round((item.x - pad) * size.w)),
          y_min: Math.max(0, Math.round((item.y - pad) * size.h)),
          x_max: Math.min(size.w, Math.round((item.x + item.w + pad) * size.w)),
          y_max: Math.min(size.h, Math.round((item.y + item.h + pad) * size.h)),
        }
      : null;
  // `near`: where the frame read put it (fractions), to pick the right matches.
  // `wide`: a generous box in pixels, only for the fallback that needs one.
  const near = (item) => (Number.isFinite(item?.w) ? { x: item.x, y: item.y, w: item.w, h: item.h } : null);
  const parts = (read.parts || []).map((part, i) => ({ key: `part${i + 1}`, kind: 'object', name: part.name, prompt: part.name, near: near(part), wide: box(part, 0.06) }));
  const subject = read.subject?.name
    ? [{ key: 'subject', kind: 'subject', name: read.subject.name, prompt: read.subject.name, near: near(read.subject), wide: box(read.subject, 0.08) }]
    : [];
  const texts = (read.texts || []).map((text, i) => ({
    key: `text${i + 1}`,
    kind: 'text',
    index: i,
    name: text.text.split('\n')[0].slice(0, 24),
    prompt: text.background ? 'button' : 'text',
    near: near(text),
    wide: box(text, 0.03),
  }));
  return [...parts, ...subject, ...texts];
}

// --- Jobs -------------------------------------------------------------------


const id = () => Math.random().toString(36).slice(2, 10);

// A step: { key, kind: edit|make|cutout, prompt, from: ['step:key' | url], aspect,
//           chain index, status, req, url, optional }
function step(key, kind, extra = {}) {
  return { key, kind, status: 'waiting', at: 0, url: '', req: null, tried: 0, ...extra };
}

export function buildJob({ op, creative, params, read }) {
  const aspect = creative.aspect_ratio || '9:16';
  const source = httpUrl(params.src) || creative.image_url;
  const base = { id: id(), op, started_at: Date.now(), status: 'running', params: {}, credits: LAYER_CREDITS[op] || 2 };

  if (op === 'decompose') {
    const elements = splitElements(read, params.size);
    // Every element is outlined on the original; nothing is redrawn.
    const steps = elements.map((item) =>
      step(item.key, 'segment', { from: [source], optional: true, segment: { prompt: item.prompt, wide: item.wide } })
    );
    // The scene behind them, shown only where an element used to be.
    const gone = [
      ...elements.filter((item) => item.kind !== 'text').map((item) => `the ${item.name}`),
      ...(read.texts.length ? ['all of the graphic text and any pill, box or badge behind it'] : []),
    ];
    if (gone.length) {
      steps.push(
        step('heal', 'edit', {
          from: [source],
          aspect,
          optional: true,
          prompt: `Remove ${gone.join(', ')} and rebuild what was behind them naturally, matching the light, perspective and texture of the rest of the scene. Change nothing else: identical framing, colours and light. No text.`,
        })
      );
    }
    return {
      ...base,
      params: { source, read, elements, fonts: Array.isArray(params.fonts) ? params.fonts : [] },
      steps,
    };
  }

  if (op === 'edit') {
    const refs = (Array.isArray(params.refs) ? params.refs : []).map(httpUrl).filter(Boolean).slice(0, 3);
    const isolated = ['subject', 'element', 'extract'].includes(params.role);
    const steps = [
      step('edit', 'edit', {
        from: [source, ...refs],
        aspect: isolated ? 'auto' : aspect,
        prompt: [
          clip(params.prompt, 800),
          refs.length ? 'Use the other reference images exactly as given where the instruction mentions them.' : '',
          isolated
            ? `Keep it as one isolated element ${GREEN}, at the same position, size and angle in the frame.`
            : 'Keep the same framing and composition. Do not add any text.',
        ]
          .filter(Boolean)
          .join(' '),
      }),
    ];
    if (isolated) steps.push(step('cutout', 'cutout', { from: ['step:edit'] }));
    return { ...base, params: { layer_id: clip(params.layer_id, 40), role: params.role, prompt: clip(params.prompt, 300) }, steps };
  }

  if (op === 'element') {
    const refs = (Array.isArray(params.refs) ? params.refs : []).map(httpUrl).filter(Boolean).slice(0, 3);
    const person = Boolean(params.person) && refs.length > 0;
    const look = refs.length
      ? person
        ? 'Reference image 1 is a real creator: keep this exact person — same face, hair, skin tone and build, not beautified or restyled. Show them from the waist up, natural and camera-ready, as they would appear in a UGC ad.'
        : 'Use the reference images exactly as given where the request mentions them.'
      : '';
    return {
      ...base,
      params: { prompt: clip(params.prompt, 300), person, name: clip(params.name, 40) },
      steps: [
        step('make', refs.length ? 'edit' : 'make', {
          from: refs,
          aspect: person ? '3:4' : '1:1',
          prompt: `${clip(params.prompt, 600)}. ${look} A single isolated element for an ad, centred, the whole thing visible with margin around it, crisp studio lighting, photoreal unless the request says otherwise, ${GREEN}.`,
        }),
        step('cutout', 'cutout', { from: ['step:make'] }),
      ],
    };
  }

  if (op === 'extract') {
    const object = clip(params.object, 60) || 'object';
    return {
      ...base,
      params: { object, layer_id: clip(params.layer_id, 40) },
      steps: [
        // Outlined on the layer's own pixels: the object is cut, not redrawn.
        step('mask', 'segment', { from: [source], segment: { prompt: object, wide: null } }),
        step('heal', 'edit', {
          from: [source],
          aspect,
          optional: true,
          prompt: `Remove the ${object} and rebuild what was behind it naturally, matching the light and texture around it. Change nothing else. No text.`,
        }),
      ],
    };
  }

  if (op === 'backdrop') {
    // An empty scene for the ad, in its brand's world, with room for the product.
    const want = clip(params.prompt, 600);
    const prompt = [
      `A photographic background plate for a ${aspect} social ad: ${want || 'a clean, on-brand setting'}.`,
      params.world ? `It belongs to the brand's world: ${clip(params.world, 500)}.` : '',
      'One real, believable place shot as a single photograph: one light direction, consistent perspective at a natural eye-level product-shot angle, real textures.',
      'Leave a clear, uncluttered surface in the lower middle of the frame where a product can stand, and calm space near the top for a headline.',
      'Empty set: no people, no products, no packaging, no text, no logos, no watermarks.',
    ]
      .filter(Boolean)
      .join(' ');
    return {
      ...base,
      params: { prompt: want },
      steps: [step('make', 'make', { from: [], aspect, prompt })],
    };
  }

  throw new Error('Unknown layer operation.');
}

function resolve(job, ref) {
  if (String(ref).startsWith('step:')) {
    const dep = job.steps.find((item) => item.key === ref.slice(5));
    return dep?.status === 'done' ? dep.url : null;
  }
  return ref;
}

function request(stepItem, inputs) {
  if (stepItem.kind === 'segment') {
    const model = SEGMENT_CHAIN[stepItem.tried];
    return model ? { id: model.id, input: model.input(inputs[0], stepItem.segment || {}) } : null;
  }
  if (stepItem.kind === 'cutout') {
    const model = CUTOUT_CHAIN[stepItem.tried];
    return model ? { id: model.id, input: model.input(inputs[0]) } : null;
  }
  const chain = stepItem.kind === 'make' ? MAKE_CHAIN : EDIT_CHAIN;
  for (let i = stepItem.tried; i < chain.length; i += 1) {
    const built = imageRequest(chain[i], {
      prompt: stepItem.prompt,
      refs: stepItem.kind === 'make' ? [] : inputs,
      aspect: stepItem.aspect === 'auto' ? '1:1' : stepItem.aspect,
    });
    if (built) {
      stepItem.tried = i;
      // nano banana keeps the source's own shape when asked to.
      if (stepItem.aspect === 'auto' && built.input.aspect_ratio) built.input.aspect_ratio = 'auto';
      return { id: built.id, input: built.input };
    }
  }
  return null;
}

async function failOver(stepItem, error) {
  stepItem.tried += 1;
  stepItem.req = null;
  stepItem.error = clip(error?.message || 'failed', 160);
}

export async function advanceJob({ client, job, deadline, name }) {
  const work = job;
  while (Date.now() < deadline - 3000) {
    let moved = false;
    let pending = 0;

    await Promise.all(
      work.steps.map(async (item) => {
        if (['done', 'failed', 'skipped'].includes(item.status)) return;

        if (!item.req) {
          const inputs = item.from.map((ref) => resolve(work, ref));
          if (inputs.some((value) => value === null)) {
            // A dependency failed: this step cannot run.
            const blocked = item.from.some((ref) => {
              if (!String(ref).startsWith('step:')) return false;
              const dep = work.steps.find((s) => s.key === ref.slice(5));
              return dep && ['failed', 'skipped'].includes(dep.status);
            });
            if (blocked) {
              item.status = item.optional ? 'skipped' : 'failed';
              moved = true;
            } else {
              pending += 1;
            }
            return;
          }
          const built = request(item, inputs);
          if (!built) {
            item.status = item.optional ? 'skipped' : 'failed';
            moved = true;
            return;
          }
          try {
            item.req = await falSubmit(built.id, built.input);
            item.model = built.id;
            item.status = 'running';
            moved = true;
          } catch (error) {
            await failOver(item, error);
            moved = true;
          }
          pending += 1;
          return;
        }

        try {
          const polled = await falStatus(item.req);
          if (!polled.done) {
            pending += 1;
            return;
          }
          const found = item.kind === 'segment' ? masksOf(polled.data) : [polled.url].filter(Boolean);
          if (!found.length) throw new Error(item.kind === 'segment' ? 'found nothing to cut out' : 'came back empty');
          const stored = await Promise.all(found.map((url, i) => storeFile(client, url, `${name}-${item.key}${i ? `-${i}` : ''}`, 'png')));
          item.url = stored[0];
          if (item.kind === 'segment') item.urls = stored;
          item.status = 'done';
          item.req = null;
          moved = true;
        } catch (error) {
          await failOver(item, error);
          pending += 1;
          moved = true;
        }
      })
    );

    if (pending === 0) break;
    if (!moved) await sleep(1500);
  }

  const open = work.steps.some((item) => !['done', 'failed', 'skipped'].includes(item.status));
  if (!open) {
    const broken = work.steps.some((item) => item.status === 'failed');
    work.status = broken ? 'failed' : 'done';
    if (broken) {
      work.error = work.steps.find((item) => item.status === 'failed')?.error || 'That layer edit did not render.';
    }
  }
  return work;
}

// --- Results ----------------------------------------------------------------

const out = (job, key) => job.steps.find((item) => item.key === key && item.status === 'done')?.url || '';
const outAll = (job, key) => {
  const done = job.steps.find((item) => item.key === key && item.status === 'done');
  return done ? (Array.isArray(done.urls) && done.urls.length ? done.urls : [done.url].filter(Boolean)) : [];
};

export function decomposedDoc(job, creative) {
  const read = job.params.read || { texts: [], subject: {} };
  const [width, height] = FRAME[creative.aspect_ratio] || FRAME['9:16'];
  const elements = Array.isArray(job.params.elements) ? job.params.elements : [];
  const base = { rotation: 0, opacity: 1, blend: 'normal', visible: true, locked: false };
  const title = (name) => String(name || '').replace(/^\w/, (c) => c.toUpperCase());

  // The original frame as the background; the editor lets the heal plate in only
  // where an element was lifted off it.
  const layers = [{ ...base, id: `bg-${id()}`, name: 'Background', type: 'image', role: 'background', src: job.params.source, x: 0, y: 0, w: 1, h: 1 }];

  for (const item of elements) {
    const mask = out(job, item.key);
    if (item.kind !== 'text') {
      if (!mask) continue;
      // Full frame until the editor cuts the original with the mask and crops it.
      layers.push({ ...base, id: `${item.kind}-${id()}`, name: title(item.name) || 'Object', type: 'image', role: item.kind === 'subject' ? 'subject' : 'extract', src: '', mask, masks: outAll(job, item.key), near: item.near || null, x: 0, y: 0, w: 1, h: 1, shadow: 0 });
      continue;
    }
    const text = read.texts[item.index];
    if (!text) continue;
    const lineHeight = 1.08;
    const size = (text.h / Math.max(1, text.lines) / lineHeight) * (height / width);
    layers.push({
      ...base,
      id: `text-${id()}`,
      name: item.name || `Text ${item.index + 1}`,
      type: 'text',
      text: text.uppercase ? text.text.toUpperCase() : text.text,
      font: text.font || STYLE_FONTS[text.style] || 'Inter Tight',
      size: Math.max(0.02, Math.min(0.3, size)),
      weight: text.weight,
      color: text.color,
      align: text.align,
      uppercase: text.uppercase,
      italic: false,
      letter: text.letter || 0,
      line: lineHeight,
      bg: text.background,
      stroke: 0,
      strokeColor: '#000000',
      shadow: 0,
      x: Math.max(0, text.x - 0.01),
      y: Math.max(0, text.y - 0.005),
      w: Math.min(1, text.w + 0.02),
      h: Math.min(1, text.h + 0.01),
      // The original lettering, cut out by the editor, shown until the words or
      // their style change.
      mask,
      masks: outAll(job, item.key),
      near: item.near || null,
      raster: '',
    });
  }

  return {
    version: 1,
    width,
    height,
    aspect: creative.aspect_ratio || '9:16',
    source: job.params.source,
    objects: read.objects || [],
    background: read.background || '',
    fonts: job.params.fonts || [],
    fidelity: { mode: 'extract', source: job.params.source, heal: out(job, 'heal'), done: false },
    layers,
  };
}

export function jobResult(job, creative) {
  if (job.op === 'decompose') return { doc: decomposedDoc(job, creative) };
  if (job.op === 'edit') {
    return { layer_id: job.params.layer_id, src: out(job, 'cutout') || out(job, 'edit') };
  }
  if (job.op === 'element') {
    return { src: out(job, 'cutout') || out(job, 'make'), name: job.params.name || job.params.prompt, person: Boolean(job.params.person) };
  }
  if (job.op === 'backdrop') return { src: out(job, 'make'), prompt: job.params.prompt };
  if (job.op === 'extract') {
    // The editor cuts the layer's own pixels with the mask.
    return {
      mask: out(job, 'mask'),
      masks: outAll(job, 'mask'),
      heal: out(job, 'heal'),
      layer_id: job.params.layer_id,
      name: job.params.object,
    };
  }
  return {};
}

// Credits for the job, reserved when it starts and handed back if it fails.
export async function reserveLayerCredits(db, creative, job) {
  await db.CreditLedger.create({
    delta: -job.credits,
    reason: 'reserve',
    job_id: `${creative.id}:layers:${job.id}`,
    note: `Ad Studio: ${job.op} layers`,
  });
}

export async function refundLayerCredits(db, creative, job) {
  const key = `${creative.id}:layers:${job.id}`;
  const reserved = listOf(await db.CreditLedger.filter({ job_id: key, reason: 'reserve' }, { limit: 1 }));
  if (!reserved.length) return;
  const refunded = listOf(await db.CreditLedger.filter({ job_id: key, reason: 'refund' }, { limit: 1 }));
  if (refunded.length) return;
  await db.CreditLedger.create({
    delta: Math.abs(Number(reserved[0].delta) || 0),
    reason: 'refund',
    job_id: key,
    note: 'Ad Studio: refund for a layer edit that did not render',
  });
}
