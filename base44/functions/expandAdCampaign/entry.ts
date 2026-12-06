import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  ADS_SCHEMA,
  BATCH,
  PLATFORM_ASPECTS,
  batchPrompt,
  direct,
  normaliseAd,
  remixPrompt,
} from '../../shared/studioDirector.ts';
import { ASPECTS, PLATFORMS, creativeCost, modelLabels, pickVideoModel, videoFitsAspect } from '../../shared/studioModels.ts';
import { logLine, queueCreatives } from '../../shared/studioRender.ts';
import { isUnlimited } from '../../shared/credits.ts';
import { agentReady } from '../../shared/studioAgent.ts';
import { campaignProductIds, loadProducts } from '../../shared/studioProducts.ts';

const listOf = (res) => (Array.isArray(res) ? res : res?.items || []);
const REMIX_SLOT = 1000;

// A slot the director skipped still becomes an ad, written from its concept.
function fromConcept(slot, campaign) {
  const concept = (campaign.concepts || [])[slot.concept_index] || {};
  return {
    slot: slot.slot,
    title: concept.name,
    headline: concept.hook,
    primary_text: concept.angle,
    cta: campaign.brief?.cta || 'Shop now',
    overlay_lines: slot.kind === 'image' && concept.hook ? [concept.hook] : [],
    image_prompt: concept.visual_world,
    motion_prompt: slot.kind === 'video' ? 'A slow cinematic push-in that ends on the product.' : '',
    image_model: '',
    video_model: '',
    model_reason: 'Routed by the studio from the concept.',
  };
}

