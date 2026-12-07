// Layers for a finished ad. A rendered frame comes back flat; the studio splits
// it into parts a designer can work with — a clean background plate, the cut
// out subject or product, and the words as live, editable type — and then
// edits any one part on request without touching the others.
//
// A split must not change the ad. The models only supply what is hidden — the
// scene behind the words and behind the subject. The editor then rebuilds every
// layer from the original pixels (lib/faithful.js): the background is the
// original with only those hidden areas filled in, the subject is cut from the
// original, and each block of type shows its original pixels until it is
// edited, when it is re-set as live text in the matched (brand) font.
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

export const LAYER_CREDITS = { decompose: 4, edit: 2, element: 2, extract: 3 };

const EDIT_CHAIN = ['nano_banana_pro', 'nano_banana', 'seedream_45'];
const MAKE_CHAIN = ['nano_banana_pro', 'flux_2_pro', 'nano_banana'];
const CUTOUT_CHAIN = [
  { id: 'fal-ai/birefnet/v2', input: (url) => ({ image_url: url, output_format: 'png' }) },
  { id: 'fal-ai/bria/background/remove', input: (url) => ({ image_url: url }) },
];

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
    objects: { type: 'array', items: { type: 'string' } },
    background: { type: 'string' },
  },
  required: ['texts', 'subject'],
};

const readPrompt = (fonts) => [
  'You are a production designer taking apart a finished ad image into layers.',
  'Find every piece of graphic text laid over the picture (headlines, captions, badges, prices, call-to-action pills). Do NOT include printing that belongs to a product\'s own packaging or label.',
  `For each text block give: the exact text (keep line breaks as "\\n"), its bounding box as fractions of the image (x, y = top-left corner, w, h; all 0–1), the number of lines, the text colour as a hex, the font weight (100–900), alignment, whether it is set in capitals, the closest style (sans, serif, display, condensed, script, mono), font: the typeface from this list that matches it best — ${fonts.join(', ')} — (the brand's own fonts come first; prefer them when the letterforms fit), letter_spacing as a fraction of the type size (0 for normal, about 0.1 for wide tracking), and the hex colour of any solid pill or box behind it (empty if none). Measure the boxes tightly around the letters.`,
  'Then name the main subject (the person, or the product if no person) with its bounding box, list up to six other distinct objects a designer might want to move (short names, e.g. "coffee cup", "plant"), and describe the background in a few words.',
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
    return {
      texts,
      subject: {
        name: clip(out?.subject?.name, 60) || 'subject',
        x: num(out?.subject?.x, 0, 1, 0.2),
        y: num(out?.subject?.y, 0, 1, 0.2),
        w: num(out?.subject?.w, 0.05, 1, 0.6),
        h: num(out?.subject?.h, 0.05, 1, 0.6),
      },
      objects: listOf(out?.objects).map((item) => clip(item, 40)).filter(Boolean).slice(0, 6),
      background: clip(out?.background, 160),
    };
  } catch (error) {
    return { texts: [], subject: { name: 'subject', x: 0.2, y: 0.2, w: 0.6, h: 0.6 }, objects: [], background: '' };
  }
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
    const words = read.texts.map((item) => `"${item.text.replace(/\n/g, ' ')}"`).join(', ');
    const steps = [];
    if (read.texts.length) {
      steps.push(
        step('clean', 'edit', {
          from: [source],
          aspect,
          prompt: `Remove all of the graphic text laid over this image — ${words} — together with any pill, box or badge shape behind those words, and rebuild what was behind them naturally. Change nothing else: identical framing, people, product, colours and light. Keep the printing that belongs to the product's own packaging exactly as it is.`,
        })
      );
    }
    const clean = read.texts.length ? 'step:clean' : source;
    steps.push(step('subject', 'cutout', { from: [clean] }));
    steps.push(
      step('plate', 'edit', {
        from: [clean],
        aspect,
        optional: true,
        prompt: `Remove the ${read.subject.name} completely and rebuild the background behind it naturally, matching the light, perspective and texture of the rest of the scene. Change nothing else. No text.`,
      })
    );
    return { ...base, params: { source, read, fonts: Array.isArray(params.fonts) ? params.fonts : [] }, steps };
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
        step('isolate', 'edit', {
          from: [source],
          aspect,
          prompt: `Keep only the ${object}, exactly as it is — same position, size, angle and lighting in the frame — and replace everything else with a perfectly flat, plain chroma-key green (#00b140). No shadow, no other objects.`,
        }),
        step('cutout', 'cutout', { from: ['step:isolate'] }),
        step('heal', 'edit', {
          from: [source],
          aspect,
          optional: true,
          prompt: `Remove the ${object} and rebuild what was behind it naturally, matching the light and texture around it. Change nothing else. No text.`,
        }),
      ],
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
          if (!polled.url) throw new Error('came back empty');
          item.url = await storeFile(client, polled.url, `${name}-${item.key}`, 'png');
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

