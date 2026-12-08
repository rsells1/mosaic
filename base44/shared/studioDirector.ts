// The Ad Studio director. Opus reads the brief once and writes the campaign:
// the big idea, the audience insight and a handful of distinct concepts. Then
// it writes the ads themselves in small batches against a slot plan the server
// lays out (kind, aspect, platform, concept), so a batch of a hundred ads is
// spread evenly across every concept and placement instead of collapsing onto
// one idea. For every ad it also routes the job to the fal model that suits
// it, and says why. The server guards every pick against what the model can do.

import {
  ASPECTS,
  CTAS,
  DIRECTIONS,
  PLATFORMS,
  catalog,
  creativeCost,
  fitSeconds,
  imageModel,
  pickImageModel,
  pickVideoModel,
  videoModel,
} from './studioModels.ts';
import { agentReady } from './studioAgent.ts';
import { askOpus } from './opus.ts';
import { pictureLock, productName, productPhotos, productSheet } from './studioProducts.ts';
import { SCENE_RULE, scenePicture } from './studioScene.ts';
import { TEMPLATE_PLAN_RULE, templateFrameLine, templateSheet } from './brandTemplates.ts';

export const DIRECTOR_MODEL = 'claude_opus_5_5';

export const MAX_ADS = 200;
export const BATCH = 8;

const list = (value) =>
  Array.isArray(value) ? value.map((item) => String(item || '').trim()).filter(Boolean) : [];

const clip = (value, chars) =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, chars);

export function parseResult(result) {
  if (!result) return {};
  if (typeof result === 'string') {
    try {
      return JSON.parse(result);
    } catch (error) {
      const match = result.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          return JSON.parse(match[0]);
        } catch (inner) {
          return {};
        }
      }
      return {};
    }
  }
  return result;
}

// Opus first; the platform default if Opus is unavailable, so a campaign never
// stalls on one provider.
export async function direct(client, { prompt, schema, fileUrls = [] }) {
  const ask = (model) =>
    client.integrations.Core.InvokeLLM({
      prompt,
      ...(model ? { model } : {}),
      ...(fileUrls.length ? { file_urls: fileUrls } : {}),
      response_json_schema: schema,
    });

  // The user's own Opus key first, then Opus through the platform, then the
  // platform default, so a campaign never stalls on one provider.
  try {
    return { out: parseResult(await askOpus({ prompt, schema, fileUrls })), model: DIRECTOR_MODEL };
  } catch (error) {
    try {
      return { out: parseResult(await ask(DIRECTOR_MODEL)), model: DIRECTOR_MODEL };
    } catch (inner) {
      return { out: parseResult(await ask('')), model: 'default' };
    }
  }
}

// --- Brief ----------------------------------------------------------------

export const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    campaign_name: { type: 'string' },
    product: { type: 'string' },
    product_url: { type: 'string' },
    objective: { type: 'string' },
    audience: { type: 'string' },
    key_messages: { type: 'array', items: { type: 'string' } },
    proof_points: { type: 'array', items: { type: 'string' } },
    offer: { type: 'string' },
    cta: { type: 'string' },
    tone: { type: 'string' },
    mandatories: { type: 'array', items: { type: 'string' } },
    avoid: { type: 'array', items: { type: 'string' } },
    platforms: { type: 'array', items: { type: 'string' } },
    image_count: { type: 'number' },
    video_count: { type: 'number' },
    notes: { type: 'string' },
  },
  required: ['campaign_name', 'audience', 'key_messages'],
};

