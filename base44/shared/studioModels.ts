// The Ad Studio's model bench: the leading fal.ai image and video models, what
// each is best at, what it costs, and how to call it. The director (Opus) reads
// this list to route every ad to the model that suits it, and the renderer
// walks each model's fallback chain when a provider refuses a job, so a batch
// always finishes. Every chain ends on a model the rest of Mosaic already runs
// in production (nano banana, Seedream 4.5, MiniMax), so a renamed or retired
// endpoint costs a fallback, never a failed ad.
//
// Swap an endpoint id or price here and the studio follows: nothing else in the
// studio hardcodes a model.

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

// One credit is worth about ten cents of render cost.
const USD_PER_CREDIT = 0.1;

// Every social format the studio builds. `size` is the delivered file, `ratio`
// the nearest framing the Gemini image models take (they snap to a fixed list;
// the studio crops to the exact size on export), and `tall` says which way a
// vertical/horizontal-only video model should frame it.
export const ASPECT_SPECS = {
  '9:16': { size: [1080, 1920], ratio: '9:16', named: 'portrait_16_9', tall: true },
  '4:5': { size: [1080, 1350], ratio: '4:5', named: '', tall: true },
  '3:4': { size: [1080, 1440], ratio: '3:4', named: 'portrait_4_3', tall: true },
  '2:3': { size: [1000, 1500], ratio: '2:3', named: '', tall: true },
  '1:1': { size: [1080, 1080], ratio: '1:1', named: 'square_hd', tall: false },
  '1.91:1': { size: [1200, 628], ratio: '16:9', named: '', tall: false },
  '16:9': { size: [1920, 1080], ratio: '16:9', named: 'landscape_16_9', tall: false },
};

export const ASPECTS = Object.keys(ASPECT_SPECS);

const spec = (aspect) => ASPECT_SPECS[aspect] || ASPECT_SPECS['9:16'];

// The size to ask the Seedream / FLUX / Ideogram family for: a named size when
// one matches exactly, otherwise exact custom dimensions of about 3.7 MP,
// rounded to 16 px.
const sizeFor = (aspect) => {
  const item = spec(aspect);
  if (item.named) return item.named;
  const [w, h] = item.size;
  const r = w / h;
  const pixels = 2560 * 1440;
  const width = Math.round(Math.sqrt(pixels * r) / 16) * 16;
  const height = Math.round(width / r / 16) * 16;
  return { width, height };
};

const ratioFor = (aspect) => spec(aspect).ratio;

// Veo and Sora only frame vertical or horizontal; the keyframe decides the rest.
const wideOrTall = (aspect) => (aspect === '1:1' ? '9:16' : spec(aspect).tall ? '9:16' : '16:9');

// Video models that take the keyframe's own shape render any format exactly.
export const videoFitsAspect = (key, aspect) => {
  const model = VIDEO_MODELS[key];
  if (!model) return false;
  return !model.aspects || model.aspects.includes(aspect);
};

