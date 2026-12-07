// The director's loop for video — the way Opus works when it has fal in hand:
//
//   1. frame the shot   the keyframe is designed as frame one of a moving shot
//   2. look at it       Opus reviews the actual frame against the product and
//                       creator references; a weak frame is re-shot
//   3. write the move   the motion prompt is written for the frame that exists,
//                       in the chosen video model's own prompt style
//   4. film it
//   5. watch the take   frames from the start, middle and end of the clip go
//                       back to Opus; a take that morphs the product, loses the
//                       face or misses the beat is re-filmed once
//
// Each review is one Opus call. Re-shoots and retakes reserve their own
// credits, and the ad ships the best take it has if the money or the models
// run out — a review never turns a finished ad into a failed one.

import { falNow } from './fal.ts';
import { DIRECTIONS, VIDEO_MODELS, fitSeconds, imageCost, videoModel } from './studioModels.ts';
import { direct } from './studioDirector.ts';
import { reviewLock } from './studioProducts.ts';
import { SCENE_CHECK, sceneBrief } from './studioScene.ts';

export const MAX_FRAME_TAKES = 3; // the first frame plus two re-shoots
export const MAX_FILM_TAKES = 2; // the first take plus one retake
export const REVIEW_MIN_MS = 28000; // never start a review with less time left

const FRAME_GRAB = 'fal-ai/ffmpeg-api/extract-frame';
const clip = (value, max) => String(value ?? '').trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const http = (value) => (/^https?:\/\//.test(String(value || '')) ? String(value) : '');

// --- References: what the frame and the film are checked against -------------

function references(creative, ctx) {
  const creator = ctx.creators.get(creative.creator_id) || null;
  const refs = [];
  const face = http(creator?.avatar_image);
  if (face && creative.creator_id) refs.push({ url: face, what: `the creator ${creator?.name || ''} — their real face` });
  list(ctx.product?.images)
    .map(http)
    .filter(Boolean)
    .slice(0, 2)
    .forEach((url, i) =>
      refs.push({ url, what: `${i ? 'another photo of ' : ''}the real product${ctx.product?.title ? ` (${ctx.product.title})` : ''}` })
    );
  return refs;
}

function brief(creative, ctx) {
  const direction = DIRECTIONS[creative.direction];
  return [
    `AD: ${creative.title}. Concept: ${creative.concept_name || '—'} (${direction?.label || creative.direction}: ${direction?.hint || ''}).`,
    `Format ${creative.aspect_ratio} for ${creative.platform}, ${creative.duration_s || 8} seconds.`,
    ctx.product?.title ? `Product: ${ctx.product.title}${ctx.product.description ? ` — ${clip(ctx.product.description, 240)}` : ''}.` : '',
    `Headline: ${creative.headline || '—'}. Post copy: ${clip(creative.primary_text, 220) || '—'}.`,
    `Shot intent: ${creative.motion_prompt || 'a hero beat on the product'}.`,
    sceneBrief(creative, ctx.campaign),
    ctx.product ? reviewLock(ctx.product, ctx.otherProducts) : '',
    creative.spoken_line ? `Spoken line planned: "${creative.spoken_line}".` : 'No dialogue planned.',
  ]
    .filter(Boolean)
    .join(' ');
}

function modelSheet(key) {
  const model = videoModel(key);
  if (!model) return '';
  return `VIDEO MODEL: ${model.label} (${key}). Clip lengths: ${model.durations.join(', ')} s. ${
    model.audio ? 'Native audio, can speak dialogue.' : 'Silent: no dialogue, no sound.'
  } ${model.aspects ? `Frames only ${model.aspects.join(' or ')}.` : 'Follows the keyframe\'s own shape.'}
HOW TO PROMPT IT: ${model.prompt_guide || 'Describe the action and the camera move plainly.'}`;
}

function swapOptions(creative) {
  const speaks = Boolean(creative.spoken_line);
  return Object.entries(VIDEO_MODELS)
    .filter(([, model]) => !speaks || model.audio)
    .filter(([, model]) => !model.aspects || model.aspects.includes(creative.aspect_ratio) || speaks)
    .map(([key, model]) => `${key} (${model.label}: ${model.best_for})`)
    .join('; ');
}

// --- 1–3: review the frame, write the move -----------------------------------

const FRAME_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['approve', 'reshoot'] },
    score: { type: 'number' },
    issues: { type: 'array', items: { type: 'string' } },
    frame_prompt: { type: 'string' },
    motion_prompt: { type: 'string' },
    spoken_line: { type: 'string' },
    duration_s: { type: 'number' },
    video_model: { type: 'string' },
    note: { type: 'string' },
  },
  required: ['verdict', 'score', 'motion_prompt', 'note'],
};

