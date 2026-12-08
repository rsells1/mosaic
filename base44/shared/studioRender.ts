// The Ad Studio renderer. When the director is connected every ad is built
// by it, as an agent with fal in its own sandbox (studioAgent.ts), and this file
// only starts and follows those sessions. Without it, each ad is a small state
// machine —
//   queued → keyframe (image model) → motion (video model, videos only) → ready
// and a video, when the director reviews, also passes through
//   keyframe → frame_review (re-shoot or approve) → motion → film_review (retake or ship)
// (see studioVideo.ts). New videos are storyboarded instead — boarded, drawn,
// checked, voiced, filmed shot by shot and cut together (see studioFilm.ts).
// — and one tick drives a whole campaign: it listens to every request in
// flight at once, stores whatever finished, and starts new work up to a
// concurrency cap, so a hundred-ad batch renders in parallel on fal's queue
// instead of one ad at a time. A model that refuses or fails hands the ad to
// the next model in its fallback chain before the ad is ever marked failed.

import { falStatus, falSubmit, storeFile } from './fal.ts';
import {
  imageRequest,
  nextImageModel,
  nextVideoModel,
  videoRequest,
} from './studioModels.ts';
import { framePrompt, frameRefs, motionPrompt } from './studioDirector.ts';
import { templateFor } from './brandTemplates.ts';
import {
  MAX_FRAME_TAKES,
  REVIEW_MIN_MS,
  directedMotion,
  extraCredits,
  grabFrames,
  reviewEntry,
  reviewFilm,
  reviewFrame,
  reviewStill,
} from './studioVideo.ts';
import { getBalance } from './credits.ts';
import { campaignProductIds, loadProducts, productPhotos, withProduct } from './studioProducts.ts';
import { DIRECTOR_STAGES, advanceFilm } from './studioFilm.ts';
import { GROUP_MAX, MAX_AGENT_SESSIONS, agentReady, followAgent, setKey, startAgent, stopAgent } from './studioAgent.ts';

export const ACTIVE = ['queued', 'keyframe', 'motion'];
const MAX_IN_FLIGHT = 24;
const MAX_LOG = 80;

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;
const listOf = (res) => (Array.isArray(res) ? res : res?.items || []);

export function logLine(campaign, text, kind = 'info') {
  const log = Array.isArray(campaign?.log) ? campaign.log : [];
  return [...log, { at: new Date().toISOString(), text: String(text).slice(0, 280), kind }].slice(-MAX_LOG);
}

// --- Credits ------------------------------------------------------------------
// Each render cycle of an ad reserves under its own key, so a re-render after a
// refund can be reserved and refunded again without ever double counting.

const jobKey = (creative, cycle) => `${creative.id}:${cycle}`;

export async function reserveFor({ client, db, unlimited, creatives }) {
  if (unlimited) return { accepted: creatives, rejected: [], balance: null, spent: 0 };

  let balance = await getBalance(client);
  const accepted = [];
  const rejected = [];
  const rows = [];

  for (const creative of creatives) {
    const credits = Math.max(1, Number(creative.credits) || 1);
    if (balance < credits) {
      rejected.push(creative);
      continue;
    }
    balance -= credits;
    const cycle = (Number(creative.render?.cycle) || 0) + 1;
    accepted.push({ ...creative, _cycle: cycle });
    rows.push({
      delta: -credits,
      reason: 'reserve',
      job_id: jobKey(creative, cycle),
      note: `Ad Studio: ${creative.kind} ad`,
    });
  }

  if (rows.length) await db.CreditLedger.bulkCreate(rows);
  return {
    accepted,
    rejected,
    balance,
    spent: rows.reduce((sum, row) => sum - row.delta, 0),
  };
}

const EXTRA_TAGS = ['frame2', 'frame3', 'film2'];

