// Storyboarded video — how a director with fal in hand actually makes a video
// ad, instead of stretching one picture into one long clip:
//
//   board        Opus boards the ad: 2–5 short shots, each a frame to draw, one
//                simple action, and the voiceover line it carries, plus one
//                continuity sheet (person, wardrobe, set, light) every frame
//                shares. Shots video models get wrong are never boarded.
//   frames       every shot is drawn as a still by the image model, with the
//                real product photo and the creator's face as references
//   board_review Opus looks at all the frames together, like a contact sheet:
//                product fidelity, the same person in every shot, continuity,
//                and whether the story reads. Weak frames are redrawn; then it
//                writes each shot's motion prompt for the frame that exists.
//   voice        each line is recorded in the creator's voice
//   clips        each approved frame is animated into a short silent clip —
//                short takes from a drawn frame are what keep labels and faces
//                from drifting
//   clip_review  Opus compares each clip's last frame with the frame it
//                started from; a drifted take is filmed once more and the
//                better of the two is kept
//   cut          clips and lines are laid on one timeline
//   captions     word-timed captions are burned in
//
// Nothing here fails an ad that can still ship: a review that does not come
// back approves, a redrawn frame or retake that fails keeps what it replaced,
// and captions that fail ship the uncaptioned cut.

import { falStatus, falSubmit, storeFile } from './fal.ts';
import { MODELS } from './models.ts';
import { voiceFor } from './render.ts';
import {
  DIRECTIONS,
  VIDEO_MODELS,
  filmBench,
  imageRequest,
  nextImageModel,
  nextVideoModel,
  videoModel,
  videoRequest,
} from './studioModels.ts';
import { direct } from './studioDirector.ts';
import { pictureLock, reviewLock } from './studioProducts.ts';
import { SCENE_CHECK, SCENE_RULE, sceneBrief } from './studioScene.ts';

export const FILM_STAGES = ['board', 'frames', 'board_review', 'voice', 'clips', 'clip_review', 'cut', 'captions'];
// The stages that wait on an Opus call.
export const DIRECTOR_STAGES = ['board', 'board_review', 'clip_review'];

const MIN_SHOTS = 2;
const MAX_SHOTS = 5;
const FRAME_ROUNDS = 2; // contact-sheet redraw rounds after the first draw
const CLIP_TAKES = 2; // a take plus one retake
const WORDS_PER_SEC = 2.4;
const CUT_TRIES = 2;

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;
const clip = (value, max) => String(value ?? '').trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const http = (value) => (/^https?:\/\//.test(String(value || '')) ? String(value) : '');
const words = (text) => String(text || '').split(/\s+/).filter(Boolean).length;

function defaultModel(creative, bench) {
  return bench.includes(creative.video_model) ? creative.video_model : bench[0] || 'kling_25';
}

// The shortest length a model films that fits what the shot needs.
function lengthFor(key, need) {
  const durations = videoModel(key)?.durations || [5];
  return durations.find((option) => option >= need) || durations[durations.length - 1];
}

// --- Context the director works from ------------------------------------------

function people(creative, ctx) {
  const creator = ctx.creators.get(creative.creator_id) || null;
  return {
    creator,
    face: creative.creator_id ? http(creator?.avatar_image) : '',
    product: http(list(ctx.product?.images)[0]),
  };
}

function brief(creative, ctx) {
  const direction = DIRECTIONS[creative.direction];
  const { creator } = people(creative, ctx);
  return [
    `AD: ${creative.title}. Concept: ${creative.concept_name || '—'} — ${direction?.label || creative.direction}: ${direction?.hint || ''}.`,
    `Format ${creative.aspect_ratio} for ${creative.platform}.`,
    ctx.product?.title
      ? `PRODUCT: ${ctx.product.title}${ctx.product.description ? ` — ${clip(ctx.product.description, 300)}` : ''}.`
      : '',
    ctx.product ? `PRODUCT RULE: ${reviewLock(ctx.product, ctx.otherProducts)}` : '',
    ctx.brand?.name ? `BRAND: ${ctx.brand.name}${ctx.brand.voice ? `, voice: ${clip(ctx.brand.voice, 160)}` : ''}.` : '',
    creator ? `CREATOR ON SCREEN: ${creator.name || 'the creator'}${creator.description ? ` — ${clip(creator.description, 160)}` : ''}.` : 'No creator: product and hands only, or no people.',
    `HEADLINE: ${creative.headline || '—'}. POST COPY: ${clip(creative.primary_text, 240) || '—'}. CTA: ${creative.cta || '—'}.`,
    sceneBrief(creative, ctx.campaign),
    SCENE_RULE,
    `THE WRITER'S SHOT IDEA: ${clip(creative.image_prompt, 500) || '—'} / ${clip(creative.motion_prompt, 400) || '—'}.`,
    creative.spoken_line ? `THE WRITER'S LINE: "${clip(creative.spoken_line, 300)}".` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function benchSheet(bench) {
  return bench
    .map((key) => {
      const model = VIDEO_MODELS[key];
      return `- ${key} (${model.label}, clips of ${model.durations.join('/')} s): ${model.best_for} HOW TO PROMPT IT: ${clip(model.prompt_guide, 600)}`;
    })
    .join('\n');
}

const CRAFT = [
  'WHAT VIDEO MODELS GET WRONG — never board these: small hand mechanics (opening caps, pumping, pouring, squeezing, typing, peeling), eating or drinking, walking toward the camera, two people touching, fast or complex motion, turning the product to show another side, any readable screen, sign or written word, mirrors and reflections.',
  'WHAT THEY GET RIGHT — board these: the camera slowly pushing in, drifting or orbiting around a product that stands still; a person turning their head, smiling, glancing down at the product, lifting it slightly toward the lens, one slow application gesture; hair, fabric, steam, light and background life moving.',
  'PRODUCT SHOTS: the product stands still with its label facing camera and only the camera or the light moves — that is what keeps the label perfect.',
  'CREATOR SHOTS: waist-up or closer, the face clearly visible, the product held still in one hand with the label toward camera. The creator does NOT talk on camera — the voice is laid over the picture — so they react, look, smile, use the product; mouth closed or a natural smile.',
  'NO WORDS IN ANY FRAME: no captions, titles, prices, signs or screens. The only text on screen is the product\'s own printed label. Captions are added in the edit.',
];

// --- 1. The board -----------------------------------------------------------------

const BOARD_SCHEMA = {
  type: 'object',
  properties: {
    continuity: { type: 'string' },
    story: { type: 'string' },
    shots: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          role: { type: 'string' },
          frame_prompt: { type: 'string' },
          uses_product: { type: 'boolean' },
          uses_creator: { type: 'boolean' },
          action: { type: 'string' },
          line: { type: 'string' },
          seconds: { type: 'number' },
          model: { type: 'string' },
        },
        required: ['frame_prompt', 'action'],
      },
    },
  },
  required: ['continuity', 'shots'],
};