export const IMAGE_MODELS = {
  nano_banana_pro: {
    label: 'Nano Banana Pro',
    vendor: 'Google',
    t2i: 'fal-ai/nano-banana-pro',
    edit: 'fal-ai/nano-banana-pro/edit',
    usd: 0.15,
    credits: 6,
    tier: 'cinematic',
    tags: ['Typography', 'Product fidelity', 'Offers'],
    best_for:
      'Ads with words set in the frame: offers, headlines, comparison and benefit layouts. Keeps a pack shot exactly as photographed and spells type correctly.',
    fallback: 'nano_banana',
    build: ({ prompt, refs, aspect }) =>
      refs.length
        ? { prompt, image_urls: refs, aspect_ratio: ratioFor(aspect), num_images: 1, output_format: 'png' }
        : { prompt, aspect_ratio: ratioFor(aspect), num_images: 1, output_format: 'png' },
  },
  seedream_45: {
    label: 'Seedream 4.5',
    vendor: 'ByteDance',
    t2i: 'fal-ai/bytedance/seedream/v4.5/text-to-image',
    edit: 'fal-ai/bytedance/seedream/v4.5/edit',
    usd: 0.04,
    credits: 4,
    tier: 'pro',
    tags: ['Creators', 'Identity lock', 'Multi-reference'],
    best_for:
      'Real people: UGC creator frames, testimonials, unboxings. Holds a creator face and a product together from several references with natural skin and light.',
    fallback: 'nano_banana',
    build: ({ prompt, refs, aspect }) =>
      refs.length
        ? { prompt, image_urls: refs, image_size: sizeFor(aspect), num_images: 1 }
        : { prompt, image_size: sizeFor(aspect), num_images: 1 },
  },
  flux_2_pro: {
    label: 'FLUX.2 Pro',
    vendor: 'Black Forest Labs',
    t2i: 'fal-ai/flux-2-pro',
    edit: 'fal-ai/flux-2-pro/edit',
    usd: 0.05,
    credits: 4,
    tier: 'cinematic',
    tags: ['Editorial', 'Lighting', 'Luxury'],
    best_for:
      'Editorial and lifestyle photography: luxury lighting, moody product hero shots, fashion and interiors with a magazine finish.',
    fallback: 'seedream_45',
    build: ({ prompt, refs, aspect }) =>
      refs.length
        ? { prompt, image_urls: refs, image_size: sizeFor(aspect), output_format: 'jpeg' }
        : { prompt, image_size: sizeFor(aspect), output_format: 'jpeg' },
  },
  ideogram_v3: {
    label: 'Ideogram 3',
    vendor: 'Ideogram',
    t2i: 'fal-ai/ideogram/v3',
    edit: '',
    usd: 0.06,
    credits: 4,
    tier: 'pro',
    tags: ['Graphic design', 'Posters', 'Memes'],
    best_for:
      'Pure graphic ads with no product photo to keep: typographic posters, meme formats, bold colour-block statements.',
    fallback: 'nano_banana',
    build: ({ prompt, aspect }) => ({ prompt, image_size: sizeFor(aspect), num_images: 1 }),
  },
  nano_banana: {
    label: 'Nano Banana',
    vendor: 'Google',
    t2i: 'fal-ai/nano-banana',
    edit: 'fal-ai/nano-banana/edit',
    usd: 0.039,
    credits: 4,
    tier: 'draft',
    tags: ['Fast', 'Typography', 'Product fidelity'],
    best_for: 'Fast, cheap drafts that still set words and keep the product faithful.',
    fallback: 'seedream_45',
    build: ({ prompt, refs, aspect }) =>
      refs.length
        ? { prompt, image_urls: refs, aspect_ratio: ratioFor(aspect), num_images: 1, output_format: 'png' }
        : { prompt, aspect_ratio: ratioFor(aspect), num_images: 1, output_format: 'png' },
  },
};