export async function refundFor(db, creative) {
  const cycle = Number(creative.render?.cycle) || 0;
  if (!cycle) return 0;
  let total = 0;
  for (const key of [jobKey(creative, cycle), ...EXTRA_TAGS.map((tag) => `${jobKey(creative, cycle)}:${tag}`)]) {
    total += await refundKey(db, key);
  }
  return total;
}

// A re-shoot or retake reserves its own credits; false when they are short.
async function reserveExtra(ctx, creative, tag) {
  if (ctx.unlimited) return true;
  const credits = extraCredits(creative, tag.startsWith('frame') ? 'frame' : 'film');
  const balance = await getBalance(ctx.client).catch(() => 0);
  if (balance < credits) return false;
  await ctx.client.entities.CreditLedger.create({
    delta: -credits,
    reason: 'reserve',
    job_id: `${jobKey(creative, Number(creative.render?.cycle) || 0)}:${tag}`,
    note: `Ad Studio: director's ${tag.startsWith('frame') ? 're-shoot' : 'retake'}`,
  });
  return true;
}

async function refundKey(db, key) {
  const reserved = listOf(await db.CreditLedger.filter({ job_id: key, reason: 'reserve' }, { limit: 1 }));
  if (!reserved.length) return 0;
  const refunded = listOf(await db.CreditLedger.filter({ job_id: key, reason: 'refund' }, { limit: 1 }));
  if (refunded.length) return 0;
  const credits = Math.abs(Number(reserved[0].delta) || 0);
  await db.CreditLedger.create({
    delta: credits,
    reason: 'refund',
    job_id: key,
    note: 'Ad Studio: refund for an ad that did not render',
  });
  return credits;
}

// What a render cycle carries over: a resized ad keeps its source frame.
const keep = (render) =>
  Object.fromEntries(['reframe_from', 'resize_of'].filter((key) => render?.[key]).map((key) => [key, render[key]]));

// Puts ads in the render queue. Their render state is reset for a fresh cycle;
// an animation of a finished still starts from that still.
export async function queueCreatives({ client, db, unlimited, creatives }) {
  const { accepted, rejected, spent, balance } = await reserveFor({ client, db, unlimited, creatives });
  // An ad re-rendered while the director is still building it stops that build.
  await Promise.all(
    accepted.filter((row) => row.render?.agent?.session_id && ACTIVE.includes(row.status)).map((row) => stopAgent(row))
  );

  await Promise.all(
    accepted.map((creative) => {
      const fromStill = Boolean(creative.render?.from_still && creative.image_url);
      return db.AdCreative.update(creative.id, {
        status: 'queued',
        stage_label: 'In the queue',
        error_message: '',
        video_url: '',
        image_url: fromStill ? creative.image_url : '',
        cost_usd: 0,
        used_models: [],
        render: {
          cycle: creative._cycle || (Number(creative.render?.cycle) || 0) + 1,
          from_still: fromStill,
          ...keep(creative.render),
        },
      });
    })
  );

  return { queued: accepted.length, short: rejected.length, spent, balance };
}

// --- One ad -------------------------------------------------------------------

function submitStill(creative, ctx, model, tried) {
  const creator = ctx.creators.get(creative.creator_id) || null;
  const template = templateFor(creative, ctx.campaign, ctx.brand);
  const refs = frameRefs({ creative, product: ctx.product, creator, template });
  const prompt = framePrompt({ creative, product: ctx.product, brand: ctx.brand, creator, refs, campaign: ctx.campaign, template });

  let key = model;
  const seen = [...tried];
  while (key) {
    const request = imageRequest(key, { prompt, refs, aspect: creative.aspect_ratio });
    if (request) return { request, seen };
    seen.push(key);
    key = nextImageModel(key, seen);
  }
  return { request: null, seen };
}