function target(creative) {
  return Math.max(8, Math.min(30, Number(creative.duration_s) || 12));
}

export async function writeBoard(client, creative, ctx) {
  const bench = filmBench(creative.aspect_ratio, ctx.quality);
  const { face, product } = people(creative, ctx);
  const refs = [product, face].filter(Boolean);
  const seconds = target(creative);
  const prompt = [
    'You are the director and storyboard artist of a paid social video ad. You board it shot by shot. Each shot is first drawn as a still frame by an image model (given the real product photo and the creator\'s face as references); you check those frames; then each approved frame is animated by an image-to-video model into a short SILENT clip. The voiceover is recorded separately in the creator\'s voice and laid over the cut, with word-by-word captions.',
    refs.length
      ? `Reference images: ${[product ? 'the real product photo' : '', face ? 'the creator\'s face' : ''].filter(Boolean).map((what, i) => `image ${i + 1} is ${what}`).join('; ')}.`
      : '',
    '',
    brief(creative, ctx),
    `TARGET LENGTH: about ${seconds} seconds.`,
    '',
    'HOW TO BOARD AN AD THAT COMES OUT RIGHT EVERY TIME',
    `- ${MIN_SHOTS}–${MAX_SHOTS} shots of 4–6 seconds. Shot 1 is the hook: the most arresting image of the ad, readable in under a second, on screen from frame one.`,
    '- The ad must make sense as a story: each shot SHOWS exactly what its line SAYS, and the lines read in order as one natural script — hook, proof, payoff, call to action — built on the writer\'s line and headline.',
    '- One subject and ONE simple action per shot, plus at most one slow camera move.',
    ...CRAFT.map((rule) => `- ${rule}`),
    '',
    'FIELDS',
    '- continuity: one paragraph that is added to every frame: the creator\'s look and exact wardrobe, the one location (the concept\'s place, as described above, in the brand world), time of day and light, colour palette, and the camera feel (phone-shot UGC or cinematic). Specific enough that every frame matches.',
    '- story: one sentence on how the ad plays.',
    '- shots[].role: hook, problem, demo, proof, product, payoff or cta.',
    '- shots[].frame_prompt: 60–110 words describing the still frame as a photograph — the exact moment, subject, pose, hands, where the product is and which way its label faces, framing and lens, background. It is the FIRST frame of the clip, so it shows the start of the action with room for it. Never put quoted words in it.',
    '- shots[].uses_product / uses_creator: whether the product / the creator is in this frame.',
    '- shots[].action: the one movement and the one camera move that happen in the clip.',
    `- shots[].line: the voiceover words heard over this shot — at most ${WORDS_PER_SEC} words per second of the shot, may be empty for a beat with no words. Natural spoken English, no stage directions.`,
    '- shots[].seconds: 4, 5 or 6.',
    `- shots[].model: the video model for this shot, from: \n${benchSheet(bench)}`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const { out } = await direct(client, { prompt, schema: BOARD_SCHEMA, fileUrls: refs });
  return normaliseBoard(out, creative, ctx);
}

// A board the director did not write: the writer's own shot, then a product
// hero, so the ad still films.
export function fallbackBoard(creative, ctx) {
  const { product, face } = people(creative, ctx);
  return normaliseBoard(
    {
      continuity: '',
      story: '',
      shots: [
        {
          role: 'hook',
          frame_prompt: creative.image_prompt || `A striking opening frame for ${ctx.product?.title || 'the product'}.`,
          uses_product: Boolean(product),
          uses_creator: Boolean(face),
          action: creative.motion_prompt || 'a slow push-in on the subject',
          line: creative.spoken_line || '',
          seconds: 5,
        },
        {
          role: 'product',
          frame_prompt: `A clean hero shot of ${ctx.product?.title || 'the product'} standing on a surface in the same setting, label facing the camera, soft light, generous space around it.`,
          uses_product: Boolean(product),
          uses_creator: false,
          action: 'the product stays still while the camera pushes in slowly',
          line: creative.headline || '',
          seconds: 5,
        },
      ],
    },
    creative,
    ctx
  );
}

function normaliseBoard(out, creative, ctx) {
  const bench = filmBench(creative.aspect_ratio, ctx.quality);
  const fallback = defaultModel(creative, bench);
  const { product, face } = people(creative, ctx);
  const shots = list(out?.shots)
    .filter((shot) => clip(shot?.frame_prompt, 2000))
    .slice(0, MAX_SHOTS)
    .map((shot, index) => {
      const model = bench.includes(shot.model) ? shot.model : fallback;
      const seconds = lengthFor(model, Math.max(3, Math.min(10, Number(shot.seconds) || 5)));
      return {
        n: index + 1,
        role: clip(shot.role, 20) || (index === 0 ? 'hook' : 'shot'),
        frame_prompt: clip(shot.frame_prompt, 2000),
        uses_product: Boolean(product) && shot.uses_product !== false,
        uses_creator: Boolean(face) && Boolean(shot.uses_creator),
        action: clip(shot.action, 600),
        line: clip(shot.line, 300),
        seconds,
        model,
        frame_takes: 0,
        clip_takes: 0,
      };
    });
  return {
    continuity: clip(out?.continuity, 1200),
    story: clip(out?.story, 300),
    shots,
  };
}

// --- 2. The frames ----------------------------------------------------------------

function framePromptFor(shot, film, creative, refs, product) {
  const roles = refs.map((ref, i) => `Image ${i + 1} is ${ref.what}`).join('. ');
  return [
    `A ${creative.aspect_ratio} photographic still: the first frame of shot ${shot.n} of a video ad.`,
    shot.frame_prompt,
    film.continuity ? `CONTINUITY (identical in every shot of this ad): ${film.continuity}` : '',
    roles ? `${roles}.` : '',
    refs.some((ref) => ref.kind === 'product')
      ? `Reproduce the product${product?.title ? `, ${product.title},` : ''} exactly as in its reference — the same shape, proportions, colours, label and logo; never swap it for a similar-looking product. Never redraw, invent or garble any of its printed text. ${pictureLock(product)}`
      : 'No product, package or branded item of any kind in this frame — props stay plain and unbranded.',
    refs.some((ref) => ref.kind === 'creator')
      ? 'The person is exactly the creator in their reference: the same face, hair, skin tone and build. One person only.'
      : '',
    refs.some((ref) => ref.kind === 'anchor')
      ? shot.uses_creator
        ? 'Match the earlier frame of this ad exactly: the same person, hair, wardrobe, location and light — only the moment and framing change.'
        : 'Match the earlier frame of this ad for location, surfaces, colour and light only; no person in this frame unless described above.'
      : '',
    'One continuous real place photographed in a single exposure — never split into halves, panels or a collage, never two backgrounds joined. Anything in the shot rests on a real surface or in a hand, at true scale, with a contact shadow from the scene\'s own light.',
    'A natural mid-moment, real light, natural hands. No captions, titles, watermarks, signs, screens or added text anywhere in the frame; no mirrors or reflections; no second person.',
  ]
    .filter(Boolean)
    .join(' ');
}

function frameRefsFor(shot, film, creative, ctx) {
  const { product, face } = people(creative, ctx);
  const refs = [];
  if (shot.uses_product && product) refs.push({ kind: 'product', url: product, what: 'the real product' });
  if (shot.uses_creator && face) refs.push({ kind: 'creator', url: face, what: 'the creator' });
  // Every shot is drawn to match the ad's lead frame, so the person, wardrobe,
  // set and light hold across the cuts. A redrawn creator frame prefers an
  // approved frame that has the creator in it.
  const lead = film.shots.find((other) => !other.dead && other.frame_url);
  const approvedCreator =
    shot.uses_creator && shot.frame_takes > 0
      ? film.shots.find((other) => other !== shot && other.uses_creator && other.frame_ok && other.frame_url)
      : null;
  const anchor = approvedCreator || (lead && lead !== shot ? lead : null);
  if (anchor) refs.push({ kind: 'anchor', url: anchor.frame_url, what: 'an earlier frame of this same ad' });
  return refs;
}

async function submitFrame(shot, film, creative, ctx) {
  const refs = frameRefsFor(shot, film, creative, ctx);
  const prompt = framePromptFor(shot, film, creative, refs, ctx.product);
  const tried = list(shot.frame_tried);
  let key = shot.frame_model || creative.image_model;
  while (key) {
    const request = imageRequest(key, { prompt, refs: refs.map((ref) => ref.url), aspect: creative.aspect_ratio });
    if (request) {
      try {
        shot.frame_req = await falSubmit(request.id, request.input);
        shot.frame_model = request.key;
        shot.frame_usd = request.usd;
        shot.frame_tried = tried;
        return true;
      } catch (error) {
        ctx.notes.push(`${creative.title}: ${ctx.label(key)} refused shot ${shot.n}'s frame`);
      }
    }
    tried.push(key);
    key = nextImageModel(key, tried);
  }
  shot.frame_tried = tried;
  return false;
}

async function frameFailed(shot, film, creative, ctx) {
  shot.frame_req = null;
  // A redraw that will not render keeps the frame it was redrawing.
  if (shot.prev_frame) {
    shot.frame_url = shot.prev_frame;
    shot.prev_frame = '';
    shot.frame_ok = true;
    return;
  }
  shot.frame_tried = [...list(shot.frame_tried), shot.frame_model];
  shot.frame_model = nextImageModel(shot.frame_model, shot.frame_tried);
  if (!shot.frame_model || !(await submitFrame(shot, film, creative, ctx))) shot.dead = true;
}

async function stepFrames(film, creative, ctx) {
  // The lead frame (the hook) is drawn first; the rest are drawn to match it.
  const lead = film.shots.find((shot) => !shot.dead);
  const waiting = lead && !lead.frame_url;
  const open = film.shots.filter((shot) => !shot.dead && !shot.frame_url && (!waiting || shot === lead));
  await Promise.all(
    open.map(async (shot) => {
      if (!shot.frame_req) {
        if (!(await submitFrame(shot, film, creative, ctx))) await frameFailed(shot, film, creative, ctx);
        return;
      }
      let polled;
      try {
        polled = await falStatus(shot.frame_req);
      } catch (error) {
        return frameFailed(shot, film, creative, ctx);
      }
      if (!polled.done) return;
      if (!polled.url) return frameFailed(shot, film, creative, ctx);
      shot.frame_url = await storeFile(ctx.client, polled.url, `${creative.id}-shot${shot.n}-frame${shot.frame_takes + 1}`, 'png');
      // Every drawn frame is kept, so a redrawn one can still be picked later.
      shot.frames = [...list(shot.frames), shot.frame_url].slice(-4);
      shot.frame_req = null;
      shot.frame_takes += 1;
      film.usd = round((film.usd || 0) + (Number(shot.frame_usd) || 0));
      film.used = [...list(film.used), shot.frame_model];
    })
  );
  return film.shots.every((shot) => shot.dead || shot.frame_url);
}

// --- 3. The contact sheet -------------------------------------------------------

const SHEET_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'number' },
    story_note: { type: 'string' },
    shots: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'number' },
          verdict: { type: 'string', enum: ['ok', 'redraw'] },
          issues: { type: 'array', items: { type: 'string' } },
          fix_prompt: { type: 'string' },
          motion: { type: 'string' },
          model: { type: 'string' },
        },
        required: ['n', 'verdict', 'motion'],
      },
    },
  },
  required: ['shots'],
};