export function briefPrompt(text) {
  return [
    'You are a senior strategist reading a creative brief for a paid social ad campaign. Read the attached document(s) and any pasted text, and return the brief as fields.',
    'Only use what the brief says. Never invent a claim, price, statistic, award or result. Leave a field empty when the brief is silent on it.',
    '- campaign_name: a short working name for the campaign (max 40 characters)',
    '- product: what is being advertised, in one line',
    '- product_url: the product or landing page URL if the brief gives one',
    '- objective: one of conversions, awareness, traffic, app_installs, leads, retargeting',
    '- audience: who the ads are for, in one or two sentences',
    '- key_messages: the messages the ads must land, each under 14 words',
    '- proof_points: facts that make the claims believable (reviews, numbers, ingredients) exactly as written',
    '- offer: the offer or price exactly as written',
    '- cta: the call to action the brief asks for',
    '- tone: the voice in a few words',
    '- mandatories: anything every ad must include (legal lines, logo, disclaimers)',
    '- avoid: words, claims or imagery the brief forbids',
    `- platforms: any of ${PLATFORMS.join(', ')} the brief names`,
    '- image_count / video_count: how many static and video ads the brief asks for, 0 if it does not say',
    '- notes: anything else a director should know (references, seasonality, competitors)',
    text ? `\nPASTED BRIEF:\n${String(text).slice(0, 12000)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function normaliseBrief(raw) {
  const brief = raw || {};
  return {
    campaign_name: clip(brief.campaign_name, 60),
    product: clip(brief.product, 200),
    product_url: clip(brief.product_url, 400),
    objective: clip(brief.objective, 30),
    audience: clip(brief.audience, 400),
    key_messages: list(brief.key_messages).slice(0, 8).map((item) => clip(item, 160)),
    proof_points: list(brief.proof_points).slice(0, 8).map((item) => clip(item, 160)),
    offer: clip(brief.offer, 200),
    cta: clip(brief.cta, 60),
    tone: clip(brief.tone, 120),
    mandatories: list(brief.mandatories).slice(0, 8).map((item) => clip(item, 200)),
    avoid: list(brief.avoid).slice(0, 12).map((item) => clip(item, 120)),
    platforms: list(brief.platforms).filter((item) => PLATFORMS.includes(item)),
    image_count: Math.max(0, Math.min(MAX_ADS, Math.round(Number(brief.image_count) || 0))),
    video_count: Math.max(0, Math.min(MAX_ADS, Math.round(Number(brief.video_count) || 0))),
    notes: clip(brief.notes, 1200),
  };
}

// --- Facts every prompt shares --------------------------------------------

// The products the campaign sells: every product picked, or the one the ad sells.
const productsOf = (ctx) =>
  Array.isArray(ctx?.products) && ctx.products.length ? ctx.products : ctx?.product ? [ctx.product] : [];

function productFacts({ campaign, product, products }) {
  const brief = campaign?.brief || {};
  if (products.length > 1) {
    return [
      `PRODUCTS — the campaign sells these ${products.length} and nothing else. Every ad sells exactly ONE of them (its slot says which) and shows only that one:`,
      productSheet(products),
      'PRODUCT RULE: never show, name, compare with or imply any product that is not the ad\'s own — not another one from this list, not one from the brand\'s other lines, not a competitor, and never an invented variant (another colour, flavour, size or pack).',
    ];
  }
  const pb = product?.brief || {};
  const name = product?.title || brief.product || '';
  return [
    name ? `PRODUCT: ${name}` : '',
    product?.description ? `WHAT IT IS: ${product.description}` : '',
    pb.price ? `PRICE: ${pb.price}` : '',
    list(pb.benefits).length ? `BENEFITS: ${list(pb.benefits).join(' | ')}` : '',
    list(pb.objections).length ? `BUYER DOUBTS: ${list(pb.objections).join(' | ')}` : '',
    name
      ? `PRODUCT RULE: every ad sells ${name} and only ${name}. Never show, name or imply any other product — not one from the brand's other lines, not a competitor, and never an invented variant (another colour, flavour, size or pack).`
      : '',
  ];
}