function submitMotion(creative, ctx, model, image) {
  // The director's prompt is written for one model's style; a fallback model
  // gets the plain version.
  const directed = creative.render?.final_model === model ? directedMotion(creative, ctx.product) : '';
  const prompt = directed || motionPrompt({ creative, product: ctx.product });
  return videoRequest(model, {
    prompt,
    image,
    aspect: creative.aspect_ratio,
    seconds: creative.duration_s,
  });
}

async function startStage(creative, ctx, stage, model, tried = []) {
  const render = { ...(creative.render || {}) };
  let key = model;
  const seen = [...tried];

  while (key) {
    let request = null;
    if (stage === 'keyframe') {
      const picked = submitStill(creative, ctx, key, seen);
      request = picked.request;
      seen.splice(0, seen.length, ...picked.seen);
    } else {
      request = submitMotion(creative, ctx, key, creative.image_url);
    }

    if (!request) break;

    try {
      const pending = await falSubmit(request.id, request.input);
      return {
        status: stage,
        stage_label:
          stage === 'keyframe'
            ? `Framing on ${ctx.label(request.key)}`
            : `Filming on ${ctx.label(request.key)}`,
        render: {
          ...render,
          stage,
          model: request.key,
          endpoint: request.id,
          usd: request.usd,
          req: pending,
          tried: seen,
          started_at: Date.now(),
        },
      };
    } catch (error) {
      seen.push(request.key);
      render.last_error = String(error.message || '').slice(0, 200);
      key = stage === 'keyframe' ? nextImageModel(request.key, seen) : nextVideoModel(request.key, seen);
      ctx.notes.push(
        `${creative.title}: ${ctx.label(request.key)} refused the job${key ? ` — routed to ${ctx.label(key)}` : ''}`
      );
    }
  }

  return {
    status: 'failed',
    stage_label: 'Did not render',
    error_message: render.last_error || 'Every model on the bench refused this ad. Edit it and try again.',
    render: { ...render, req: null, tried: seen },
  };
}

async function finishStage(creative, ctx, polled) {
  const render = { ...(creative.render || {}) };
  const used = [...(Array.isArray(creative.used_models) ? creative.used_models : []), render.model].filter(Boolean);
  const cost = round((Number(creative.cost_usd) || 0) + (Number(render.usd) || 0));

  if (render.stage === 'keyframe') {
    const stored = await storeFile(ctx.client, polled.url, `${creative.id}-frame-${Date.now()}`, 'png');
    const next = { ...creative, image_url: stored, cost_usd: cost, used_models: used };
    if (creative.kind !== 'video' && (productPhotos(ctx.product).length || ctx.review)) {
      // A still is checked before it ships: the right product and no other,
      // and one believable, on-brand place that serves the story.
      return {
        status: 'keyframe',
        stage_label: 'Checking the frame',
        image_url: stored,
        cost_usd: cost,
        used_models: used,
        render: { ...render, stage: 'still_review', req: null, frame_takes: (Number(render.frame_takes) || 0) + 1 },
      };
    }
    if (creative.kind !== 'video') {
      return {
        status: 'ready',
        stage_label: 'Ready',
        image_url: stored,
        cost_usd: cost,
        used_models: used,
        render: { cycle: render.cycle, done_at: Date.now(), ...keep(render) },
      };
    }
    if (ctx.review) {
      // The director looks at the frame before anything is filmed.
      return {
        status: 'keyframe',
        stage_label: 'Opus is reviewing the frame',
        image_url: stored,
        cost_usd: cost,
        used_models: used,
        render: { ...render, stage: 'frame_review', req: null, frame_takes: (Number(render.frame_takes) || 0) + 1 },
      };
    }
    const started = await startStage(next, ctx, 'motion', creative.video_model);
    return { image_url: stored, cost_usd: cost, used_models: used, ...started };
  }

  const takes = (Number(render.film_takes) || 0) + 1;
  const stored = await storeFile(ctx.client, polled.url, `${creative.id}-film-${takes}`, 'mp4');
  if (ctx.review) {
    return {
      status: 'motion',
      stage_label: 'Opus is watching the take',
      video_url: stored,
      cost_usd: cost,
      used_models: used,
      render: { ...render, stage: 'film_review', req: null, film_takes: takes },
    };
  }
  return shipFilm({ ...creative, video_url: stored, cost_usd: cost, used_models: used }, render);
}