export const VIDEO_MODELS = {
  veo_31: {
    label: 'Veo 3.1',
    vendor: 'Google',
    i2v: 'fal-ai/veo3.1/image-to-video',
    usd_per_sec: 0.4,
    aspects: ['9:16', '16:9'],
    durations: [4, 6, 8],
    audio: true,
    tier: 'cinematic',
    tags: ['Cinematic', 'Native audio', 'Dialogue'],
    prompt_guide:
      `Write one continuous cinematic shot as flowing prose, in this order: shot size and lens, the subject and exactly what they do beat by beat, the camera move, lighting and mood, then a separate sentence starting 'Audio:' with ambience and sound effects. Dialogue goes in as: The woman says: "..." (or man/creator). About 2.5 spoken words per second, leaving the first and last second silent. Say 'no subtitles, no on-screen text'. Veo follows detail literally, so name what must NOT change (the product's label, the face).`,
    best_for:
      'Hero films: cinematic camera, real sound design and a creator speaking a line to camera with lip-sync, all in one take.',
    fallback: 'veo_31_fast',
    build: ({ prompt, image, aspect, seconds, silent }) => ({
      prompt,
      image_url: image,
      duration: `${seconds}s`,
      aspect_ratio: wideOrTall(aspect),
      generate_audio: !silent,
      resolution: '1080p',
    }),
  },
  veo_31_fast: {
    label: 'Veo 3.1 Fast',
    vendor: 'Google',
    i2v: 'fal-ai/veo3.1/fast/image-to-video',
    usd_per_sec: 0.15,
    aspects: ['9:16', '16:9'],
    durations: [4, 6, 8],
    audio: true,
    tier: 'pro',
    tags: ['Native audio', 'Dialogue', 'Value'],
    prompt_guide:
      `Same as Veo 3.1: one continuous shot in prose — shot size, subject action beat by beat, camera move, light, then 'Audio:' with ambience and SFX, dialogue as: The creator says: "..." at about 2.5 words per second with a silent first and last second. Keep it simple: one action, one camera move. Add 'no subtitles, no on-screen text'.`,
    best_for: 'Talking creator ads and testimonials with native voice at volume.',
    fallback: 'kling_25',
    build: ({ prompt, image, aspect, seconds, silent }) => ({
      prompt,
      image_url: image,
      duration: `${seconds}s`,
      aspect_ratio: wideOrTall(aspect),
      generate_audio: !silent,
      resolution: '720p',
    }),
  },
  sora_2: {
    label: 'Sora 2',
    vendor: 'OpenAI',
    i2v: 'fal-ai/sora-2/image-to-video',
    usd_per_sec: 0.1,
    aspects: ['9:16', '16:9'],
    durations: [4, 8, 12],
    audio: true,
    tier: 'pro',
    tags: ['UGC realism', 'Native audio', 'Handheld'],
    prompt_guide:
      `Write it like a shot list for a phone-shot social video: the setting, who is on camera, the camera (handheld selfie, propped phone, over-the-shoulder), then the actions in order with rough timings ('0-2s: ...'). Put spoken words in quotes after the speaker's name, natural and imperfect, about 2.5 words per second. Real-world physics, natural light, no music unless asked, no captions.`,
    best_for:
      'Phone-shot UGC that feels real: handheld selfie energy, natural speech, reactions and everyday physics.',
    fallback: 'veo_31_fast',
    build: ({ prompt, image, aspect, seconds }) => ({
      prompt,
      image_url: image,
      duration: seconds,
      aspect_ratio: wideOrTall(aspect),
      resolution: 'auto',
    }),
  },
  kling_25: {
    label: 'Kling 2.5 Turbo Pro',
    vendor: 'Kuaishou',
    i2v: 'fal-ai/kling-video/v2.5-turbo/pro/image-to-video',
    usd_per_sec: 0.07,
    durations: [5, 10],
    audio: false,
    tier: 'pro',
    tags: ['Product motion', 'Physics', 'Camera moves'],
    prompt_guide:
      `Short and concrete, 25–60 words: one main subject action and one camera move (slow push-in, orbit, pan, tilt, crane up). Describe the motion of things that move (liquid, fabric, hair, light) with physical verbs. Repeat that the product keeps its exact shape and label. No dialogue, no text, no multiple scene changes.`,
    best_for:
      'Silent product films: pours, splashes, fabric, macro reveals and smooth orbit or push-in camera moves.',
    fallback: 'minimax_h3',
    build: ({ prompt, image, seconds }) => ({
      prompt,
      image_url: image,
      duration: String(seconds),
      negative_prompt: 'blur, distort, low quality, warped text, extra fingers, morphing product',
      cfg_scale: 0.5,
    }),
  },
  seedance_pro: {
    label: 'Seedance 1 Pro',
    vendor: 'ByteDance',
    i2v: 'fal-ai/bytedance/seedance/v1/pro/image-to-video',
    usd_per_sec: 0.12,
    durations: [5, 10],
    audio: false,
    tier: 'cinematic',
    tags: ['Multi-shot', 'Fashion', 'Dynamic camera'],
    prompt_guide:
      `Can cut between shots: write 1–3 shots separated by '[cut]', each with shot size, subject action and camera move ('tracking shot following...', 'dolly in on...'). Keep the same subject, outfit and product across cuts. Energetic, editorial pacing; 1080p. No dialogue, no text.`,
    best_for:
      'Multi-shot sequences and fashion or lifestyle energy: cuts within one clip, dynamic tracking shots, crisp 1080p.',
    fallback: 'kling_25',
    build: ({ prompt, image, seconds }) => ({
      prompt,
      image_url: image,
      duration: String(seconds),
      resolution: '1080p',
    }),
  },
  minimax_h3: {
    label: 'MiniMax Hailuo',
    vendor: 'MiniMax',
    i2v: 'minimax/h3-max-turbo/image-to-video',
    usd_per_sec: 0.04,
    durations: [3, 4, 5],
    audio: false,
    tier: 'draft',
    tags: ['Fast', 'Value'],
    prompt_guide:
      `Concise, 20–50 words: subject action plus camera direction written in brackets, e.g. [Push in], [Pan left], [Tracking shot], [Static shot]. One idea only. No dialogue, no text.`,
    best_for: 'Fast silent drafts at the lowest cost per second.',
    fallback: '',
    build: ({ prompt, image, seconds }) => ({ prompt, image_url: image, duration: seconds }),
  },
};