function factSheet(ctx) {
  const { campaign, brand, creators } = ctx;
  const products = productsOf(ctx);
  const product = ctx.product || products[0] || null;
  const brief = campaign?.brief || {};
  const pb = product?.brief || {};
  const palette = Array.isArray(brand?.palette)
    ? brand.palette.map((item) => item?.hex).filter(Boolean).slice(0, 5)
    : [];
  const fonts = list(brand?.fonts).slice(0, 2);

  return [
    `OBJECTIVE: ${campaign?.objective || 'conversions'}`,
    ...productFacts({ campaign, product, products }),
    brief.audience || pb.audience || brand?.audience
      ? `AUDIENCE: ${brief.audience || pb.audience || brand?.audience}`
      : '',
    list(brief.key_messages).length ? `KEY MESSAGES: ${list(brief.key_messages).join(' | ')}` : '',
    list(brief.proof_points).length ? `PROOF: ${list(brief.proof_points).join(' | ')}` : '',
    brief.offer ? `OFFER: ${brief.offer}` : '',
    brief.cta ? `REQUESTED CTA: ${brief.cta}` : '',
    brief.tone || pb.tone || brand?.tone ? `VOICE: ${brief.tone || pb.tone || brand?.tone}` : '',
    list(brief.mandatories).length ? `MANDATORIES: ${list(brief.mandatories).join(' | ')}` : '',
    [...list(brief.avoid), ...list(brand?.words_to_avoid)].length
      ? `NEVER SAY OR SHOW: ${[...list(brief.avoid), ...list(brand?.words_to_avoid)].join(' | ')}`
      : '',
    brand?.name ? `BRAND: ${brand.name}${brand.tagline ? ` — "${brand.tagline}"` : ''}` : '',
    list(brand?.key_claims).length ? `APPROVED CLAIMS: ${list(brand.key_claims).join(' | ')}` : '',
    palette.length ? `BRAND PALETTE: ${palette.join(', ')}` : '',
    fonts.length ? `BRAND TYPE: ${fonts.join(', ')}` : '',
    brief.notes ? `DIRECTOR NOTES: ${brief.notes}` : '',
    campaign?.brief_text ? `BRIEF (as written):\n${String(campaign.brief_text).slice(0, 6000)}` : '',
    products.length > 1
      ? 'Each ad\'s own product photo (when it has one) is passed to the image model as its reference; no other product\'s photo is.'
      : productPhotos(product).length
        ? 'A real product photo is available and will be passed to the image model as a reference.'
        : 'There is no product photo: the image model draws the product from the description.',
    creators?.length
      ? `CAST (AI creators, use their id): ${creators
          .map(
            (creator) =>
              `${creator.id} = ${creator.name}${creator.age_range ? `, ${creator.age_range}` : ''}${
                creator.gender ? `, ${creator.gender}` : ''
              }${creator.vibe ? `, ${creator.vibe}` : ''}${creator.look ? ` — ${clip(creator.look, 140)}` : ''}`
          )
          .join('; ')}`
      : 'CAST: no fixed creators; describe the person in the frame direction when a person appears.',
    creators?.length && campaign?.cast_mode === 'always'
      ? 'CAST RULE: every single ad features one of these creators on screen — even product, offer and typographic ads show the creator holding, using or presenting the product. Always set creator_id.'
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function benchSheet(campaign) {
  const bench = catalog();
  const lockedImage = imageModel(campaign?.image_model) ? campaign.image_model : '';
  const lockedVideo = videoModel(campaign?.video_model) ? campaign.video_model : '';
  return [
    'FAL MODEL BENCH (route each ad to the best one by key):',
    'Image models:',
    ...bench.image_models.map(
      (model) =>
        `- ${model.key} (${model.label}, ${model.tier}, ${model.edits ? 'edits references' : 'text-only'}, ~$${model.usd}/image): ${model.best_for}`
    ),
    'Video models (all animate the ad frame):',
    ...bench.video_models.map(
      (model) =>
        `- ${model.key} (${model.label}, ${model.tier}, ${model.audio ? 'native audio + speech' : 'silent'}, lengths ${model.durations.join('/')}s, ~$${model.usd_per_sec}/s): ${model.best_for}`
    ),
    `QUALITY TIER: ${campaign?.quality || 'pro'} — draft favours speed and cost, pro is the default, cinematic spends on the strongest model for every shot.`,
    lockedImage ? `The user locked the image model to ${lockedImage}.` : '',
    lockedVideo ? `The user locked the video model to ${lockedVideo}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

// --- Strategy ---------------------------------------------------------------

export function strategySchema(directions, productIds = [], templateIds = []) {
  const several = productIds.length > 1;
  return {
    type: 'object',
    properties: {
      campaign_name: { type: 'string' },
      strategy: {
        type: 'object',
        properties: {
          big_idea: { type: 'string' },
          audience_insight: { type: 'string' },
          tension: { type: 'string' },
          positioning: { type: 'string' },
          proof_points: { type: 'array', items: { type: 'string' } },
          tone: { type: 'string' },
          guardrails: { type: 'array', items: { type: 'string' } },
          routing: { type: 'string' },
          brand_world: { type: 'string' },
        },
        required: ['big_idea', 'audience_insight', 'positioning', 'brand_world'],
      },
      concepts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            direction: { type: 'string', enum: directions },
            angle: { type: 'string' },
            insight: { type: 'string' },
            hook: { type: 'string' },
            visual_world: { type: 'string' },
            scene: { type: 'string' },
            scene_logic: { type: 'string' },
            creator_id: { type: 'string' },
            ...(several ? { product_id: { type: 'string', enum: productIds } } : {}),
            ...(templateIds.length ? { template_id: { type: 'string', enum: ['', ...templateIds] } } : {}),
            why: { type: 'string' },
          },
          required: ['name', 'direction', 'angle', 'hook', 'visual_world', 'scene', ...(several ? ['product_id'] : [])],
        },
      },
    },
    required: ['strategy', 'concepts'],
  };
}

export function conceptTarget(total, productCount = 1) {
  const base = total <= 2 ? Math.max(1, total) : Math.max(3, Math.min(10, Math.ceil(total / 5)));
  // Every product gets at least one concept, while there are ads to give it.
  return Math.min(12, Math.max(base, Math.min(total, productCount)));
}

export function allowedDirections(campaign) {
  const chosen = list(campaign?.directions).filter((item) => DIRECTIONS[item]);
  return chosen.length ? chosen : Object.keys(DIRECTIONS);
}

export function strategyPrompt(ctx) {
  const { campaign } = ctx;
  const total = (Number(campaign.image_count) || 0) + (Number(campaign.video_count) || 0);
  const directions = allowedDirections(campaign);
  const products = productsOf(ctx);
  const concepts = conceptTarget(total, products.length);

  return [
    'You are the creative director and media strategist of a performance creative studio. Your ads are judged on one thing: do they stop the scroll and convert. You are planning a batch of paid social ads that will be produced by generative image and video models.',
    '',
    factSheet(ctx),
    '',
    `THE BATCH: ${campaign.image_count || 0} static image ads and ${campaign.video_count || 0} video ads, for ${list(campaign.platforms).join(', ') || 'Meta and TikTok'}, in ${list(campaign.aspect_ratios).join(', ') || '9:16'}.`,
    `CREATIVE DIRECTIONS AVAILABLE: ${directions.map((key) => `${key} (${DIRECTIONS[key].hint})`).join('; ')}`,
    '',
    benchSheet(campaign),
    '',
    'Write:',
    '1. strategy — big_idea (one sentence the whole batch hangs on), audience_insight (the true, specific thing about the buyer this campaign exploits), tension (what stops them buying today), positioning (why this product, in one line), proof_points (only real ones from the facts), tone, guardrails (what no ad may do, including brief mandatories and banned words), routing (two sentences on how you will spend the model bench across this batch and why), brand_world (60–110 words: the brand\'s visual world as its own imagery and kit show it — the kinds of places it shoots in, the light, how its palette shows up in sets, surfaces and props, the props it uses, the mood; concrete enough that a photographer could shoot a new scene that sits on the brand\'s feed. When brand images are attached, read it from them).',
    `2. concepts — exactly ${concepts} distinct concepts. Each is a different reason to buy or a different emotional door, not the same idea reworded. Give each a short name, one direction key from the list, the angle, the insight it rides on, a scroll-stopping hook line, the scene (the ONE real place the story happens in, in 15–40 words: location, surfaces, time of day — inside the brand world), the scene_logic (one sentence: why this place makes the hook land, e.g. the moment the problem is felt), the visual_world (light, palette, camera, wardrobe, props in that one scene — concrete enough to shoot), creator_id from the cast when a person is on screen (or empty), and why it will convert.`,
    'Cover the funnel: at least one concept that names the problem, one that proves the product, and one that sells the offer or the outcome. Mix people-led and product-led concepts unless the directions say otherwise.',
    products.length > 1
      ? `Every concept sells exactly one product: set its product_id from the PRODUCTS list. Give every product at least one concept, and write each concept's hook, angle and visual_world about that product alone — never two products in one concept.`
      : '',
    SCENE_RULE,
    ...(ctx.templates?.length ? ['', templateSheet(ctx.templates), TEMPLATE_PLAN_RULE] : []),
    'Never invent claims, prices, numbers, reviews, awards or results. Respect every guardrail.',
  ].join('\n');
}

// Each concept sells one product from the set. A concept with no product, or
// one the model made up, gets the product with the fewest concepts so far.
export function assignProducts(concepts, productIds = []) {
  const ids = (productIds || []).filter(Boolean);
  if (!ids.length) return concepts.map((concept) => ({ ...concept, product_id: '' }));
  const used = new Map(ids.map((id) => [id, 0]));
  const kept = concepts.map((concept) => {
    const id = used.has(concept.product_id) ? concept.product_id : '';
    if (id) used.set(id, used.get(id) + 1);
    return { ...concept, product_id: id };
  });
  // A product the model left without a concept takes one from a product that has several.
  for (const id of ids) {
    if (used.get(id) > 0) continue;
    const donor = [...kept].reverse().find((concept) => concept.product_id && used.get(concept.product_id) > 1);
    if (!donor) break;
    used.set(donor.product_id, used.get(donor.product_id) - 1);
    donor.product_id = id;
    used.set(id, 1);
  }
  return kept.map((concept) => {
    if (concept.product_id) return concept;
    const id = ids.reduce((best, next) => (used.get(next) < used.get(best) ? next : best), ids[0]);
    used.set(id, used.get(id) + 1);
    return { ...concept, product_id: id };
  });
}

export function normaliseStrategy(raw, campaign, productIds = [], templateIds = []) {
  const directions = allowedDirections(campaign);
  const strategy = raw?.strategy || {};
  const concepts = (Array.isArray(raw?.concepts) ? raw.concepts : [])
    .map((concept, index) => ({
      index,
      name: clip(concept?.name, 48) || `Concept ${index + 1}`,
      direction: directions.includes(concept?.direction) ? concept.direction : directions[index % directions.length],
      angle: clip(concept?.angle, 240),
      insight: clip(concept?.insight, 240),
      hook: clip(concept?.hook, 120),
      visual_world: clip(concept?.visual_world, 500),
      scene: clip(concept?.scene, 400),
      scene_logic: clip(concept?.scene_logic, 240),
      creator_id: clip(concept?.creator_id, 64),
      product_id: clip(concept?.product_id, 64),
      template_id: templateIds.includes(String(concept?.template_id || '')) ? String(concept.template_id) : '',
      why: clip(concept?.why, 240),
    }))
    .slice(0, 12);

  return {
    campaign_name: clip(raw?.campaign_name, 60),
    strategy: {
      big_idea: clip(strategy.big_idea, 300),
      audience_insight: clip(strategy.audience_insight, 400),
      tension: clip(strategy.tension, 300),
      positioning: clip(strategy.positioning, 300),
      proof_points: list(strategy.proof_points).slice(0, 6).map((item) => clip(item, 160)),
      tone: clip(strategy.tone, 120),
      guardrails: list(strategy.guardrails).slice(0, 8).map((item) => clip(item, 200)),
      routing: clip(strategy.routing, 500),
      brand_world: clip(strategy.brand_world, 700),
    },
    concepts: assignProducts(concepts, productIds),
  };
}

// --- Slot plan ----------------------------------------------------------------
// Laid out by the server, not the model: every concept, aspect and placement
// gets its fair share, and images and videos are interleaved so the first
// batches already show the whole range.

export const PLATFORM_ASPECTS = {
  Meta: ['9:16', '4:5', '1:1', '1.91:1', '16:9'],
  Instagram: ['9:16', '4:5', '3:4', '1:1'],
  TikTok: ['9:16'],
  'YouTube Shorts': ['9:16'],
  YouTube: ['16:9'],
  Snapchat: ['9:16'],
  Pinterest: ['2:3', '9:16', '1:1'],
  LinkedIn: ['1:1', '4:5', '1.91:1', '16:9'],
  X: ['1:1', '16:9', '1.91:1'],
  'Google Demand Gen': ['1.91:1', '1:1', '4:5', '9:16'],
};

// The formats a set of placements runs in, for "match my placements".
export function aspectsFor(platforms) {
  const out = new Set();
  for (const place of list(platforms)) for (const aspect of PLATFORM_ASPECTS[place] || []) out.add(aspect);
  return ASPECTS.filter((aspect) => out.has(aspect));
}

export function buildSlots({ imageCount, videoCount, aspects, platforms, concepts }) {
  const images = Math.max(0, Math.min(MAX_ADS, Math.round(Number(imageCount) || 0)));
  const videos = Math.max(0, Math.min(MAX_ADS - images, Math.round(Number(videoCount) || 0)));
  const total = images + videos;
  const ratios = list(aspects).filter((item) => ASPECTS.includes(item));
  const useAspects = ratios.length ? ratios : ['9:16'];
  const usePlatforms = list(platforms).filter((item) => PLATFORMS.includes(item));
  const places = usePlatforms.length ? usePlatforms : ['Meta', 'TikTok'];
  const conceptCount = Math.max(1, concepts.length);

  // Spread the videos evenly through the run.
  const kinds = [];
  let placedVideos = 0;
  for (let i = 0; i < total; i += 1) {
    const due = Math.round(((i + 1) * videos) / Math.max(1, total));
    if (placedVideos < due) {
      kinds.push('video');
      placedVideos += 1;
    } else {
      kinds.push('image');
    }
  }

  const counters = { image: 0, video: 0 };
  const placeTurn = {};
  return kinds.map((kind, slot) => {
    const n = counters[kind];
    counters[kind] += 1;
    const aspect = useAspects[n % useAspects.length];
    const fits = places.filter((place) => (PLATFORM_ASPECTS[place] || ASPECTS).includes(aspect));
    const pool = fits.length ? fits : places;
    placeTurn[aspect] = (placeTurn[aspect] || 0) + 1;
    const platform = pool[(placeTurn[aspect] - 1) % pool.length];
    const concept_index = slot % conceptCount;
    const product_id = String(concepts[concept_index]?.product_id || '');
    return { slot, kind, aspect, platform, concept_index, product_id };
  });
}

// --- Ads in batches --------------------------------------------------------

export const ADS_SCHEMA = {
  type: 'object',
  properties: {
    ads: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          slot: { type: 'number' },
          title: { type: 'string' },
          headline: { type: 'string' },
          primary_text: { type: 'string' },
          cta: { type: 'string' },
          overlay_lines: { type: 'array', items: { type: 'string' } },
          image_prompt: { type: 'string' },
          motion_prompt: { type: 'string' },
          spoken_line: { type: 'string' },
          duration_s: { type: 'number' },
          image_model: { type: 'string' },
          video_model: { type: 'string' },
          model_reason: { type: 'string' },
          creator_id: { type: 'string' },
        },
        required: ['slot', 'headline', 'primary_text', 'image_prompt', 'image_model'],
      },
    },
  },
  required: ['ads'],
};