function shipFilm(creative, render) {
  return {
    status: 'ready',
    stage_label: 'Ready',
    video_url: creative.video_url,
    cost_usd: creative.cost_usd,
    used_models: creative.used_models,
    error_message: '',
    render: {
      cycle: render.cycle,
      done_at: Date.now(),
      from_still: render.from_still,
      // Shown on the ad so the client can read the prompt that was filmed.
      ...(render.final_motion ? { final_motion: render.final_motion, final_model: render.final_model } : {}),
      ...keep(render),
    },
  };
}

const reviewsOf = (creative) => (Array.isArray(creative.review) ? creative.review : []);

// Step 2–3 of the director's loop: approve or re-shoot the frame, then film it
// with a prompt written for that frame and that model.
async function directFrame(creative, ctx) {
  const render = { ...(creative.render || {}) };
  let result;
  try {
    result = await reviewFrame(ctx.client, creative, ctx);
  } catch (error) {
    ctx.notes.push(`${creative.title}: the frame review did not come back — filming as planned`);
    return startStage({ ...creative, render: { ...render, stage: 'motion' } }, ctx, 'motion', creative.video_model);
  }
  const take = Number(render.frame_takes) || 1;
  const review = [...reviewsOf(creative), reviewEntry('frame', take, result, { image: creative.image_url })].slice(-12);

  if (result.verdict === 'reshoot' && (await reserveExtra(ctx, creative, `frame${take + 1}`))) {
    ctx.notes.push(`${creative.title}: Opus re-shot the frame (${result.score}/10) — ${result.issues[0] || result.note}`);
    const reshoot = {
      ...creative,
      image_prompt: result.frame_prompt,
      review,
      render: { ...render, prev_frame: creative.image_url, tried: [] },
    };
    const started = await startStage(reshoot, ctx, 'keyframe', creative.image_model);
    if (started.status !== 'failed') {
      return { image_prompt: result.frame_prompt, review, ...started, stage_label: 'Re-shooting the frame' };
    }
    // No model would take the re-shoot: film the frame there is.
    result.verdict = 'approve';
  }

  const filmed = {
    ...creative,
    video_model: result.video_model,
    duration_s: result.duration_s,
    spoken_line: result.spoken_line,
    review,
    render: {
      ...render,
      final_motion: result.motion_prompt,
      final_model: result.video_model,
      frame_takes: MAX_FRAME_TAKES,
      tried: [],
    },
  };
  const started = await startStage(filmed, ctx, 'motion', result.video_model);
  return {
    video_model: result.video_model,
    duration_s: result.duration_s,
    spoken_line: result.spoken_line,
    review,
    ...started,
    ...(started.status === 'motion' ? { stage_label: `Filming on ${ctx.label(result.video_model)} · directed` } : {}),
  };
}

function shipStill(creative, render, review) {
  return {
    status: 'ready',
    stage_label: 'Ready',
    error_message: '',
    ...(review ? { review } : {}),
    render: { cycle: render.cycle, done_at: Date.now(), ...keep(render) },
  };
}