export async function reviewSheet(client, film, creative, ctx) {
  const shots = film.shots.filter((shot) => !shot.dead && shot.frame_url);
  const { product, face } = people(creative, ctx);
  const refs = [
    product ? { url: product, what: 'the real product' } : null,
    face ? { url: face, what: 'the creator\'s real face' } : null,
  ].filter(Boolean);
  const bench = filmBench(creative.aspect_ratio, ctx.quality);
  const canRedraw = (film.frame_round || 0) < FRAME_ROUNDS;
  const prompt = [
    `You are the director checking the storyboard before anything is animated. Images 1–${shots.length} are the drawn frames of the shots, in order (image k is shot k below).${
      refs.length ? ` Then ${refs.map((ref, i) => `image ${shots.length + 1 + i} is ${ref.what}`).join('; ')}.` : ''
    }`,
    '',
    brief(creative, ctx),
    film.continuity ? `CONTINUITY: ${film.continuity}` : '',
    film.story ? `STORY: ${film.story}` : '',
    'SHOTS:',
    ...shots.map(
      (shot, i) =>
        `${i + 1}. [${shot.role}, ${shot.seconds}s, ${shot.model}] action: ${shot.action}. Line: ${shot.line ? `"${shot.line}"` : '(none)'}.`
    ),
    '',
    'CHECK EVERY FRAME HARSHLY, like a director at a monitor:',
    '- the product is identical to its reference: shape, proportions, colour, label, logo. Garbled, invented or misspelled text on it, a wrong cap or a wrong colour is a redraw;',
    '- the ad\'s product is the only product in any frame: another product, a second different item, an invented variant or another brand\'s goods is a redraw — and a shot planned without the product must show no product at all;',
    '- the creator is clearly the same person as their reference, and the SAME person, hair and wardrobe in every shot;',
    '- natural hands and anatomy, one person only, no mirrors or reflections;',
    '- no added text: captions, titles, signs, screens, watermarks;',
    '- the location, light and palette match across the shots so they cut together;',
    `- ${SCENE_CHECK} Any of these is a redraw;`,
    '- the frame shows what its line says, has room for its action, and shot 1 would stop a scroll;',
    'Then read the frames in order as the ad: does it tell the story clearly?',
    '',
    'FOR EVERY SHOT return:',
    `- verdict: ${canRedraw ? '"redraw" for any fidelity or continuity problem (it is redrawn and checked again), otherwise "ok"' : '"ok" — this is the last round, the frames are final'};`,
    canRedraw ? '- fix_prompt: for a redraw, the complete rewritten frame prompt (60–110 words) that fixes every issue;' : '',
    '- issues: short notes of what is wrong, if anything;',
    '- motion: the FINAL prompt the video model receives to animate THIS frame. Ground it in what is actually in the frame (setting, wardrobe, where the product is). ONE action and at most one slow camera move, sized to the clip length. Say explicitly what must not change: the product keeps its exact shape and label, the face stays the same person. Silent clip: no talking, no mouthing words. Write it the way that model\'s guide asks:',
    benchSheet(bench),
    '- model: the model from that list for this shot (keep the planned one unless another clearly suits this frame better).',
    'score: 1–10 for the board as a whole; story_note: one sentence for the client on the board and what you changed.',
  ]
    .filter(Boolean)
    .join('\n');

  const { out } = await direct(client, {
    prompt,
    schema: SHEET_SCHEMA,
    fileUrls: [...shots.map((shot) => shot.frame_url), ...refs.map((ref) => ref.url)],
  });

  const byN = new Map(list(out?.shots).map((item) => [Math.round(Number(item?.n) || 0), item]));
  return {
    score: Math.max(0, Math.min(10, Number(out?.score) || 0)),
    note: clip(out?.story_note, 300),
    shots: shots.map((shot, i) => {
      const item = byN.get(i + 1) || {};
      const fix = clip(item.fix_prompt, 2000);
      return {
        shot,
        redraw: canRedraw && item.verdict === 'redraw' && Boolean(fix),
        fix,
        issues: list(item.issues).map((issue) => clip(issue, 160)).slice(0, 4),
        motion: clip(item.motion, 2400),
        model: bench.includes(item.model) ? item.model : shot.model,
      };
    }),
  };
}

