// The Ad Studio renderer. Each ad is a small state machine —
//   queued → keyframe (image model) → motion (video model, videos only) → ready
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
import { getBalance } from './credits.ts';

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

export async function refundFor(db, creative) {
  const cycle = Number(creative.render?.cycle) || 0;
  if (!cycle) return 0;
  const key = jobKey(creative, cycle);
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
  const refs = frameRefs({ creative, product: ctx.product, creator });
  const prompt = framePrompt({ creative, product: ctx.product, brand: ctx.brand, creator, refs });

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
  const prompt = motionPrompt({ creative, product: ctx.product });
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
    const stored = await storeFile(ctx.client, polled.url, `${creative.id}-frame`, 'png');
    const next = { ...creative, image_url: stored, cost_usd: cost, used_models: used };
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
    const started = await startStage(next, ctx, 'motion', creative.video_model);
    return { image_url: stored, cost_usd: cost, used_models: used, ...started };
  }

  const stored = await storeFile(ctx.client, polled.url, `${creative.id}-film`, 'mp4');
  return {
    status: 'ready',
    stage_label: 'Ready',
    video_url: stored,
    cost_usd: cost,
    used_models: used,
    render: { cycle: render.cycle, done_at: Date.now(), from_still: render.from_still, ...keep(render) },
  };
}

async function retryStage(creative, ctx, error) {
  const render = creative.render || {};
  const tried = [...(Array.isArray(render.tried) ? render.tried : []), render.model].filter(Boolean);
  const next =
    render.stage === 'keyframe' ? nextImageModel(render.model, tried) : nextVideoModel(render.model, tried);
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
export async function advanceCreative(creative, ctx) {
  const render = creative.render || {};

  if (creative.status === 'queued') {
    if (creative.kind === 'video' && render.from_still && creative.image_url) {
      return startStage(creative, ctx, 'motion', creative.video_model);
    }
    return startStage(creative, ctx, 'keyframe', creative.image_model);
  }

  if (!render.req) {
    // A stage with nothing in flight lost its request: start that stage again.
    const stage = creative.status === 'motion' ? 'motion' : 'keyframe';
    const model = stage === 'motion' ? creative.video_model : creative.image_model;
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

export async function tickCampaign({ client, db, campaign, deadline, labels }) {
  const product = campaign.product_id ? await db.Product.get(campaign.product_id).catch(() => null) : null;
  const brand = campaign.brand_id ? await db.Brand.get(campaign.brand_id).catch(() => null) : null;

  const all = listOf(await db.AdCreative.filter({ campaign_id: campaign.id }, { sort: 'slot', limit: 500 }));
  const creatorIds = [...new Set(all.map((row) => row.creator_id).filter(Boolean))];
  const creatorRows = creatorIds.length
    ? listOf(await db.Creator.filter({ id: { $in: creatorIds } }, { limit: 50 }))
    : [];

  const ctx = {
    client,
    product,
    brand,
    creators: new Map(creatorRows.map((row) => [row.id, row])),
    label: (key) => labels[key] || key || 'the bench',
    notes: [],
  };

  const inFlight = all.filter((row) => row.status === 'keyframe' || row.status === 'motion');
  const waiting = all.filter((row) => row.status === 'queued');
  const room = Math.max(0, MAX_IN_FLIGHT - inFlight.length);
  const work = [...inFlight, ...waiting.slice(0, room)];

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
          const patch = await advanceCreative(creative, ctx);
          if (!patch) return;
          const saved = await db.AdCreative.update(creative.id, patch);
          changed.set(creative.id, saved || { ...creative, ...patch });
          if (patch.status === 'failed') failed.push({ ...creative, ...patch });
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
      log = logLine({ log }, `${row.title} is ready — ${row.kind === 'video' ? 'filmed' : 'framed'} on ${(row.used_models || []).map(ctx.label).join(' → ')}`, 'ready');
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