// A still ad's product check: ship it, or redraw it with a prompt that fixes
// the product. A check that does not come back ships the still as it is.
async function checkStill(creative, ctx) {
  const render = { ...(creative.render || {}) };
  let result;
  try {
    result = await reviewStill(ctx.client, creative, ctx);
  } catch {
    ctx.notes.push(`${creative.title}: the product check did not come back — shipped as drawn`);
    return shipStill(creative, render);
  }
  const take = Number(render.frame_takes) || 1;
  const review = [...reviewsOf(creative), reviewEntry('still', take, result, { image: creative.image_url })].slice(-12);

  if (result.verdict === 'reshoot' && (await reserveExtra(ctx, creative, `frame${take + 1}`))) {
    ctx.notes.push(`${creative.title}: redrawn (${result.score}/10) — ${result.issues[0] || result.note}`);
    const redraw = {
      ...creative,
      image_prompt: result.frame_prompt,
      review,
      render: { ...render, prev_frame: creative.image_url, tried: [] },
    };
    const started = await startStage(redraw, ctx, 'keyframe', creative.image_model);
    if (started.status !== 'failed') {
      return { image_prompt: result.frame_prompt, review, ...started, stage_label: 'Redrawing the product' };
    }
  }
  if (result.issues.length && take >= MAX_FRAME_TAKES) {
    ctx.notes.push(`${creative.title}: shipped after ${take} takes — ${result.issues[0]}`);
  }
  return shipStill(creative, render, review);
}

// Step 5: watch the take, ship it or film it once more.
async function directFilm(creative, ctx) {
  const render = { ...(creative.render || {}) };
  let grabs = [];
  try {
    grabs = await grabFrames(creative.video_url);
  } catch {
    grabs = [];
  }
  if (!grabs.length) return shipFilm(creative, render);

  let result;
  try {
    result = await reviewFilm(ctx.client, creative, ctx, grabs);
  } catch {
    return shipFilm(creative, render);
  }
  const take = Number(render.film_takes) || 1;
  const review = [...reviewsOf(creative), reviewEntry('film', take, result, { image: creative.image_url, video: creative.video_url })].slice(-12);

  if (result.verdict === 'retake' && (await reserveExtra(ctx, creative, `film${take + 1}`))) {
    const tried = [render.model].filter(Boolean);
    const model = result.switch_model ? nextVideoModel(render.model, tried) || render.model : render.model;
    ctx.notes.push(`${creative.title}: Opus called a retake (${result.score}/10) — ${result.issues[0] || result.note}`);
    const retake = {
      ...creative,
      review,
      render: {
        ...render,
        prev_video: creative.video_url,
        final_motion: result.motion_prompt || render.final_motion,
        final_model: model,
        tried: [],
      },
    };
    const started = await startStage(retake, ctx, 'motion', model);
    if (started.status !== 'failed') return { review, ...started, stage_label: `Retake on ${ctx.label(model)}` };
  }

  return { review, ...shipFilm(creative, render) };
}

// A re-shoot or retake that could not render falls back to what it replaced.
function fallBack(creative, patch) {
  const render = creative.render || {};
  if (patch?.status !== 'failed') return patch;
  if (render.prev_video && creative.kind === 'video') {
    return { ...shipFilm({ ...creative, video_url: render.prev_video }, render), error_message: '' };
  }
  if (render.prev_frame && render.stage === 'keyframe' && creative.kind !== 'video') {
    // A redraw that would not render: the still it replaced ships.
    return { ...shipStill(creative, render), image_url: render.prev_frame };
  }
  if (render.prev_frame && render.stage === 'keyframe') {
    return {
      status: 'keyframe',
      stage_label: 'Opus is reviewing the frame',
      image_url: render.prev_frame,
      error_message: '',
      render: { ...render, ...(patch.render || {}), stage: 'frame_review', req: null, frame_takes: MAX_FRAME_TAKES },
    };
  }
  return patch;
}