const AD_RULES = [
  'For every slot write one finished ad:',
  '- title: a 2–5 word working name for the ad',
  '- headline: the platform headline under the ad, max 40 characters, no full stop',
  '- primary_text: the post copy above the ad, native to the platform, 1–3 short sentences, max 220 characters, hook first. No hashtags unless TikTok. No emoji spam (one at most).',
  `- cta: one of ${CTAS.join(', ')}`,
  '- overlay_lines: IMAGE ads only — 0 to 3 short lines of type set inside the picture (each max 32 characters), e.g. a hook, a proof line, the offer. Empty for clean photographic ads. Always empty for video ads.',
  '- image_prompt: the frame, written like a shot list for a world-class photographer: subject and action, product placement (resting on a named surface or in a hand, at true scale), the setting — the concept\'s scene, one place seen as one photograph —, light quality and direction, lens and camera height, composition with room for the overlay type and platform UI, colour palette, texture. 50–110 words. Never put words in quotes here — type belongs in overlay_lines.',
  '- motion_prompt: VIDEO ads only — the shot plan: one clear action that sells the product, one camera move, the beats in order with rough timings, the end frame a CTA can sit on, and (for models with sound) the sound. 40–90 words. One continuous shot unless the model cuts. After the keyframe is rendered the director looks at it and rewrites this in the video model\'s own prompt style, so make the intent unmistakable. Empty for image ads.',
  '- For VIDEO ads the image_prompt is FRAME ONE of that shot, not a poster: the subject caught at the start of the action, room in the direction of movement, the product in focus and unobstructed, hands natural, and never any words in the frame.',
  '- spoken_line: VIDEO ads only, and only when a person talks to camera and the chosen video model has native audio — the exact words, natural and conversational, max 22 words for 8 seconds. Empty otherwise.',
  '- duration_s: VIDEO ads only — the length the idea needs, within what the chosen model offers.',
  '- image_model and video_model: the bench key that will make this ad best. Text in frame → a model strong at typography. A real person → identity-locked models. Talking to camera → a video model with native audio. Product physics or camera moves → a silent motion specialist. Spend cinematic models on hero concepts. video_model empty for image ads.',
  '- model_reason: why those models, max 18 words.',
  '- creator_id: the cast id for the person on screen, or empty.',
  SCENE_RULE,
  'The background is the story\'s place, not decoration: if the hook is a moment (a 3pm slump, a gym bag, a picnic), the frame is that moment\'s place. Room for overlay type comes from a calm part of that same scene, not from a second backdrop.',
  'Every ad in the batch must be visibly different from the others: new hook, new frame, new moment or angle within the concept\'s world. Stay inside the slot\'s concept and the strategy. Respect every guardrail. Never invent a price, number, review or claim.',
];