export function decomposedDoc(job, creative) {
  const read = job.params.read || { texts: [], subject: {} };
  const [width, height] = FRAME[creative.aspect_ratio] || FRAME['9:16'];
  const clean = out(job, 'clean') || job.params.source;
  const plate = out(job, 'plate');
  const subject = out(job, 'subject');

  const layers = [
    {
      id: `bg-${id()}`,
      name: 'Background',
      type: 'image',
      role: 'background',
      src: plate || clean,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      rotation: 0,
      opacity: 1,
      blend: 'normal',
      visible: true,
      locked: false,
    },
  ];

  if (subject) {
    layers.push({
      id: `subject-${id()}`,
      name: read.subject?.name ? read.subject.name.replace(/^\w/, (c) => c.toUpperCase()) : 'Subject',
      type: 'image',
      role: 'subject',
      src: subject,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      rotation: 0,
      opacity: 1,
      blend: 'normal',
      visible: true,
      locked: false,
      shadow: 0,
      // Where the subject sits in its full-frame cut-out, for the editor's highlights.
      focus: read.subject ? { x: read.subject.x, y: read.subject.y, w: read.subject.w, h: read.subject.h } : null,
    });
  }

  read.texts.forEach((item, index) => {
    const lineHeight = 1.08;
    const size = (item.h / Math.max(1, item.lines) / lineHeight) * (height / width);
    layers.push({
      id: `text-${id()}`,
      name: item.text.split('\n')[0].slice(0, 24) || `Text ${index + 1}`,
      type: 'text',
      text: item.uppercase ? item.text.toUpperCase() : item.text,
      font: item.font || STYLE_FONTS[item.style] || 'Inter Tight',
      size: Math.max(0.02, Math.min(0.3, size)),
      weight: item.weight,
      color: item.color,
      align: item.align,
      uppercase: item.uppercase,
      italic: false,
      letter: item.letter || 0,
      line: lineHeight,
      bg: item.background,
      stroke: 0,
      strokeColor: '#000000',
      shadow: 0,
      // Shows the original pixels of these words until the text or its style
      // is changed (the editor fills this in from the original frame).
      raster: '',
      x: Math.max(0, item.x - 0.01),
      y: Math.max(0, item.y - 0.005),
      w: Math.min(1, item.w + 0.02),
      h: Math.min(1, item.h + 0.01),
      rotation: 0,
      opacity: 1,
      blend: 'normal',
      visible: true,
      locked: false,
    });
  });

  return {
    version: 1,
    width,
    height,
    aspect: creative.aspect_ratio || '9:16',
    source: job.params.source,
    objects: read.objects || [],
    background: read.background || '',
    fonts: job.params.fonts || [],
    // What the editor needs to rebuild the layers from the original pixels.
    fidelity: {
      source: job.params.source,
      clean: out(job, 'clean'),
      plate,
      subject,
      done: false,
    },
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
  if (job.op === 'extract') {
    return {
      src: out(job, 'cutout'),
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