async function retryStage(creative, ctx, error) {
  const render = creative.render || {};
  const tried = [...(Array.isArray(render.tried) ? render.tried : []), render.model].filter(Boolean);
  // A failed reshoot or retake never hands off to another model: the take the
  // director already has is kept instead (see fallBack).
  const kept = render.stage === 'keyframe' ? render.prev_frame : render.prev_video;
  const next = kept
    ? ''
    : render.stage === 'keyframe'
      ? nextImageModel(render.model, tried)
      : nextVideoModel(render.model, tried);
  ctx.notes.push(
    `${creative.title}: ${ctx.label(render.model)} failed (${String(error.message || 'error').slice(0, 80)})${
      next ? ` — handing to ${ctx.label(next)}` : ''
    }`
  );
  if (!next) {
    return {
      status: 'failed',
      stage_label: 'Did not render',
      error_message: String(error.message || 'That ad did not render.').slice(0, 240),
      render: { ...render, req: null, tried },
    };
  }
  return startStage(creative, ctx, render.stage, next, tried);
}

// Moves one ad as far as it can go this tick. Returns the fields to save, or
// null when nothing changed.
export async function advanceCreative(creative, shared) {
  // Every stage of this ad sees its own product, and only that one.
  const ctx = withProduct(shared, creative);
  const patch = await advance(creative, ctx);
  const kept = fallBack(creative, patch);
  if (kept !== patch) {
    // The extra take did not come back: give its credits back.
    const render = creative.render || {};
    const tag = render.stage === 'keyframe'
      ? `frame${(Number(render.frame_takes) || 1) + 1}`
      : `film${(Number(render.film_takes) || 1) + 1}`;
    await refundKey(ctx.client.entities, `${jobKey(creative, Number(render.cycle) || 0)}:${tag}`).catch(() => 0);
  }
  return kept;
}

// Opus reviews are the slow part of a tick: a few at a time, and only with
// enough time left to finish.
function mayReview(ctx) {
  if (ctx.deadline - Date.now() < REVIEW_MIN_MS) return false;
  if (ctx.reviewSlots <= 0) return false;
  ctx.reviewSlots -= 1;
  return true;
}

// The queued ads of the same concept set as this one, this one first, claimed
// for one director session so no other ad of the tick starts them on their own.
function gatherSet(creative, ctx) {
  const key = setKey(creative);
  const cap = GROUP_MAX[creative.kind === 'video' ? 'video' : 'image'] || 1;
  const set = [creative];
  for (const row of ctx.rows.values()) {
    if (set.length >= cap) break;
    if (row.id === creative.id || row.status !== 'queued' || ctx.claimed.has(row.id) || row.render?.agent?.session_id) continue;
    if (setKey(row) === key) set.push(row);
  }
  for (const row of set) ctx.claimed.add(row.id);
  return set;
}

// An ad built in another ad's session waits on it: the lead's session delivers
// it. If the lead left (re-rendered, deleted) or never handed it over, it goes
// back in the queue, on the same cycle (its credits are already reserved).
function waitOnLead(creative, ctx) {
  const render = creative.render || {};
  const lead = ctx.rows.get(render.agent.lead_id);
  if (lead && lead.render?.agent?.session_id === render.agent.session_id && ACTIVE.includes(lead.status)) return null;
  return {
    status: 'queued',
    stage_label: 'In the queue',
    error_message: '',
    render: { cycle: render.cycle, from_still: Boolean(render.from_still), ...keep(render) },
  };
}

