import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  DIRECTOR_MODEL,
  MAX_ADS,
  allowedDirections,
  assignProducts,
  buildSlots,
  conceptTarget,
  direct,
  normaliseBrief,
  normaliseStrategy,
  strategyPrompt,
  strategySchema,
} from '../../shared/studioDirector.ts';
import { ASPECTS, DIRECTIONS, PLATFORMS, imageModel, videoModel } from '../../shared/studioModels.ts';
import { logLine } from '../../shared/studioRender.ts';
import { kitGaps } from '../../shared/brandKit.ts';
import { MAX_PRODUCTS, loadProducts } from '../../shared/studioProducts.ts';
import { campaignTemplates, templatesOf } from '../../shared/brandTemplates.ts';

const OBJECTIVES = ['conversions', 'awareness', 'traffic', 'app_installs', 'leads', 'retargeting'];
const listOf = (res) => (Array.isArray(res) ? res : res?.items || []);
const strings = (value, allowed, max = 12) =>
  (Array.isArray(value) ? value : [])
    .map((item) => String(item || '').trim())
    .filter((item) => item && (!allowed || allowed.includes(item)))
    .slice(0, max);

// When the director is unreachable the campaign still gets concepts: one per
// allowed direction, built from the brief's own messages.
// With several products each concept takes one in turn, and its message comes
// from that product alone.
function fallbackConcepts(campaign, products, total) {
  const directions = allowedDirections(campaign);
  const count = conceptTarget(total, products.length);
  const concepts = Array.from({ length: count }, (_, index) => {
    const product = products.length ? products[index % products.length] : null;
    const messages = [
      ...(products.length > 1 ? [] : campaign.brief?.key_messages || []),
      ...(product?.brief?.benefits || []),
    ].filter(Boolean);
    const direction = directions[index % directions.length];
    const message = messages[Math.floor(index / Math.max(1, products.length)) % Math.max(1, messages.length)] || product?.title || 'The product, at its best';
    return {
      index,
      name: `${DIRECTIONS[direction].label} ${index + 1}`,
      direction,
      angle: message,
      insight: campaign.brief?.audience || product?.brief?.audience || '',
      hook: message,
      visual_world: DIRECTIONS[direction].hint,
      creator_id: '',
      product_id: product?.id || '',
      why: '',
    };
  });
  return assignProducts(concepts, products.map((product) => product.id));
}