export function batchPrompt(ctx, slots) {
  const { campaign } = ctx;
  const concepts = Array.isArray(campaign.concepts) ? campaign.concepts : [];
  const strategy = campaign.strategy || {};
  const products = productsOf(ctx);
  const several = products.length > 1;
  const nameOf = (id) => productName(products.find((product) => product.id === id) || products[0]);

  return [
    'You are the creative director of a performance creative studio, writing ready-to-produce paid social ads for generative image and video models.',
    '',
    factSheet(ctx),
    '',
    `BIG IDEA: ${strategy.big_idea || ''}`,
    strategy.audience_insight ? `AUDIENCE INSIGHT: ${strategy.audience_insight}` : '',
    strategy.positioning ? `POSITIONING: ${strategy.positioning}` : '',
    strategy.brand_world ? `BRAND WORLD (every scene lives in it): ${strategy.brand_world}` : '',
    list(strategy.guardrails).length ? `GUARDRAILS: ${list(strategy.guardrails).join(' | ')}` : '',
    '',
    'CONCEPTS:',
    ...concepts.map(
      (concept) =>
        `[${concept.index}] ${concept.name}${several ? ` — sells ${nameOf(concept.product_id)}` : ''} — direction ${concept.direction}. Angle: ${concept.angle}. Hook: ${concept.hook}.${concept.scene ? ` Scene: ${concept.scene}${concept.scene_logic ? ` (${concept.scene_logic})` : ''}.` : ''} World: ${concept.visual_world}${concept.creator_id ? ` Creator: ${concept.creator_id}.` : ''}`
    ),
    '',
    benchSheet(campaign),
    '',
    'SLOTS TO WRITE:',
    ...slots.map(
      (slot) =>
        `- slot ${slot.slot}: ${slot.kind.toUpperCase()} ad, ${slot.aspect}, for ${slot.platform}, concept [${slot.concept_index}]${
          several ? `, sells ${nameOf(slot.product_id || concepts[slot.concept_index]?.product_id)}` : ''
        }`
    ),
    '',
    ...AD_RULES,
    several
      ? '- Each ad is about the one product its slot sells: its copy, its frame and its motion show and name only that product.'
      : '',
    `Return exactly ${slots.length} ads in "ads", one per slot, with its slot number.`,
  ]
    .filter((line) => line !== null && line !== '')
    .join('\n');
}