async function advance(creative, ctx) {
  const render = creative.render || {};

  // The director builds the ads in its own sandbox (studioAgent.ts), a concept
  // set per session; the scripted pipeline below only runs when it is not connected.
  if (render.agent?.lead_id) return waitOnLead(creative, ctx);
  if (render.agent?.session_id) return followAgent(creative, ctx);
  if (creative.status === 'queued' && ctx.agent) {
    if (ctx.claimed.has(creative.id)) return null;
    if (ctx.agentSlots <= 0) return null;
    ctx.agentSlots -= 1;
    const set = gatherSet(creative, ctx);
    try {
      return await startAgent(set, ctx);
    } catch (error) {
      for (const row of set) ctx.claimed.delete(row.id);
      ctx.agent = false;
      ctx.notes.push(`The director could not start (${String(error.message || error).slice(0, 100)}) — rendering on the pipeline`);
    }
  }

  // Every new video is storyboarded (studioFilm.ts). Animating a finished
  // still, and ads already filming the single-shot way, keep this path.
  const animatesStill = Boolean(render.from_still && creative.image_url);
  if (creative.kind === 'video' && (render.film || (creative.status === 'queued' && !animatesStill))) {
    return advanceFilm(creative, ctx);
  }

  if (creative.status === 'queued') {
    if (creative.kind === 'video' && render.from_still && creative.image_url) {
      if (ctx.review) {
        // Animating a finished still: nothing to re-shoot, but the motion is
        // still written for the frame that is there.
        return {
          status: 'keyframe',
          stage_label: 'Opus is reviewing the frame',
          render: { ...render, stage: 'frame_review', req: null, frame_takes: MAX_FRAME_TAKES },
        };
      }
      return startStage(creative, ctx, 'motion', creative.video_model);
    }
    return startStage(creative, ctx, 'keyframe', creative.image_model);
  }

  if (render.stage === 'still_review') return mayReview(ctx) ? checkStill(creative, ctx) : null;
  if (render.stage === 'frame_review') return mayReview(ctx) ? directFrame(creative, ctx) : null;
  if (render.stage === 'film_review') return mayReview(ctx) ? directFilm(creative, ctx) : null;

  if (!render.req) {
    // A stage with nothing in flight lost its request: start that stage again.
    const stage = creative.status === 'motion' ? 'motion' : 'keyframe';
    const model = stage === 'motion' ? render.final_model || creative.video_model : creative.image_model;
    return startStage(creative, ctx, stage, model, render.tried || []);
  }

  let polled;
  try {
    polled = await falStatus(render.req);
  } catch (error) {
    return retryStage(creative, ctx, error);
  }

  if (!polled.done) return null;
  if (!polled.url) return retryStage(creative, ctx, new Error('came back empty'));
  return finishStage(creative, ctx, polled);
}

// --- One tick over a campaign -------------------------------------------------------

const REVIEWS_PER_TICK = 6;