function applySheet(film, result) {
  let redraws = 0;
  for (const item of result.shots) {
    const { shot } = item;
    if (item.motion) shot.motion = item.motion;
    if (item.model !== shot.model) {
      shot.model = item.model;
      shot.seconds = lengthFor(item.model, shot.seconds);
    }
    shot.frame_issues = item.issues;
    if (item.redraw) {
      redraws += 1;
      shot.prev_frame = shot.frame_url;
      shot.frame_url = '';
      shot.frame_ok = false;
      shot.frame_prompt = item.fix;
      shot.frame_tried = [];
    } else {
      shot.frame_ok = true;
    }
  }
  return redraws;
}

// --- 4. The voice --------------------------------------------------------------------

const VOICE_STABILITY = { calm: 0.7, natural: 0.45, hype: 0.25 };

async function stepVoice(film, creative, ctx) {
  const { creator } = people(creative, ctx);
  const open = film.shots.filter((shot) => !shot.dead && shot.line && !shot.voice_done);
  await Promise.all(
    open.map(async (shot) => {
      try {
        if (!shot.voice_req && !shot.voice_url) {
          shot.voice_req = await falSubmit(MODELS.voice.id, {
            text: shot.line,
            voice: voiceFor(creator),
            stability: VOICE_STABILITY[creator?.energy] ?? VOICE_STABILITY.natural,
            similarity_boost: 0.8,
            output_format: 'mp3_44100_128',
          });
          film.usd = round((film.usd || 0) + (shot.line.length / 1000) * MODELS.voice.usd_per_1k_chars);
          return;
        }
        if (shot.voice_req) {
          const polled = await falStatus(shot.voice_req);
          if (!polled.done) return;
          if (!polled.url) throw new Error('no audio');
          shot.voice_url = await storeFile(ctx.client, polled.url, `${creative.id}-shot${shot.n}-line`, 'mp3');
          shot.voice_req = null;
          shot.meta_req = await falSubmit(MODELS.inspect.id, { media_url: shot.voice_url }).catch(() => null);
          if (!shot.meta_req) finishVoice(shot, 0);
          return;
        }
        if (shot.meta_req) {
          const polled = await falStatus(shot.meta_req).catch(() => ({ done: true, data: null }));
          if (!polled.done) return;
          finishVoice(shot, Number(polled.data?.media?.duration) || 0);
        }
      } catch (error) {
        // A line the voice will not read is dropped; the shot still plays.
        ctx.notes.push(`${creative.title}: shot ${shot.n}'s line could not be recorded`);
        shot.line = '';
        shot.voice_req = null;
        shot.meta_req = null;
        shot.voice_url = '';
        shot.voice_done = true;
      }
    })
  );
  return film.shots.every((shot) => shot.dead || !shot.line || shot.voice_done);
}