export async function reviewFrame(client, creative, ctx) {
  const refs = references(creative, ctx);
  const takes = Number(creative.render?.frame_takes) || 1;
  const canReshoot = !creative.render?.from_still && takes < MAX_FRAME_TAKES;
  const prompt = [
    'You are the director of a paid social video. Image 1 is the keyframe that was just generated: it will be the FIRST FRAME of the clip, and an image-to-video model will animate it.',
    refs.length ? `The other images are references: ${refs.map((ref, i) => `image ${i + 2} is ${ref.what}`).join('; ')}.` : '',
    brief(creative, ctx),
    modelSheet(creative.video_model),
    '',
    'STEP 1 — judge the frame as the start of a shot, harshly, like a director at a monitor. Check:',
    '- the product matches its reference exactly (shape, colour, label, logo) — any drift is a reshoot;',
    '- it is the only product in the frame: any other product, a second different item, an invented variant or a product from another brand is a reshoot;',
    '- the creator, if any, is clearly the same person as their reference, with natural hands and anatomy;',
    '- nothing written in the frame: words in a keyframe smear when animated;',
    `- ${SCENE_CHECK} Any of these is a reshoot;`,
    '- the composition leaves room for the planned action and camera move, the subject is not cut off, and the pose is a believable mid-moment, not a frozen stock photo;',
    '- it would stop a scroll in the first second, and suits the format and platform.',
    `Score it 1–10. ${
      canReshoot
        ? 'Verdict "reshoot" if it scores below 7 or has any fidelity problem, and give frame_prompt: a complete rewritten keyframe prompt that fixes every issue (60–120 words, no quoted text, describe the opening moment of the shot).'
        : 'This frame cannot be re-shot now: verdict "approve" and make the best film of it.'
    }`,
    '',
    'STEP 2 — whatever the verdict, write motion_prompt: the final prompt for the video model, grounded in what is ACTUALLY in this frame (the real setting, wardrobe, product position and light you can see), written exactly the way the model\'s prompting guide asks. Plan the beats to fit the clip length, end on a clean hero beat that a CTA can sit on, protect the product and the face, and never ask for on-screen text.',
    'If the ad speaks, give spoken_line: the exact words, rewritten if needed so they can be said naturally in the clip at about 2.5 words per second with a silent first and last second; otherwise leave it empty.',
    'duration_s: the clip length this shot needs, from the model\'s lengths.',
    `video_model: leave empty to keep ${creative.video_model}; name another only if it would clearly film THIS frame better. Options: ${swapOptions(creative)}.`,
    'note: one sentence for the client on what you saw and what you did.',
  ]
    .filter(Boolean)
    .join('\n');

  const { out } = await direct(client, {
    prompt,
    schema: FRAME_SCHEMA,
    fileUrls: [creative.image_url, ...refs.map((ref) => ref.url)].filter(Boolean),
  });

  const verdict = canReshoot && out?.verdict === 'reshoot' && clip(out?.frame_prompt, 2000) ? 'reshoot' : 'approve';
  let model = creative.video_model;
  const swap = clip(out?.video_model, 40);
  if (swap && swap !== model && videoModel(swap) && (!creative.spoken_line || videoModel(swap).audio)) model = swap;
  const speaks = Boolean(videoModel(model)?.audio && clip(out?.spoken_line || creative.spoken_line, 240));

  return {
    verdict,
    score: Math.max(0, Math.min(10, Number(out?.score) || 0)),
    issues: list(out?.issues).map((item) => clip(item, 160)).slice(0, 6),
    frame_prompt: clip(out?.frame_prompt, 2000),
    motion_prompt: clip(out?.motion_prompt, 2400),
    spoken_line: speaks ? clip(out?.spoken_line || creative.spoken_line, 240) : '',
    duration_s: fitSeconds(model, Number(out?.duration_s) || creative.duration_s),
    video_model: model,
    note: clip(out?.note, 240),
  };
}