export function remixPrompt(ctx, parent, slots, mode) {
  const base = batchPrompt(ctx, slots);
  const brief = [
    '',
    mode === 'animate'
      ? 'THIS IS AN ANIMATION OF A FINISHED STILL. The frame below already exists and will be the first frame of the video: keep image_prompt as given, write a motion_prompt that brings that exact frame to life, choose the video model, and set headline and primary_text for the video placement.'
      : 'THESE ARE VARIATIONS OF A WINNING AD. Keep what makes it work (the concept, the product treatment, the energy) and change the hook, the moment and the setting so each variation tests something new: a different first line, a different emotional door, a different scene.',
    `THE AD: kind ${parent.kind}, ${parent.aspect_ratio}, for ${parent.platform}. Headline: ${parent.headline}. Primary text: ${parent.primary_text}. Overlay: ${list(parent.overlay_lines).join(' / ') || '(none)'}. Frame: ${parent.image_prompt}. ${parent.motion_prompt ? `Motion: ${parent.motion_prompt}.` : ''} ${parent.spoken_line ? `Spoken: "${parent.spoken_line}".` : ''} Models: ${parent.image_model}${parent.video_model ? ` + ${parent.video_model}` : ''}.`,
  ];
  return `${base}\n${brief.join('\n')}`;
}