// Step one of a campaign: the brief goes in, the director's strategy, concepts
// and slot plan come out. The ads themselves are written next, in batches.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to start a campaign.' }, { status: 401 });

    const client = base44.asServiceRole;
    const db = client.entities;

    const imageCount = Math.max(0, Math.min(MAX_ADS, Math.round(Number(data.image_count) || 0)));
    const videoCount = Math.max(0, Math.min(MAX_ADS - imageCount, Math.round(Number(data.video_count) || 0)));
    const total = imageCount + videoCount;
    if (total < 1) {
      return Response.json({ error: 'Ask for at least one image or video ad.' }, { status: 400 });
    }

    // One product or a set: every ad will sell exactly one of these, and only these.
    const productIds = [
      ...new Set(
        [...(Array.isArray(data.product_ids) ? data.product_ids : []), data.product_id]
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      ),
    ];
    if (productIds.length > MAX_PRODUCTS) {
      return Response.json({ error: `Pick up to ${MAX_PRODUCTS} products for one campaign.` }, { status: 400 });
    }
    const products = await loadProducts(db, productIds);
    // Products imported before the fix were saved by the server rather than the
    // user, so those are accepted too.
    const owned = (row) => {
      const owner = String(row?.created_by_id || '');
      return owner === user.id || owner.startsWith('service_');
    };
    if (products.length !== productIds.length || !products.every(owned)) {
      return Response.json(
        { error: productIds.length > 1 ? 'One of those products is not available.' : 'That product is not available.' },
        { status: 404 }
      );
    }
    const product = products[0] || null;

    const brandId = String(data.brand_id || product?.brand_id || '');
    const brand = brandId ? await db.Brand.get(brandId).catch(() => null) : null;
    // Kits saved by the server (a website scan) count as the user's, like products.
    const brandOwner = String(brand?.created_by_id || '');
    const ownBrand = brand && (brandOwner === user.id || brandOwner.startsWith('service_')) ? brand : null;

    // Every ad is built from a brand kit: its logo, colours and typefaces.
    if (!ownBrand) {
      return Response.json(
        { error: 'Pick a brand kit so every ad uses your logo, colours and fonts.', code: 'brand_required' },
        { status: 400 }
      );
    }
    const gaps = kitGaps(ownBrand);
    if (gaps.length) {
      return Response.json(
        { error: `The ${ownBrand.name || 'brand'} kit still needs ${gaps.join(', ')}. Add it in Brand kits, then try again.`, code: 'brand_incomplete' },
        { status: 400 }
      );
    }

    const brief = normaliseBrief(data.brief || {});
    const briefText = String(data.brief_text || '').slice(0, 20000);
    if (!product && !brief.product && !briefText.trim()) {
      return Response.json({ error: 'Add a product or a brief so the director knows what to sell.' }, { status: 400 });
    }

    const creatorIds = strings(data.creator_ids, null, 8);
    const creators = creatorIds.length
      ? listOf(await db.Creator.filter({ id: { $in: creatorIds } }, { limit: 8 }))
      : [];

    const campaign = await base44.entities.AdCampaign.create({
      name: String(data.name || brief.campaign_name || (products.length > 1 ? `${product.title} + ${products.length - 1} more` : product?.title) || 'Untitled campaign').slice(0, 80),
      status: 'planning',
      objective: OBJECTIVES.includes(data.objective) ? data.objective : 'conversions',
      brief_text: briefText,
      brief_files: strings(data.brief_files, null, 5),
      brief,
      product_id: product?.id || '',
      product_ids: products.map((item) => item.id),
      brand_id: ownBrand?.id || '',
      image_count: imageCount,
      video_count: videoCount,
      aspect_ratios: strings(data.aspect_ratios, ASPECTS, ASPECTS.length).length ? strings(data.aspect_ratios, ASPECTS, ASPECTS.length) : ['9:16'],
      platforms: strings(data.platforms, PLATFORMS, PLATFORMS.length).length ? strings(data.platforms, PLATFORMS, PLATFORMS.length) : ['Meta', 'TikTok'],
      directions: strings(data.directions, Object.keys(DIRECTIONS), 13),
      template_mode: data.template_mode === 'off' ? 'off' : 'auto',
      template_ids: strings(data.template_ids, templatesOf(ownBrand).map((template) => template.id), 40),
      creator_ids: creators.map((creator) => creator.id),
      image_model: imageModel(data.image_model) ? data.image_model : 'auto',
      video_model: videoModel(data.video_model) ? data.video_model : 'auto',
      quality: ['draft', 'pro', 'cinematic'].includes(data.quality) ? data.quality : 'pro',
      autopilot: Boolean(data.autopilot),
      video_review: data.video_review !== false,
      cast_mode: data.cast_mode === 'always' && creators.length ? 'always' : 'director',
      target_count: total,
      planned_count: 0,
      ready_count: 0,
      failed_count: 0,
      credits_spent: 0,
      cost_usd: 0,
      log: [
        {
          at: new Date().toISOString(),
          text: `Brief received: ${imageCount} image and ${videoCount} video ads. Opus is reading it.`,
          kind: 'start',
        },
      ],
    });

    // The brand's own ad templates the stills may be built on (read ones only).
    const templates = campaignTemplates(campaign, ownBrand).filter((template) => template.spec?.layout);
    const ctx = { campaign, product, products, brand: ownBrand, creators, templates };
    const templateIds = templates.map((template) => template.id);
    const ids = products.map((item) => item.id);

    let strategy = { campaign_name: '', strategy: {}, concepts: [] };
    let usedModel = DIRECTOR_MODEL;
    try {
      const directions = allowedDirections(campaign);
      const result = await direct(client, {
        prompt: strategyPrompt(ctx),
        schema: strategySchema(directions, ids, templateIds),
        // The brand's own photography shows the planner its world: the places,
        // light and palette every scene is set in.
        fileUrls: [
          ...(campaign.brief_files || []).slice(0, 3),
          ...(Array.isArray(ownBrand?.images) ? ownBrand.images : [])
            .filter((image) => image?.kind !== 'logo' && image?.kind !== 'icon')
            .map((image) => String(image?.url || ''))
            .filter((url) => /^https:\/\/.+\.(png|jpe?g|webp)(\?|$)/i.test(url))
            .slice(0, 4),
        ],
      });
      usedModel = result.model;
      strategy = normaliseStrategy(result.out, campaign, ids, templateIds);
    } catch (error) {
      strategy = { campaign_name: '', strategy: {}, concepts: [] };
    }

    let log = campaign.log;
    if (strategy.concepts.length === 0) {
      strategy.concepts = fallbackConcepts(campaign, products, total);
      log = logLine({ log }, 'The director was unavailable, so concepts were laid out from the brief directly.', 'warn');
    } else {
      log = logLine(
        { log },
        `${usedModel === DIRECTOR_MODEL ? 'Opus' : 'The director'} wrote the strategy: “${strategy.strategy.big_idea || strategy.concepts[0].name}”`,
        'strategy'
      );
      log = logLine(
        { log },
        `${strategy.concepts.length} concepts: ${strategy.concepts.map((concept) => concept.name).join(' · ')}`,
        'strategy'
      );
      if (strategy.strategy.routing) log = logLine({ log }, strategy.strategy.routing, 'route');
    }

    const slots = buildSlots({
      imageCount,
      videoCount,
      aspects: campaign.aspect_ratios,
      platforms: campaign.platforms,
      concepts: strategy.concepts,
    });
    if (products.length > 1) {
      const per = products.map((item) => `${slots.filter((slot) => slot.product_id === item.id).length}× ${item.title || 'product'}`);
      log = logLine({ log }, `Products locked: every ad sells exactly one of the ${products.length} you picked — ${per.join(', ')}.`, 'plan');
    }
    log = logLine({ log }, `Slot plan laid out: ${slots.length} ads across ${campaign.aspect_ratios.join(', ')} and ${campaign.platforms.join(', ')}.`, 'plan');

    const updated = await db.AdCampaign.update(campaign.id, {
      name:
        String(data.name || '').trim() ||
        strategy.campaign_name ||
        campaign.name,
      strategy: strategy.strategy,
      concepts: strategy.concepts,
      slots,
      log,
    });

    return Response.json({ campaign: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}