export async function tickCampaign({ client, db, campaign, deadline, labels, unlimited = false }) {
  const products = await loadProducts(db, campaignProductIds(campaign));
  const product = products[0] || null;
  const brand = campaign.brand_id ? await db.Brand.get(campaign.brand_id).catch(() => null) : null;

  const all = listOf(await db.AdCreative.filter({ campaign_id: campaign.id }, { sort: 'slot', limit: 500 }));
  const creatorIds = [...new Set(all.map((row) => row.creator_id).filter(Boolean))];
  const creatorRows = creatorIds.length
    ? listOf(await db.Creator.filter({ id: { $in: creatorIds } }, { limit: 50 }))
    : [];

  const ctx = {
    client,
    campaign,
    product,
    products,
    brand,
    creators: new Map(creatorRows.map((row) => [row.id, row])),
    label: (key) => labels[key] || key || 'the bench',
    notes: [],
    deadline,
    unlimited,
    review: campaign.video_review !== false,
    reviewSlots: REVIEWS_PER_TICK,
    quality: campaign.quality || 'pro',
    mayReview: () => mayReview(ctx),
    agent: agentReady(),
    // A session builds a whole concept set: count sessions, not ads.
    agentSlots:
      MAX_AGENT_SESSIONS -
      new Set(all.filter((row) => ACTIVE.includes(row.status) && row.render?.agent?.session_id).map((row) => row.render.agent.session_id)).size,
    rows: new Map(all.map((row) => [row.id, row])),
    claimed: new Set(),
  };

  const inFlight = all.filter((row) => row.status === 'keyframe' || row.status === 'motion');
  const waiting = all.filter((row) => row.status === 'queued');
  const room = Math.max(0, MAX_IN_FLIGHT - inFlight.length);
  // Ads waiting on the director go first, while the tick has time for them.
  const reviewing = (row) => ['still_review', 'frame_review', 'film_review', ...DIRECTOR_STAGES].includes(row.render?.stage);
  const work = [...inFlight.filter(reviewing), ...inFlight.filter((row) => !reviewing(row)), ...waiting.slice(0, room)];

  const changed = new Map();
  const failed = [];

  // Everything is worked on together, in small waves, until time runs out.
  const WAVE = 12;
  for (let i = 0; i < work.length; i += WAVE) {
    if (deadline - Date.now() < 6000) break;
    const wave = work.slice(i, i + WAVE);
    await Promise.all(
      wave.map(async (creative) => {
        try {
          const result = await advanceCreative(creative, ctx);
          if (!result) return;
          // A director session reports for the rest of its set too.
          const { _siblings: siblings = [], ...patch } = result;
          const saved = await db.AdCreative.update(creative.id, patch);
          changed.set(creative.id, saved || { ...creative, ...patch });
          if (patch.status === 'failed') failed.push({ ...creative, ...patch });
          await Promise.all(
            siblings.map(async ({ id, patch: theirs }) => {
              const row = changed.get(id) || ctx.rows.get(id);
              if (!row) return;
              let kept;
              try {
                kept = await db.AdCreative.update(id, theirs);
              } catch {
                return; // Left as it was: it catches up on a later tick.
              }
              changed.set(id, kept || { ...row, ...theirs });
              if (theirs.status === 'failed') failed.push({ ...row, ...theirs });
            })
          );
        } catch (error) {
          ctx.notes.push(`${creative.title}: ${String(error.message || 'error').slice(0, 120)}`);
        }
      })
    );
  }

  let refunded = 0;
  for (const creative of failed) {
    refunded += await refundFor(db, creative).catch(() => 0);
  }

  const rows = all.map((row) => changed.get(row.id) || row);
  const counts = rows.reduce(
    (acc, row) => {
      acc[row.status] = (acc[row.status] || 0) + 1;
      return acc;
    },
    {}
  );
  const active = ACTIVE.reduce((sum, key) => sum + (counts[key] || 0), 0);
  const cost = round(rows.reduce((sum, row) => sum + (Number(row.cost_usd) || 0), 0));

  let log = campaign.log;
  for (const row of changed.values()) {
    if (row.status === 'ready') {
      const agent = row.render?.agent;
      log = logLine(
        { log },
        agent
          ? `${row.title} is ready — built by the director${agent.outcome?.result === 'satisfied' ? ', passed review' : ''}`
          : `${row.title} is ready — ${row.kind === 'video' ? 'filmed' : 'framed'} on ${(row.used_models || []).map(ctx.label).join(' → ')}`,
        'ready'
      );
    }
    if (row.status === 'failed') {
      log = logLine({ log }, `${row.title} could not be rendered${refunded ? '; its credits were refunded' : ''}`, 'error');
    }
  }
  for (const note of ctx.notes.slice(0, 6)) log = logLine({ log }, note, 'route');

  const cover =
    campaign.cover_url ||
    rows.find((row) => row.status === 'ready' && row.image_url)?.image_url ||
    '';

  const status =
    campaign.status === 'rendering' && active === 0
      ? 'complete'
      : campaign.status;
  if (status === 'complete' && campaign.status !== 'complete') {
    log = logLine({ log }, `Batch complete: ${counts.ready || 0} ads ready${counts.failed ? `, ${counts.failed} failed` : ''}.`, 'done');
  }

  const updated = await db.AdCampaign.update(campaign.id, {
    ready_count: counts.ready || 0,
    failed_count: counts.failed || 0,
    cost_usd: cost,
    cover_url: cover,
    status,
    log,
    tick_lock_at: 0,
  });

  return { campaign: updated || { ...campaign, status, log }, creatives: rows, active, counts };
}