// --- A still ad: is it the product, and only the product? ---------------------

const STILL_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['approve', 'reshoot'] },
    score: { type: 'number' },
    issues: { type: 'array', items: { type: 'string' } },
    frame_prompt: { type: 'string' },
    note: { type: 'string' },
  },
  required: ['verdict', 'score', 'note'],
};

export async function reviewStill(client, creative, ctx) {
  const refs = references(creative, ctx);
  const takes = Number(creative.render?.frame_takes) || 1;
  const canReshoot = takes < MAX_FRAME_TAKES;
  const words = list(creative.overlay_lines);
  const prompt = [
    'You are the creative director checking a finished still ad before it ships. Image 1 is the ad.',
    refs.length ? `The other images are references: ${refs.map((ref, i) => `image ${i + 2} is ${ref.what}`).join('; ')}.` : '',
    `AD: ${creative.title}. ${creative.aspect_ratio} for ${creative.platform}. Headline: ${creative.headline || '—'}.`,
    sceneBrief(creative, ctx.campaign),
    ctx.product ? reviewLock(ctx.product, ctx.otherProducts) : '',
    '',
    'Check, harshly:',
    '- the product in the ad is the real product of the reference — the same object, shape, proportions, colour, label and logo, not a similar-looking one; garbled or invented text on it is a defect;',
    '- it is the only product in the ad: any other product, a second different item, an invented variant (another colour, flavour, size or pack), or another brand\'s goods is a defect;',
    words.length ? `- the words in the frame are exactly: ${words.map((w) => `"${w}"`).join(' / ')} — spelt right, nothing else written;` : '- there are no words in the frame other than the product\'s own label;',
    `- ${SCENE_CHECK}`,
    '- hands, faces and anatomy are natural.',
    `Score it 1–10. ${
      canReshoot
        ? 'Verdict "reshoot" for any product problem, garbled text or a background that fails the check, and give frame_prompt: the complete rewritten image prompt (60–120 words, no quoted text) that fixes it — describe the one product exactly, set it in the one place the ad\'s story happens, and keep everything else that worked. Otherwise "approve".'
        : 'This is the last take: verdict "approve", and say in note what is still wrong, if anything.'
    }`,
    'note: one sentence for the client on what you saw.',
  ]
    .filter(Boolean)
    .join('\n');

  const { out } = await direct(client, {
    prompt,
    schema: STILL_SCHEMA,
    fileUrls: [creative.image_url, ...refs.map((ref) => ref.url)].filter(Boolean),
  });

  return {
    verdict: canReshoot && out?.verdict === 'reshoot' && clip(out?.frame_prompt, 2000) ? 'reshoot' : 'approve',
    score: Math.max(0, Math.min(10, Number(out?.score) || 0)),
    issues: list(out?.issues).map((item) => clip(item, 160)).slice(0, 6),
    frame_prompt: clip(out?.frame_prompt, 2000),
    note: clip(out?.note, 240),
  };
}

// --- 5: watch the take -----------------------------------------------------------

const FILM_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['ship', 'retake'] },
    score: { type: 'number' },
    issues: { type: 'array', items: { type: 'string' } },
    motion_prompt: { type: 'string' },
    switch_model: { type: 'boolean' },
    note: { type: 'string' },
  },
  required: ['verdict', 'score', 'note'],
};

// Stills from the start, middle and end of a clip. A grab that fails is left
// out; with no grabs the take ships unreviewed.
export async function grabFrames(videoUrl) {
  const kinds = ['first', 'middle', 'last'];
  const grabs = await Promise.all(
    kinds.map((frame_type) =>
      falNow(FRAME_GRAB, { video_url: videoUrl, frame_type })
        .then((res) => http(res.url))
        .catch(() => '')
    )
  );
  return kinds.map((kind, i) => ({ kind, url: grabs[i] })).filter((grab) => grab.url);
}