// --- Normalising one written ad ----------------------------------------------

export function normaliseAd(raw, slot, ctx) {
  const { campaign, creators } = ctx;
  const concepts = Array.isArray(campaign.concepts) ? campaign.concepts : [];
  const concept = concepts[slot.concept_index] || concepts[0] || {};
  // The product is the slot's, set by the server — never one a model wrote.
  const products = productsOf(ctx);
  const wantedProduct = String(slot.product_id || concept.product_id || '');
  const product =
    products.find((item) => item.id === wantedProduct) || (products.length === 1 ? products[0] : null) || products[0] || null;
  const direction = DIRECTIONS[concept.direction] ? concept.direction : 'lifestyle';
  const castIds = new Set((creators || []).map((creator) => creator.id));
  const kind = slot.kind === 'video' ? 'video' : 'image';

  const overlay =
    kind === 'image'
      ? list(raw?.overlay_lines)
          .map((line) => clip(line, 40))
          .slice(0, 3)
      : [];

  let creatorId = clip(raw?.creator_id || concept.creator_id, 64);
  if (!castIds.has(creatorId)) creatorId = '';
  // "In every ad": a frame the director left empty still gets one of the cast,
  // taken in turn so the whole cast is used.
  if (!creatorId && campaign.cast_mode === 'always' && creators?.length) {
    creatorId = creators[Math.abs(Number(slot.slot) || 0) % creators.length].id;
  }

  const hasRefs = Boolean(productPhotos(product).length || creatorId);

  const image_model = pickImageModel({
    wanted: raw?.image_model,
    locked: campaign.image_model,
    direction,
    hasText: overlay.length > 0,
    hasRefs,
    quality: campaign.quality,
  });

  const speaksWanted = kind === 'video' && Boolean(clip(raw?.spoken_line, 10));
  const video_model =
    kind === 'video'
      ? pickVideoModel({
          wanted: raw?.video_model,
          locked: campaign.video_model,
          direction,
          speaks: speaksWanted && DIRECTIONS[direction]?.speaks !== false,
          quality: campaign.quality,
          aspect: slot.aspect,
        })
      : '';

  const speaks = kind === 'video' && Boolean(videoModel(video_model)?.audio);
  const duration_s = kind === 'video' ? fitSeconds(video_model, raw?.duration_s || 8) : 0;
  const cta = CTAS.find((item) => item.toLowerCase() === String(raw?.cta || '').toLowerCase()) || 'Shop now';

  const creative = {
    campaign_id: campaign.id,
    slot: slot.slot,
    product_id: product?.id || '',
    kind,
    concept_index: Number(slot.concept_index) || 0,
    concept_name: concept.name || '',
    direction,
    aspect_ratio: slot.aspect,
    platform: slot.platform,
    title: clip(raw?.title, 60) || clip(raw?.headline, 40) || `Ad ${slot.slot + 1}`,
    headline: clip(raw?.headline, 60).replace(/\.$/, ''),
    primary_text: clip(raw?.primary_text, 400),
    cta,
    overlay_lines: overlay,
    image_prompt: clip(raw?.image_prompt, 1400) || concept.visual_world || '',
    motion_prompt: kind === 'video' ? clip(raw?.motion_prompt, 1000) : '',
    spoken_line: speaks ? clip(raw?.spoken_line, 220) : '',
    duration_s,
    creator_id: creatorId,
    image_model,
    video_model,
    model_reason: clip(raw?.model_reason, 160),
    status: 'planned',
    stage_label: 'Planned',
    favorite: false,
    render: {},
  };

  const cost = creativeCost(creative, agentReady(), campaign.quality);
  return { ...creative, credits: cost.credits, cost_usd: 0 };
}

// --- The prompts the models actually receive -------------------------------------

const SAFE_ZONE = {
  '9:16': 'Keep the top 14% and bottom 22% of the frame free of key detail — platform UI sits there.',
  '4:5': 'Keep a calm margin around the edges for feed cropping.',
  '3:4': 'Tall feed frame: subject centred, a calm margin at the edges for grid cropping.',
  '2:3': 'Pinterest pin: subject in the upper two thirds, room at the bottom for the title overlay.',
  '1:1': 'Centre-weighted composition that survives a square crop.',
  '1.91:1': 'Wide link-ad banner: subject on the left or right third, generous breathing room, nothing important near the top or bottom edge.',
  '16:9': 'Wide cinematic composition with the subject on a third.',
};

// The references an image model gets: the creator's face, then the product's
// photos (two angles at most, so the model sees the object, not one picture of
// it), then — for a resize — the finished ad. Only the ad's own product is ever
// passed: another product's photo in the references is how a model strays.
export function frameRefs({ creative, product, creator, stillUrl, template = null }) {
  if (stillUrl) return [];
  const refs = [];
  const person = creator?.avatar_image || '';
  if (person && creative.creator_id) refs.push(person);
  for (const photo of productPhotos(product).slice(0, 2)) if (!refs.includes(photo)) refs.push(photo);
  // A resize of a finished ad keeps its look: the original frame rides along.
  const reframe = creative.render?.reframe_from || '';
  if (reframe && /^https?:/.test(reframe) && !refs.includes(reframe)) refs.push(reframe);
  // The brand template the still is built on, last: a layout to follow, never
  // a source of product, words or people. A resize follows its original instead.
  else if (template?.url && creative.kind !== 'video' && !refs.includes(template.url)) refs.push(template.url);
  return refs;
}