export const DIRECTIONS = {
  ugc_creator: {
    label: 'UGC creator',
    hint: 'A creator films themselves with the product, phone-in-hand, talking straight to camera.',
    people: true,
    speaks: true,
  },
  testimonial: {
    label: 'Testimonial',
    hint: 'A happy customer gives a candid, specific review.',
    people: true,
    speaks: true,
  },
  unboxing: {
    label: 'Unboxing',
    hint: 'First look, hands opening the pack, the reveal moment.',
    people: true,
    speaks: false,
  },
  problem_solution: {
    label: 'Problem / solution',
    hint: 'Open on the pain in the place it happens, show the product as the fix in that same place.',
    people: true,
    speaks: true,
  },
  founder_story: {
    label: 'Founder story',
    hint: 'The person who made it explains why, in a real workspace.',
    people: true,
    speaks: true,
  },
  cinematic_product: {
    label: 'Cinematic product',
    hint: 'A hero film of the product: dramatic light, macro detail, a camera move.',
    people: false,
    speaks: false,
  },
  studio_packshot: {
    label: 'Studio packshot',
    hint: 'Clean, premium e-commerce hero on a seamless set.',
    people: false,
    speaks: false,
  },
  lifestyle: {
    label: 'Lifestyle',
    hint: 'The product living in the customer’s world, aspirational but real.',
    people: true,
    speaks: false,
  },
  luxury_editorial: {
    label: 'Luxury editorial',
    hint: 'Magazine-grade art direction, restraint and texture.',
    people: false,
    speaks: false,
  },
  bold_typographic: {
    label: 'Bold typographic',
    hint: 'One big line of type does the selling, product in support.',
    people: false,
    speaks: false,
  },
  offer_promo: {
    label: 'Offer / promo',
    hint: 'The deal, front and centre, with urgency that is true.',
    people: false,
    speaks: false,
  },
  before_after: {
    label: 'Before / after',
    hint: 'The visible change the product makes, shown as a cut between two moments in time (video) or one frame of the after with the before told in words — never two scenes glued into one picture.',
    people: true,
    speaks: false,
  },
  meme_lofi: {
    label: 'Meme / lo-fi',
    hint: 'Native, scrappy, funny — looks like a post, not an ad.',
    people: true,
    speaks: true,
  },
};

export const PLATFORMS = [
  'Meta',
  'Instagram',
  'TikTok',
  'YouTube Shorts',
  'YouTube',
  'Pinterest',
  'LinkedIn',
  'Snapchat',
  'X',
  'Google Demand Gen',
];

export const CTAS = [
  'Shop now',
  'Learn more',
  'Get offer',
  'Order now',
  'Sign up',
  'Try it free',
  'Book now',
  'Download',
  'Get started',
];

const QUALITY_TIERS = ['draft', 'pro', 'cinematic'];

export const imageModel = (key) => IMAGE_MODELS[key] || null;
export const videoModel = (key) => VIDEO_MODELS[key] || null;

// The seconds a model will actually take: the nearest it offers, never longer
// than the line needs.
export function fitSeconds(key, wanted) {
  const model = videoModel(key);
  if (!model) return 5;
  const want = Number(wanted) || model.durations[model.durations.length - 1];
  return model.durations.reduce(
    (best, option) => (Math.abs(option - want) < Math.abs(best - want) ? option : best),
    model.durations[0]
  );
}

export function imageCost(key) {
  const model = imageModel(key) || IMAGE_MODELS.nano_banana;
  return { usd: model.usd, credits: model.credits };
}

export function videoCost(imageKey, videoKey, seconds) {
  const still = imageCost(imageKey);
  const model = videoModel(videoKey) || VIDEO_MODELS.minimax_h3;
  const usd = round(model.usd_per_sec * fitSeconds(videoKey, seconds));
  return {
    usd: round(still.usd + usd),
    credits: Math.max(10, still.credits + Math.ceil(usd / USD_PER_CREDIT)),
  };
}

// --- The bench a storyboard films on ----------------------------------------
// Every clip is silent (the voice is recorded on its own), so only models that
// can film without sound are boarded, and the wide/tall-only models only when
// the ad is wide or tall.

export function filmBench(aspect, quality) {
  const keys =
    quality === 'draft'
      ? ['minimax_h3', 'kling_25']
      : quality === 'cinematic'
        ? ['kling_25', 'seedance_pro', 'veo_31', 'veo_31_fast', 'minimax_h3']
        : ['kling_25', 'seedance_pro', 'veo_31_fast', 'minimax_h3'];
  return keys.filter((key) => {
    const model = videoModel(key);
    return model && (!model.aspects || model.aspects.includes(aspect));
  });
}