function finishVoice(shot, measured) {
  shot.meta_req = null;
  shot.voice_secs = measured > 0 ? round(measured) : round(words(shot.line) / WORDS_PER_SEC + 0.4);
  shot.voice_done = true;
  // The picture is always at least as long as its line, with a breath after.
  shot.seconds = lengthFor(shot.model, Math.max(shot.seconds, shot.voice_secs + 0.6));
}

// --- 5. The clips ------------------------------------------------------------------------

function motionFor(shot, ctx) {
  const written = shot.motion || `${shot.action}. Smooth, natural, realistic motion.`;
  const product = ctx.product?.title || 'the product';
  return `${written} Keep ${product} exactly as in the first frame — the same shape, label, logo and colours, never redrawn and never turning into a different product. No other product enters the shot. The same person throughout, no one else enters. Nobody speaks. No captions, subtitles or on-screen text.`;
}

async function submitClip(shot, creative, ctx) {
  const tried = list(shot.clip_tried);
  let key = shot.clip_model || shot.model;
  while (key) {
    const request = videoRequest(key, {
      prompt: motionFor(shot, ctx),
      image: shot.frame_url,
      aspect: creative.aspect_ratio,
      seconds: shot.seconds,
      silent: true,
    });
    if (request) {
      try {
        shot.clip_req = await falSubmit(request.id, request.input);
        shot.clip_model = request.key;
        shot.clip_usd = request.usd;
        shot.clip_tried = tried;
        return true;
      } catch (error) {
        ctx.notes.push(`${creative.title}: ${ctx.label(key)} refused shot ${shot.n}`);
      }
    }
    tried.push(key);
    key = nextVideoModel(key, tried);
    // Sora always films with sound; the storyboard keeps every clip silent.
    while (key === 'sora_2') {
      tried.push(key);
      key = nextVideoModel(key, tried);
    }
  }
  shot.clip_tried = tried;
  return false;
}

function keepPrevious(shot) {
  const prev = shot.prev_clip;
  shot.clip_url = prev.url;
  shot.clip_secs = prev.secs;
  shot.end_frame = prev.end;
  shot.prev_clip = null;
  shot.clip_req = null;
  shot.meta_req = null;
  shot.clip_done = true;
  shot.clip_checked = true;
}

async function clipFailed(shot, creative, ctx) {
  shot.clip_req = null;
  if (shot.prev_clip) return keepPrevious(shot);
  shot.clip_tried = [...list(shot.clip_tried), shot.clip_model];
  shot.clip_model = nextVideoModel(shot.clip_model, shot.clip_tried);
  if (shot.clip_model === 'sora_2') shot.clip_model = nextVideoModel('sora_2', [...shot.clip_tried, 'sora_2']);
  if (!shot.clip_model || !(await submitClip(shot, creative, ctx))) shot.dead = true;
}