// Step two: the director writes the ads, one batch of slots per call. The
// browser runs a few of these side by side, each on its own range of slots, so
// even a hundred-ad campaign is written in a minute or two. Also writes
// variations of a winning ad, or an animation of a finished still.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401 });

    const client = base44.asServiceRole;
    const db = client.entities;
    const labels = modelLabels();

    const campaign = await db.AdCampaign.get(String(data.campaign_id || '')).catch(() => null);
    if (!campaign || campaign.created_by_id !== user.id) {
      return Response.json({ error: 'Campaign not found.' }, { status: 404 });
    }

    const products = await loadProducts(db, campaignProductIds(campaign));
    const product = products[0] || null;
    const brand = campaign.brand_id ? await db.Brand.get(campaign.brand_id).catch(() => null) : null;
    const creatorIds = Array.isArray(campaign.creator_ids) ? campaign.creator_ids : [];
    const creators = creatorIds.length
      ? listOf(await db.Creator.filter({ id: { $in: creatorIds } }, { limit: 8 }))
      : [];
    const ctx = { campaign, product, products, brand, creators };

    // --- Remix: variations of one ad, or an animation of a still -------------
    if (data.remix_of) {
      const parent = await db.AdCreative.get(String(data.remix_of)).catch(() => null);
      if (!parent || parent.campaign_id !== campaign.id) {
        return Response.json({ error: 'That ad is not in this campaign.' }, { status: 404 });
      }
      // Resize: the same ad rebuilt for other formats, its finished frame
      // passed along as a reference so every size looks like one campaign.
      if (data.mode === 'formats') {
        const wanted = (Array.isArray(data.aspects) ? data.aspects : ASPECTS)
          .map(String)
          .filter((aspect) => ASPECTS.includes(aspect) && aspect !== parent.aspect_ratio);
        const have = new Set(
          listOf(await db.AdCreative.filter({ campaign_id: campaign.id, parent_id: parent.id }, { limit: 100 }))
            .filter((row) => row.render?.resize_of === parent.id || row.title?.startsWith(`${parent.title} · `))
            .map((row) => row.aspect_ratio)
        );
        const aspects = wanted.filter((aspect) => !have.has(aspect));
        if (!aspects.length) {
          return Response.json({ error: 'This ad already exists in every format you picked.' }, { status: 400 });
        }
        const places = [...(Array.isArray(campaign.platforms) ? campaign.platforms : []), ...PLATFORMS];
        const placeFor = (aspect) =>
          (PLATFORM_ASPECTS[parent.platform] || []).includes(aspect)
            ? parent.platform
            : places.find((place) => (PLATFORM_ASPECTS[place] || []).includes(aspect)) || parent.platform;
        const ref = /^https?:/.test(String(parent.image_url || '')) ? parent.image_url : '';

        const rows = aspects.map((aspect) => {
          let video_model = parent.video_model || '';
          if (parent.kind === 'video' && !parent.spoken_line && !videoFitsAspect(video_model, aspect)) {
            video_model = pickVideoModel({ direction: parent.direction, speaks: false, quality: campaign.quality, aspect });
          }
          const row = {
            campaign_id: campaign.id,
            slot: -1,
            parent_id: parent.id,
            product_id: parent.product_id || '',
            kind: parent.kind,
            concept_index: parent.concept_index,
            concept_name: parent.concept_name,
            direction: parent.direction,
            aspect_ratio: aspect,
            platform: placeFor(aspect),
            title: `${parent.title} · ${aspect}`,
            headline: parent.headline,
            primary_text: parent.primary_text,
            cta: parent.cta,
            overlay_lines: parent.overlay_lines || [],
            image_prompt: parent.image_prompt,
            motion_prompt: parent.motion_prompt || '',
            spoken_line: parent.spoken_line || '',
            duration_s: parent.duration_s || 0,
            creator_id: parent.creator_id || '',
            image_model: parent.image_model,
            video_model,
            model_reason: parent.model_reason || '',
            status: 'planned',
            stage_label: 'Planned',
            favorite: false,
            render: { resize_of: parent.id, ...(ref ? { reframe_from: ref } : {}) },
          };
          return { ...row, credits: creativeCost(row, agentReady(), campaign.quality).credits, cost_usd: 0 };
        });

        const created = listOf(await base44.entities.AdCreative.bulkCreate(rows));
        const queued = await queueCreatives({ client, db, unlimited: isUnlimited(user), creatives: created });
        const fresh = await db.AdCampaign.get(campaign.id).catch(() => campaign);
        const log = logLine(fresh, `Resizing “${parent.title}” to ${aspects.join(', ')}.`, 'remix');
        const updated = await db.AdCampaign.update(campaign.id, {
          status: queued.queued > 0 ? 'rendering' : fresh.status,
          log: queued.short ? logLine({ log }, `Not enough credits for ${queued.short} of them — they wait as planned.`, 'warn') : log,
          credits_spent: (Number(fresh.credits_spent) || 0) + queued.spent,
        });
        return Response.json({ campaign: updated, creatives: created, queued });
      }

      const mode = data.mode === 'animate' ? 'animate' : 'variations';
      if (mode === 'animate' && !parent.image_url) {
        return Response.json({ error: 'Render the still first, then animate it.' }, { status: 400 });
      }
      const count = mode === 'animate' ? 1 : Math.max(1, Math.min(8, Math.round(Number(data.count) || 4)));
      const kind = mode === 'animate' ? 'video' : parent.kind;
      const slots = Array.from({ length: count }, (_, i) => ({
        slot: REMIX_SLOT + i,
        kind,
        aspect: parent.aspect_ratio,
        platform: parent.platform,
        concept_index: Number(parent.concept_index) || 0,
        // A variation sells what its parent sells.
        product_id: parent.product_id || '',
      }));

      let ads = [];
      try {
        const result = await direct(client, {
          prompt: remixPrompt(ctx, parent, slots, mode),
          schema: ADS_SCHEMA,
        });
        ads = Array.isArray(result.out?.ads) ? result.out.ads : [];
      } catch (error) {
        ads = [];
      }

      const rows = slots.map((slot, i) => {
        const raw = ads.find((ad) => Number(ad?.slot) === slot.slot) || ads[i] || { ...parent, slot: slot.slot };
        const ad = normaliseAd(raw, slot, ctx);
        const row = { ...ad, slot: -1, parent_id: parent.id };
        if (mode === 'animate') {
          row.image_url = parent.image_url;
          row.image_prompt = parent.image_prompt;
          row.image_model = parent.image_model;
          row.creator_id = parent.creator_id;
          row.title = `${parent.title} · in motion`;
          row.render = { from_still: true };
        }
        return { ...row, credits: creativeCost(row, agentReady(), campaign.quality).credits };
      });

      const created = listOf(await base44.entities.AdCreative.bulkCreate(rows));
      const queued = await queueCreatives({ client, db, unlimited: isUnlimited(user), creatives: created });

      const fresh = await db.AdCampaign.get(campaign.id).catch(() => campaign);
      const log = logLine(
        fresh,
        mode === 'animate'
          ? `Animating “${parent.title}” on ${labels[rows[0].video_model] || rows[0].video_model}.`
          : `Opus wrote ${rows.length} variations of “${parent.title}”.`,
        'remix'
      );
      const updated = await db.AdCampaign.update(campaign.id, {
        status: queued.queued > 0 ? 'rendering' : fresh.status,
        log: queued.short ? logLine({ log }, `Not enough credits for ${queued.short} of them — they wait as planned.`, 'warn') : log,
        credits_spent: (Number(fresh.credits_spent) || 0) + queued.spent,
      });

      return Response.json({ campaign: updated, creatives: created, queued });
    }

    // --- Batch of slots ----------------------------------------------------
    const slots = Array.isArray(campaign.slots) ? campaign.slots : [];
    const start = Math.max(0, Math.round(Number(data.start) || 0));
    const size = Math.max(1, Math.min(BATCH, Math.round(Number(data.size) || BATCH)));
    const range = slots.slice(start, start + size);
    if (range.length === 0) return Response.json({ campaign, creatives: [] });

    const existing = listOf(
      await db.AdCreative.filter(
        { campaign_id: campaign.id, slot: { $in: range.map((slot) => slot.slot) } },
        { limit: 50 }
      )
    );
    const written = new Set(existing.map((row) => row.slot));
    const todo = range.filter((slot) => !written.has(slot.slot));
    if (todo.length === 0) {
      // Another batch may have landed last without seeing the plan complete:
      // close the planning step here so the campaign never stalls in it.
      const all = listOf(await db.AdCreative.filter({ campaign_id: campaign.id }, { limit: 500 }));
      const plannedCount = all.filter((row) => Number(row.slot) >= 0).length;
      if (campaign.status === 'planning' && plannedCount >= (Number(campaign.target_count) || slots.length)) {
        const anyQueued = all.some((row) => ['queued', 'keyframe', 'motion', 'ready'].includes(row.status));
        const updated = await db.AdCampaign.update(campaign.id, {
          planned_count: plannedCount,
          status: campaign.autopilot && anyQueued ? 'rendering' : 'planned',
          log: logLine(campaign, 'Every ad is written.', 'plan'),
        });
        return Response.json({ campaign: updated, creatives: [] });
      }
      return Response.json({ campaign, creatives: [] });
    }

    let ads = [];
    try {
      const result = await direct(client, { prompt: batchPrompt(ctx, todo), schema: ADS_SCHEMA });
      ads = Array.isArray(result.out?.ads) ? result.out.ads : [];
    } catch (error) {
      ads = [];
    }

    const rows = todo.map((slot, i) => {
      const raw =
        ads.find((ad) => Number(ad?.slot) === slot.slot) ||
        (ads.length === todo.length ? ads[i] : null) ||
        fromConcept(slot, campaign);
      return normaliseAd(raw, slot, ctx);
    });

    const created = listOf(await base44.entities.AdCreative.bulkCreate(rows));

    let queued = { queued: 0, short: 0, spent: 0 };
    if (campaign.autopilot) {
      queued = await queueCreatives({ client, db, unlimited: isUnlimited(user), creatives: created });
    }

    // Re-read before writing: other batches are landing at the same time.
    const fresh = await db.AdCampaign.get(campaign.id).catch(() => campaign);
    const all = listOf(await db.AdCreative.filter({ campaign_id: campaign.id }, { limit: 500 }));
    const plannedCount = all.filter((row) => Number(row.slot) >= 0).length;
    const done = plannedCount >= (Number(fresh.target_count) || slots.length);

    const routing = rows.reduce((acc, row) => {
      const key = row.kind === 'video' ? `${labels[row.image_model]} → ${labels[row.video_model]}` : labels[row.image_model];
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    let log = logLine(
      fresh,
      `Wrote ads ${start + 1}–${start + todo.length}: ${Object.entries(routing)
        .map(([key, n]) => `${n}× ${key}`)
        .join(', ')}`,
      'write'
    );
    if (queued.short) log = logLine({ log }, `Out of credits: ${queued.short} ads wait as planned.`, 'warn');
    if (done && fresh.status === 'planning') {
      log = logLine(
        { log },
        campaign.autopilot ? 'Every ad is written and rendering.' : 'Every ad is written. Review the board, then render.',
        'plan'
      );
    }

    const updated = await db.AdCampaign.update(campaign.id, {
      planned_count: plannedCount,
      status:
        done && fresh.status === 'planning'
          ? campaign.autopilot
            ? 'rendering'
            : 'planned'
          : queued.queued > 0 && fresh.status !== 'planning'
            ? 'rendering'
            : fresh.status,
      credits_spent: (Number(fresh.credits_spent) || 0) + queued.spent,
      log,
    });

    return Response.json({ campaign: updated, creatives: created, queued });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