// A storyboarded video before it is boarded: its frames (with a redraw
// allowance), its clips (with a retake allowance), voice, cut and captions.
// The shot count follows the length the storyboard aims for (8–30 s, 2–5 shots).
export function filmCost(creative, quality = 'pro') {
  const bench = filmBench(creative?.aspect_ratio || '9:16', quality);
  const key = bench.includes(creative?.video_model) ? creative.video_model : bench[0] || 'kling_25';
  const model = videoModel(key) || VIDEO_MODELS.kling_25;
  const seconds = Math.max(8, Math.min(30, Number(creative?.duration_s) || 12));
  const shots = Math.max(2, Math.min(5, Math.ceil(seconds / 5)));
  const still = imageCost(creative?.image_model);
  const usd = round(shots * still.usd * 1.5 + seconds * model.usd_per_sec * 1.35 + seconds * 0.004 + 0.02);
  return { usd, credits: Math.max(12, Math.ceil(usd / USD_PER_CREDIT)) };
}

// What the director itself costs to run on an ad, by quality tier: Claude working
// in its own sandbox — reading the brief, looking at every frame and take,
// retaking, cutting and grading — on top of the fal renders it makes. Draft runs
// on Haiku, Pro on Sonnet, Cinematic on Opus (see DIRECTOR_TIERS in studioAgent.ts).
export const DIRECTOR_USD = {
  draft: { image: 0.08, video: 0.3 },
  pro: { image: 0.35, video: 1.2 },
  cinematic: { image: 0.8, video: 3 },
};

// An ad the agent builds: the renders it is expected to make (with room for
// redraws and retakes) plus the director's own time.
export function agentCost(creative, quality = 'pro') {
  const base = creative?.kind === 'video' ? baseVideoCost(creative, quality) : imageCost(creative?.image_model);
  const renders = creative?.kind === 'video' ? base.usd : base.usd * 2.5;
  const tier = DIRECTOR_USD[quality] || DIRECTOR_USD.pro;
  const usd = round(renders + tier[creative?.kind === 'video' ? 'video' : 'image']);
  return { usd, credits: Math.max(creative?.kind === 'video' ? 15 : 4, Math.ceil(usd / USD_PER_CREDIT)) };
}

// `agent` is true when the Opus director builds the ad (see studioAgent.ts);
// without it the scripted pipeline renders it.
export function creativeCost(creative, agent = false, quality = 'pro') {
  return agent ? agentCost(creative, quality) : baseVideoCost(creative, quality);
}

function baseVideoCost(creative, quality) {
  if (creative?.kind === 'video') {
    // An animated still starts from a frame it already has; every other video
    // is storyboarded.
    const fromStill = Boolean(creative?.render?.from_still);
    if (!fromStill) return filmCost(creative, quality);
    const cost = videoCost(creative.image_model, creative.video_model, creative.duration_s);
    const still = imageCost(creative.image_model);
    return {
      usd: round(cost.usd - still.usd),
      credits: Math.max(8, cost.credits - still.credits),
    };
  }
  return imageCost(creative?.image_model);
}

// The router the director falls back on, and the guard on its picks: a pick is
// only honoured when the model can actually do the job (an edit needs a model
// that edits; a spoken line needs a model with sound).
export function routeImage({ direction, hasText, hasRefs, quality }) {
  const tier = QUALITY_TIERS.includes(quality) ? quality : 'pro';
  if (tier === 'draft') return 'nano_banana';
  if (hasText) return 'nano_banana_pro';
  const people = DIRECTIONS[direction]?.people;
  if (direction === 'meme_lofi' && !hasRefs) return 'ideogram_v3';
  if (people) return 'seedream_45';
  if (tier === 'cinematic' || direction === 'luxury_editorial' || direction === 'cinematic_product') {
    return 'flux_2_pro';
  }
  return hasRefs ? 'nano_banana_pro' : 'flux_2_pro';
}

export function routeVideo({ direction, speaks, quality }) {
  const tier = QUALITY_TIERS.includes(quality) ? quality : 'pro';
  if (tier === 'draft') return speaks ? 'veo_31_fast' : 'minimax_h3';
  if (speaks) return tier === 'cinematic' ? 'veo_31' : direction === 'ugc_creator' || direction === 'meme_lofi' ? 'sora_2' : 'veo_31_fast';
  if (direction === 'lifestyle' || direction === 'before_after') return 'seedance_pro';
  if (tier === 'cinematic') return direction === 'cinematic_product' || direction === 'luxury_editorial' ? 'veo_31' : 'seedance_pro';
  return 'kling_25';
}