async function stepClips(film, creative, ctx) {
  const open = film.shots.filter((shot) => !shot.dead && !shot.clip_done);
  await Promise.all(
    open.map(async (shot) => {
      if (!shot.clip_url && !shot.clip_req) {
        if (!(await submitClip(shot, creative, ctx))) await clipFailed(shot, creative, ctx);
        return;
      }
      if (shot.clip_req) {
        let polled;
        try {
          polled = await falStatus(shot.clip_req);
        } catch (error) {
          return clipFailed(shot, creative, ctx);
        }
        if (!polled.done) return;
        if (!polled.url) return clipFailed(shot, creative, ctx);
        shot.clip_takes += 1;
        shot.clip_url = await storeFile(ctx.client, polled.url, `${creative.id}-shot${shot.n}-take${shot.clip_takes}`, 'mp4');
        shot.clip_req = null;
        film.usd = round((film.usd || 0) + (Number(shot.clip_usd) || 0));
        film.used = [...list(film.used), shot.clip_model];
        // Read the take back: its real length, and its last frame for the review.
        shot.meta_req = await falSubmit(MODELS.inspect.id, { media_url: shot.clip_url, extract_frames: true }).catch(() => null);
        if (!shot.meta_req) {
          shot.clip_secs = shot.seconds;
          shot.clip_done = true;
        }
        return;
      }
      if (shot.meta_req) {
        const polled = await falStatus(shot.meta_req).catch(() => ({ done: true, data: null }));
        if (!polled.done) return;
        const media = polled.data?.media || {};
        shot.clip_secs = Number(media.duration) > 0 ? round(media.duration) : shot.seconds;
        shot.end_frame = http(media.end_frame_url);
        shot.meta_req = null;
        shot.clip_done = true;
      }
    })
  );
  return film.shots.every((shot) => shot.dead || shot.clip_done);
}

// --- 6. The dailies -----------------------------------------------------------------------

const DAILIES_SCHEMA = {
  type: 'object',
  properties: {
    note: { type: 'string' },
    shots: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'number' },
          verdict: { type: 'string', enum: ['ok', 'retake', 'keep_new', 'keep_old'] },
          score: { type: 'number' },
          issues: { type: 'array', items: { type: 'string' } },
          motion: { type: 'string' },
        },
        required: ['n', 'verdict'],
      },
    },
  },
  required: ['shots'],
};

export async function reviewDailies(client, film, creative, ctx) {
  const shots = film.shots.filter((shot) => !shot.dead && shot.clip_done && !shot.clip_checked && shot.end_frame);
  if (!shots.length) return { note: '', shots: [] };
  const { product } = people(creative, ctx);
  const files = [];
  const add = (url) => {
    files.push(url);
    return files.length;
  };
  const lines = shots.map((shot) => {
    const start = add(shot.frame_url);
    const end = add(shot.end_frame);
    const old = shot.prev_clip?.end ? add(shot.prev_clip.end) : 0;
    return old
      ? `Shot ${shot.n} (SECOND TAKE): image ${start} is the approved first frame, image ${end} is the last frame of the new take, image ${old} is the last frame of the first take. Planned action: ${shot.action}.`
      : `Shot ${shot.n}: image ${start} is the approved first frame, image ${end} is the last frame of the take. Planned action: ${shot.action}.`;
  });
  const productAt = product ? add(product) : 0;

  const prompt = [
    'You are the director watching the dailies of a video ad. Each shot was animated from an approved first frame; you see that frame and where the take ended up. Anything that drifted between them is what the viewer sees go wrong.',
    ...lines,
    productAt ? `Image ${productAt} is the real product.` : '',
    '',
    brief(creative, ctx),
    '',
    'For each shot, compare the end frame with the first frame and the product:',
    '- the product kept its shape, colours and label (garbled or changed text, a melted or duplicated product is a defect), and no other product appeared or replaced it;',
    '- the person is still the same person, with a natural face and hands, and nobody new appeared;',
    '- no text, captions or subtitles appeared; the frame did not warp, smear or jump to another scene;',
    '- the action happened and ended on a usable frame.',
    'verdict for a FIRST take: "ok", or "retake" for a real defect — then give motion: a simpler, steadier prompt that prevents it (less movement, camera locked or one slow push, explicit protection of what drifted).',
    'verdict for a SECOND take: "keep_new" or "keep_old" — whichever take is cleaner.',
    'score 1–10 per shot, issues as short notes, note: one sentence on the dailies for the client.',
  ]
    .filter(Boolean)
    .join('\n');

  const { out } = await direct(client, { prompt, schema: DAILIES_SCHEMA, fileUrls: files });
  const byN = new Map(list(out?.shots).map((item) => [Math.round(Number(item?.n) || 0), item]));
  return {
    note: clip(out?.note, 300),
    shots: shots.map((shot) => {
      const item = byN.get(shot.n) || {};
      const second = Boolean(shot.prev_clip);
      let verdict = second ? (item.verdict === 'keep_old' ? 'keep_old' : 'keep_new') : item.verdict === 'retake' ? 'retake' : 'ok';
      if (verdict === 'retake' && shot.clip_takes >= CLIP_TAKES) verdict = 'ok';
      return {
        shot,
        verdict,
        score: Math.max(0, Math.min(10, Number(item.score) || 0)),
        issues: list(item.issues).map((issue) => clip(issue, 160)).slice(0, 4),
        motion: clip(item.motion, 2400),
      };
    }),
  };
}