export function framePrompt({ creative, product, brand, creator, refs, campaign = null, template = null }) {
  const palette = Array.isArray(brand?.palette)
    ? brand.palette.map((item) => item?.hex).filter(Boolean).slice(0, 4)
    : [];
  const font = list(brand?.fonts)[0] || '';
  const hasPerson = Boolean(creator && creative.creator_id && refs.includes(creator.avatar_image));
  const reframe = creative.render?.reframe_from && refs.includes(creative.render.reframe_from) ? creative.render.reframe_from : '';
  const photos = productPhotos(product);
  const productAt = refs.map((url, i) => (photos.includes(url) ? i + 1 : 0)).filter(Boolean);
  const overlay = creative.kind === 'image' ? list(creative.overlay_lines) : [];
  const name = product?.title || '';
  const which = productAt.length > 1 ? `Reference images ${productAt.join(' and ')} are` : `Reference image ${productAt[0]} is`;

  return [
    `A ${creative.aspect_ratio} ${creative.kind === 'video' ? 'opening frame of a video' : 'still'} ad for ${creative.platform || 'social feeds'}${name ? `, advertising ${name}` : ''}.`,
    creative.image_prompt,
    scenePicture(creative, campaign, { overlay: overlay.length > 0 }),
    creative.kind === 'video'
      ? `This image is the FIRST FRAME of a video shot that continues: ${clip(creative.motion_prompt, 400) || 'a slow hero move on the product'}. Compose for that motion — the subject caught at the start of the action with room to move, the product unobstructed and in sharp focus, natural hands and pose, real depth and light that a camera can travel through. Absolutely no words, captions or graphics.`
      : '',
    hasPerson
      ? `Reference image 1 is the creator who appears in this ad: keep this exact person — same face, hair, skin tone and build. Do not beautify or restyle them.${creator?.look ? ` (${clip(creator.look, 160)})` : ''}`
      : '',
    productAt.length
      ? `${which} the real product${name ? `, ${name}` : ''}${productAt.length > 1 ? ' from different angles' : ''}: the product in the ad is that exact object — its exact shape, proportions, colours, packaging, printed label and logo. Never redraw, rewrite or invent text on the product, never swap it for a similar-looking product, and leave out any promo sticker or price tag from the photo.`
      : name
        ? `The product is ${name}${product?.description ? ` — ${clip(product.description, 160)}` : ''}.`
        : '',
    name || productAt.length ? pictureLock(product) : '',
    template && refs.includes(template.url) ? templateFrameLine(template, refs.indexOf(template.url) + 1) : '',
    reframe
      ? `Reference image ${refs.indexOf(reframe) + 1} is this same ad already made in another format. Recreate it for a ${creative.aspect_ratio} frame: the same scene, people, product, wardrobe, light, colour and words, recomposed to fill the new shape naturally — not stretched, letterboxed or cropped.`
      : '',
    overlay.length
      ? `Set these exact words as crisp, professional ad typography, spelled exactly as written, with strong contrast and clear hierarchy (first line largest)${font ? `, in a typeface like ${font}` : ''}: ${overlay.map((line) => `"${line}"`).join(' / ')}. No other words anywhere in the image.`
      : 'No text, captions, watermarks or added logos anywhere in the frame.',
    palette.length
      ? `Let the brand palette (${palette.join(', ')}) show up naturally in the scene — its surfaces, props, wardrobe and light — rather than as flat blocks of colour.`
      : '',
    SAFE_ZONE[creative.aspect_ratio] || SAFE_ZONE['9:16'],
    'Award-winning advertising photography: intentional light, real textures, true-to-life colour, sharp focus on the product, no AI artefacts, no extra fingers, no duplicated product.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function motionPrompt({ creative, product }) {
  const model = videoModel(creative.video_model);
  const speech =
    model?.audio && creative.spoken_line
      ? `The person speaks to camera, warm and natural, like a real post: "${creative.spoken_line}" Clear voice, accurate lip-sync, quiet room tone, no music.`
      : model?.audio
        ? 'Natural ambient sound design that matches the scene. No speech, no voiceover, no lyrics.'
        : '';

  return [
    creative.motion_prompt || 'A slow cinematic push-in on the product as the light moves across it, ending on a clean hero beat.',
    speech,
    `Keep ${product?.title || 'the product'} exactly as it appears in the first frame: same shape, label and colours, no morphing, never turning into a different product. No other product enters the shot. No added captions, subtitles or on-screen text. Smooth, realistic motion, ${creative.aspect_ratio} framing held throughout.`,
  ]
    .filter(Boolean)
    .join(' ');
}