export function pickImageModel({ wanted, locked, direction, hasText, hasRefs, quality }) {
  const lock = imageModel(locked) ? locked : '';
  const candidate = lock || (imageModel(wanted) ? wanted : '');
  // Only a model that edits can keep a real product or creator from a photo.
  if (candidate && (!hasRefs || imageModel(candidate).edit)) return candidate;
  return routeImage({ direction, hasText, hasRefs, quality });
}

export function pickVideoModel({ wanted, locked, direction, speaks, quality, aspect = '9:16' }) {
  const lock = videoModel(locked) ? locked : '';
  if (lock) return lock;
  const candidate = videoModel(wanted) ? wanted : '';
  const fits = (key) => videoFitsAspect(key, aspect);
  // A speaking ad needs sound more than an exact frame: the voice models film
  // vertical or wide and the director keeps the action in the centre.
  if (candidate && (!speaks || videoModel(candidate).audio) && (speaks || fits(candidate))) return candidate;
  const routed = routeVideo({ direction, speaks, quality });
  if (speaks || fits(routed)) return routed;
  const tier = QUALITY_TIERS.includes(quality) ? quality : 'pro';
  if (tier === 'draft') return 'minimax_h3';
  return tier === 'cinematic' || direction === 'lifestyle' || direction === 'before_after' ? 'seedance_pro' : 'kling_25';
}

// The request for one model in a chain. A model without an edit endpoint is
// skipped when there are references to keep.
export function imageRequest(key, { prompt, refs = [], aspect }) {
  const model = imageModel(key);
  if (!model) return null;
  const useRefs = refs.filter(Boolean).slice(0, 4);
  if (useRefs.length && !model.edit) return null;
  return {
    key,
    id: useRefs.length ? model.edit : model.t2i,
    input: model.build({ prompt, refs: useRefs, aspect }),
    usd: model.usd,
  };
}

export function videoRequest(key, { prompt, image, aspect, seconds, silent = false }) {
  const model = videoModel(key);
  if (!model) return null;
  const fitted = fitSeconds(key, seconds);
  return {
    key,
    id: model.i2v,
    input: model.build({ prompt, image, aspect, seconds: fitted, silent }),
    usd: round(model.usd_per_sec * fitted),
    seconds: fitted,
  };
}

// The model to try next once one has refused or failed.
export function nextImageModel(key, tried = []) {
  let next = imageModel(key)?.fallback || '';
  const seen = new Set([key, ...tried]);
  while (next && seen.has(next)) next = imageModel(next)?.fallback || '';
  if (next) return next;
  return ['nano_banana', 'seedream_45'].find((item) => !seen.has(item)) || '';
}

export function nextVideoModel(key, tried = []) {
  let next = videoModel(key)?.fallback || '';
  const seen = new Set([key, ...tried]);
  while (next && seen.has(next)) next = videoModel(next)?.fallback || '';
  if (next) return next;
  return seen.has('minimax_h3') ? '' : 'minimax_h3';
}

// What the browser and the director see of the bench: no builders, no ids.
export function catalog() {
  const strip = (map, kind) =>
    Object.entries(map).map(([key, model]) => ({
      key,
      kind,
      label: model.label,
      vendor: model.vendor,
      tier: model.tier,
      tags: model.tags,
      best_for: model.best_for,
      usd: model.usd ?? null,
      credits: model.credits ?? null,
      usd_per_sec: model.usd_per_sec ?? null,
      durations: model.durations || null,
      audio: Boolean(model.audio),
      edits: kind === 'image' ? Boolean(model.edit) : true,
      endpoint: kind === 'image' ? model.edit || model.t2i : model.i2v,
    }));

  return {
    image_models: strip(IMAGE_MODELS, 'image'),
    video_models: strip(VIDEO_MODELS, 'video'),
    directions: Object.entries(DIRECTIONS).map(([key, item]) => ({ key, ...item })),
    platforms: PLATFORMS,
    aspects: ASPECTS,
    aspect_specs: ASPECT_SPECS,
    ctas: CTAS,
  };
}

export function modelLabels() {
  const labels = {};
  for (const [key, model] of Object.entries(IMAGE_MODELS)) labels[key] = model.label;
  for (const [key, model] of Object.entries(VIDEO_MODELS)) labels[key] = model.label;
  return labels;
}