function applyDailies(result) {
  let retakes = 0;
  for (const item of result.shots) {
    const { shot } = item;
    shot.clip_issues = item.issues;
    shot.clip_score = item.score;
    if (item.verdict === 'retake') {
      retakes += 1;
      shot.prev_clip = { url: shot.clip_url, secs: shot.clip_secs, end: shot.end_frame };
      shot.clip_url = '';
      shot.end_frame = '';
      shot.clip_done = false;
      shot.clip_checked = false;
      shot.clip_tried = [];
      shot.clip_model = '';
      if (item.motion) shot.motion = item.motion;
      continue;
    }
    if (item.verdict === 'keep_old') keepPrevious(shot);
    shot.prev_clip = null;
    shot.clip_checked = true;
  }
  return retakes;
}

// --- 7–8. The cut and the captions ----------------------------------------------------

function timeline(film) {
  const shots = film.shots.filter((shot) => !shot.dead && shot.clip_url);
  const picture = [];
  const voice = [];
  let at = 0;
  for (const shot of shots) {
    const ms = Math.max(1000, Math.round((Number(shot.clip_secs) || shot.seconds) * 1000));
    picture.push({ url: shot.clip_url, timestamp: at, duration: ms });
    if (shot.voice_url) {
      // A line lands a beat after its cut and never runs past its shot.
      const lead = 150;
      const said = Math.round((Number(shot.voice_secs) || 0) * 1000);
      voice.push({ url: shot.voice_url, timestamp: at + lead, duration: said > 0 ? Math.min(said, ms - lead) : ms - lead });
    }
    at += ms;
  }
  return { picture, voice, seconds: round(at / 1000) };
}

async function stepCut(film, creative, ctx) {
  if (!film.cut_req) {
    const { picture, voice, seconds } = timeline(film);
    film.seconds = seconds;
    film.cut_req = await falSubmit(MODELS.compose.id, {
      tracks: [
        { id: 'picture', type: 'video', keyframes: picture },
        ...(voice.length ? [{ id: 'voice', type: 'audio', keyframes: voice }] : []),
      ],
    });
    return false;
  }
  const polled = await falStatus(film.cut_req);
  if (!polled.done) return false;
  if (!polled.url) throw new Error('The cut came back empty.');
  film.cut_url = await storeFile(ctx.client, polled.url, `${creative.id}-cut`, 'mp4');
  film.cut_req = null;
  film.usd = round((film.usd || 0) + ((film.seconds || 0) / 60) * 0.02);
  return true;
}

async function stepCaptions(film, creative, ctx) {
  try {
    if (!film.captions_req) {
      film.captions_req = await falSubmit(MODELS.captions.id, {
        video_url: film.cut_url,
        language: 'en',
        font_name: MODELS.captions.font,
        font_size: MODELS.captions.size,
        font_weight: 'black',
        font_color: 'white',
        highlight_color: MODELS.captions.highlight,
        stroke_width: MODELS.captions.stroke,
        stroke_color: 'black',
        position: 'bottom',
        y_offset: MODELS.captions.y_offset,
        words_per_subtitle: 1,
        enable_animation: true,
      });
      return false;
    }
    const polled = await falStatus(film.captions_req);
    if (!polled.done) return false;
    if (polled.url) {
      film.final_url = await storeFile(ctx.client, polled.url, `${creative.id}-captioned`, 'mp4');
      film.usd = round((film.usd || 0) + (film.seconds || 0) * MODELS.captions.usd_per_sec);
    }
  } catch (error) {
    // Captions failing is no reason to lose the film: it ships uncaptioned.
    ctx.notes.push(`${creative.title}: captions did not render — shipped without them`);
  }
  film.captions_req = null;
  film.captions_done = true;
  return true;
}

// --- The machine ----------------------------------------------------------------------------

const LABELS = {
  board: 'Opus is storyboarding',
  frames: 'Drawing the frames',
  board_review: 'Opus is checking the board',
  voice: 'Recording the voiceover',
  clips: 'Filming the shots',
  clip_review: 'Opus is watching the dailies',
  cut: 'Cutting the ad together',
  captions: 'Adding captions',
};

const STATUS = (phase) => (['board', 'frames', 'board_review'].includes(phase) ? 'keyframe' : 'motion');

function entry(stage, take, verdict, score, issues, note) {
  return { stage, take, verdict, score, issues: list(issues).slice(0, 6), note: clip(note, 300), at: new Date().toISOString() };
}

const reviewsOf = (creative) => (Array.isArray(creative.review) ? creative.review : []);