export async function reviewFilm(client, creative, ctx, grabs) {
  const refs = references(creative, ctx);
  const takes = Number(creative.render?.film_takes) || 1;
  const canRetake = takes < MAX_FILM_TAKES;
  const prompt = [
    `You are the director of a paid social video, watching a take. Images 1–${grabs.length} are stills from the clip: ${grabs
      .map((grab, i) => `image ${i + 1} is the ${grab.kind} frame`)
      .join(', ')}. Image ${grabs.length + 1} is the approved keyframe it started from.`,
    refs.length
      ? `Then the references: ${refs.map((ref, i) => `image ${grabs.length + 2 + i} is ${ref.what}`).join('; ')}.`
      : '',
    brief(creative, ctx),
    `Prompt the model was given: ${clip(creative.render?.final_motion, 1200)}`,
    modelSheet(creative.render?.model || creative.video_model),
    '',
    'Judge the take hard. A retake is warranted for: the product changing shape, colour or label across the clip, or turning into a different product; any other product appearing in the clip; the face drifting from the creator or the keyframe; warped hands, melting objects, duplicated products; garbled text appearing; the action going nowhere (a near-static clip) or the end frame landing on nothing usable.',
    `Score it 1–10. ${
      canRetake
        ? 'Verdict "retake" only for a real defect a new take can fix; then give motion_prompt — a corrected prompt in the model\'s style that prevents it (simpler action, steadier camera, explicit protection of what drifted) — and switch_model true if this model is the problem.'
        : 'This is the last take: verdict "ship".'
    }`,
    'note: one sentence for the client on how the take plays.',
  ]
    .filter(Boolean)
    .join('\n');

  const { out } = await direct(client, {
    prompt,
    schema: FILM_SCHEMA,
    fileUrls: [...grabs.map((grab) => grab.url), creative.image_url, ...refs.map((ref) => ref.url)].filter(Boolean),
  });

  const verdict = canRetake && out?.verdict === 'retake' ? 'retake' : 'ship';
  return {
    verdict,
    score: Math.max(0, Math.min(10, Number(out?.score) || 0)),
    issues: list(out?.issues).map((item) => clip(item, 160)).slice(0, 6),
    motion_prompt: clip(out?.motion_prompt, 2400),
    switch_model: Boolean(out?.switch_model),
    note: clip(out?.note, 240),
  };
}

// The final prompt sent to the video model: the director's own words when it
// has written them, with the few guarantees every take needs.
export function directedMotion(creative, product) {
  const written = clip(creative.render?.final_motion, 2400);
  if (!written) return '';
  const guard = `Keep ${product?.title || 'the product'} exactly as in the first frame — same shape, label and colours, never turning into a different product. No other product enters the shot. No subtitles, captions or on-screen text.`;
  return written.includes('No other product enters') ? written : `${written} ${guard}`;
}

// Credits for a re-shoot or a retake, reserved under their own key.
export function extraCredits(creative, stage) {
  if (stage === 'frame') return imageCost(creative.image_model).credits;
  const model = videoModel(creative.render?.model || creative.video_model) || VIDEO_MODELS.minimax_h3;
  return Math.max(2, Math.ceil((model.usd_per_sec * fitSeconds(creative.video_model, creative.duration_s)) / 0.1));
}

// One step of the director's review. The image (and video) it judged are kept,
// so every version can be browsed and built on later, not only the one shipped.
export function reviewEntry(stage, take, result, { image = '', video = '' } = {}) {
  return {
    stage,
    ...(/^https?:\/\//.test(String(image || '')) ? { image } : {}),
    ...(/^https?:\/\//.test(String(video || '')) ? { video } : {}),
    take,
    verdict: result.verdict,
    score: result.score,
    issues: result.issues,
    note: result.note,
    at: new Date().toISOString(),
  };
}