// Moves one storyboarded ad as far as it can go this tick; returns the fields to
// save or null. `ctx.mayReview()` says whether an Opus call fits in the tick.
export async function advanceFilm(creative, ctx) {
  const render = { ...(creative.render || {}) };
  const film = render.film ? JSON.parse(JSON.stringify(render.film)) : { phase: 'board', usd: 0, used: [] };
  const review = [...reviewsOf(creative)];
  const before = JSON.stringify(render.film || null);
  let extra = {};

  const save = (overrides = {}) => ({
    status: STATUS(film.phase),
    stage_label: LABELS[film.phase] || 'Filming',
    error_message: '',
    review: review.slice(-16),
    cost_usd: round(film.usd),
    used_models: [...new Set(list(film.used))],
    ...extra,
    ...overrides,
    render: { ...render, stage: film.phase, req: null, film },
  });
  const fail = (message) => ({
    ...save(),
    status: 'failed',
    stage_label: 'Did not render',
    error_message: clip(message, 240),
  });
  const firstFrame = () => film.shots?.find((shot) => !shot.dead && shot.frame_url)?.frame_url || '';

  // The loop runs phase after phase until one has to wait on fal or on Opus.
  for (let guard = 0; guard < 12; guard += 1) {
    if (film.phase === 'board') {
      if (!ctx.mayReview()) break;
      let board;
      try {
        board = await writeBoard(ctx.client, creative, ctx);
      } catch (error) {
        board = null;
      }
      if (!board || board.shots.length < 1) {
        ctx.notes.push(`${creative.title}: the storyboard did not come back — filming the writer's shot`);
        board = fallbackBoard(creative, ctx);
      }
      Object.assign(film, board, { phase: 'frames', frame_round: 0 });
      review.push(entry('board', 1, 'approve', 0, [], board.story || `${board.shots.length} shots boarded.`));
      continue;
    }

    if (film.phase === 'frames') {
      // The lines do not depend on the pictures: they are recorded meanwhile.
      const [done] = await Promise.all([stepFrames(film, creative, ctx), stepVoice(film, creative, ctx)]);
      if (firstFrame()) extra.image_url = firstFrame();
      if (!done) break;
      film.shots = film.shots.filter((shot) => !shot.dead);
      film.shots.forEach((shot, i) => (shot.n = i + 1));
      if (!film.shots.length) return fail('No frame of this storyboard would render. Try again.');
      film.phase = ctx.review ? 'board_review' : 'voice';
      continue;
    }

    if (film.phase === 'board_review') {
      if (!ctx.mayReview()) break;
      let result = null;
      try {
        result = await reviewSheet(ctx.client, film, creative, ctx);
      } catch (error) {
        ctx.notes.push(`${creative.title}: the board review did not come back — filming the frames as drawn`);
      }
      const redraws = result ? applySheet(film, result) : 0;
      if (result) {
        const issues = result.shots.flatMap((item) => item.issues.map((issue) => `Shot ${item.shot.n}: ${issue}`));
        review.push(
          entry(
            'board_review',
            (film.frame_round || 0) + 1,
            redraws ? 'reshoot' : 'approve',
            result.score,
            issues,
            result.note || (redraws ? `Redrawing ${redraws} frame${redraws > 1 ? 's' : ''}.` : 'Frames approved.')
          )
        );
      } else {
        film.shots.forEach((shot) => (shot.frame_ok = true));
      }
      if (redraws) {
        film.frame_round = (film.frame_round || 0) + 1;
        film.phase = 'frames';
        continue;
      }
      film.phase = 'voice';
      continue;
    }

    if (film.phase === 'voice') {
      if (!(await stepVoice(film, creative, ctx))) break;
      film.phase = 'clips';
      continue;
    }

    if (film.phase === 'clips') {
      if (!(await stepClips(film, creative, ctx))) break;
      film.shots = film.shots.filter((shot) => !shot.dead);
      film.shots.forEach((shot, i) => (shot.n = i + 1));
      if (!film.shots.length) return fail('None of the shots would film. Try again.');
      const unchecked = film.shots.some((shot) => !shot.clip_checked && shot.end_frame);
      film.phase = ctx.review && unchecked ? 'clip_review' : 'cut';
      continue;
    }

    if (film.phase === 'clip_review') {
      if (!ctx.mayReview()) break;
      let result = null;
      try {
        result = await reviewDailies(ctx.client, film, creative, ctx);
      } catch (error) {
        ctx.notes.push(`${creative.title}: the dailies review did not come back — cutting the takes as filmed`);
      }
      if (!result) {
        film.shots.forEach((shot) => {
          if (shot.prev_clip) shot.prev_clip = null;
          shot.clip_checked = true;
        });
        film.phase = 'cut';
        continue;
      }
      const retakes = applyDailies(result);
      const scores = result.shots.map((item) => item.score).filter((score) => score > 0);
      review.push(
        entry(
          'clip_review',
          Math.max(...result.shots.map((item) => item.shot.clip_takes || 1), 1),
          retakes ? 'retake' : 'ship',
          scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0,
          result.shots.flatMap((item) => item.issues.map((issue) => `Shot ${item.shot.n}: ${issue}`)),
          result.note || (retakes ? `Retaking ${retakes} shot${retakes > 1 ? 's' : ''}.` : 'All takes approved.')
        )
      );
      film.phase = retakes ? 'clips' : 'cut';
      continue;
    }

    if (film.phase === 'cut') {
      let done = false;
      try {
        done = await stepCut(film, creative, ctx);
      } catch (error) {
        film.cut_req = null;
        film.cut_tries = (film.cut_tries || 0) + 1;
        ctx.notes.push(`${creative.title}: the cut failed (${clip(error.message, 80)})`);
        if (film.cut_tries >= CUT_TRIES) return fail('The shots filmed but could not be cut together. Try again.');
        break;
      }
      if (!done) break;
      const speaks = film.shots.some((shot) => shot.voice_url);
      film.phase = speaks ? 'captions' : 'done';
      continue;
    }

    if (film.phase === 'captions') {
      if (!(await stepCaptions(film, creative, ctx))) break;
      film.phase = 'done';
      continue;
    }

    if (film.phase === 'done') {
      const video = film.final_url || film.cut_url;
      return {
        ...save(),
        status: 'ready',
        stage_label: 'Ready',
        video_url: video,
        image_url: firstFrame() || creative.image_url || '',
        duration_s: Math.round(Number(film.seconds) || 0),
        render: {
          cycle: render.cycle,
          done_at: Date.now(),
          stage: 'done',
          film,
          ...(render.reframe_from ? { reframe_from: render.reframe_from } : {}),
          ...(render.resize_of ? { resize_of: render.resize_of } : {}),
        },
      };
    }

    break;
  }

  const changed = JSON.stringify(film) !== before || creative.status === 'queued';
  return changed ? save() : null;
}
