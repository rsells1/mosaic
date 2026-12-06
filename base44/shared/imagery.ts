import { MODELS } from './models.ts';
import { falPoll, falRun, storeFile } from './fal.ts';
import { imageAdPrompt as adCreativePrompt } from './adCreative.ts';

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

// The ad photo. Every ad starts with one vertical 9:16 frame of the chosen AI
// creator holding the product. It is the picture layer of the ad and the first
// frame the UGC video model animates, so both layers share one look and the
// video never has to invent a scene from text.
const HOME_SETTING =
  'Setting: a real, lived-in home interior with soft daylight from one side and a gentle shadow on the wall. Slightly imperfect and candid, not a studio.';

// The Setting control on the casting page. Anything else is the creator's own space.
const CAST_SETTINGS = {
  bathroom:
    'Setting: a real, lived-in home bathroom with soft daylight from one side, towels and a tiled wall behind them. Slightly imperfect and candid, not a studio.',
  kitchen:
    'Setting: a real, lived-in home kitchen with soft daylight from one side and a counter behind them. Slightly imperfect and candid, not a studio.',
  street:
    'Setting: outdoors on a quiet city street in natural daylight, with a softly blurred background. Candid, not a studio.',
};

export function ugcFramePrompt({
  creator,
  product,
  script,
  brand,
  hasCreator,
  hasProduct,
  setting,
  environment,
  framing,
  shot,
  fixes,
}) {
  const brief = product?.brief || {};
  const hook = String(script?.hook || '').trim();
  const benefits = Array.isArray(brief.benefits) ? brief.benefits.slice(0, 3).join(', ') : '';
  const tone = brand?.tone || brief.tone || 'warm, candid, natural';

  const person = hasCreator
    ? 'Reference 1 is the creator: keep this exact person — same face, same hair, same skin tone, same features. Do not restyle or beautify them.'
    : `The person: ${creator?.look || creator?.tagline || 'a friendly content creator'}${creator?.vibe ? `, ${creator.vibe} energy` : ''}.`;

  const productLine = hasProduct
    ? `They hold the product from reference 2 in one hand, turned enough to read clearly. The product keeps that product's real shape, packaging and colours, and the printing that belongs to its packaging, unchanged: never redraw, rewrite, crop or invent any text or label on it. Anything stuck onto or laid over the product in that photo that is not part of the packaging itself — a promotional sticker, a "new" or mini-size callout, a sale flash, a price tag, a review star burst — is not in the picture: leave all of it out, so the pack reads as the plain product it is.`
    : `They hold ${product?.title ? `a ${product.title}` : 'the product'} in one hand, turned enough to read clearly, with no promotional stickers, badges or price tags on it.`;

  return [
    'Vertical 9:16 frame from a user generated video ad, filmed handheld on a phone in a real home, nobody addressing the camera.',
    person,
    productLine,
    product?.description ? `What it is: ${product.description}.` : '',
    benefits ? `What it does: ${benefits}.` : '',
    hook ? `The energy of the moment, do not render these words: ${hook}.` : '',
    `Brand feel: ${tone}.`,
    'Camera slightly above eye level, they are caught mid-action with the product, hands busy, eyes on what their hands are doing or a natural glance to the lens, mouth relaxed and closed because they are not speaking, real skin texture.',
    environment
      ? `Setting: ${environment}. Slightly imperfect and candid, not a studio.`
      : CAST_SETTINGS[setting] || HOME_SETTING,
    shot && shot.total > 1
      ? `This is cut ${shot.index} of ${shot.total} of the same ad: the same person, the same product, filmed later in a different room.`
      : '',
    framing ? `Framing: ${framing}` : '',
    fixes?.length
      ? `An earlier attempt at this photo was rejected: ${fixes.join('; ')}. This photo has to be free of all of that.`
      : '',
    'Photorealistic, phone camera look, natural colour, light grain.',
    'Exactly one person in the frame, standing alone, holding only the product — no other product, package or branded item anywhere in the frame, and never a different colour, flavour or version of it. No phone, no phone case, no selfie stick, no mirror, no reflection, no second person, no duplicated face, no extra hands, nothing crossing the bottom corners. No on-screen text, no captions, no watermarks, no extra logos, no collage, no split screen. On the product only the printing that belongs to its packaging: no promotional stickers, badges, price tags, sale flashes or added packaging text.',
  ]
    .filter(Boolean)
    .join(' ');
}

// One scene, ready to send: the model, its input and what the picture costs.
// The renderer starts a whole board of these at once, so it builds the request
// itself instead of waiting for one picture per tick.
export function ugcFrameRequest({
  creator,
  portrait,
  product,
  script,
  brand,
  setting,
  environment,
  framing,
  shot,
  fixes,
}) {
  const creatorRef = portrait || creator?.avatar_image || '';
  const photos = (Array.isArray(product?.images) ? product.images : []).filter(Boolean);
  const refs = [creatorRef, photos[0] || ''].filter(Boolean);
  const prompt = ugcFramePrompt({
    creator,
    product,
    script,
    brand,
    hasCreator: Boolean(creatorRef),
    hasProduct: Boolean(photos[0]),
    setting,
    environment,
    framing,
    shot,
    fixes,
  });

  if (refs.length === 0) {
    return {
      model: MODELS.portrait.id,
      input: { prompt, image_size: MODELS.portrait.image_size, num_images: 1 },
      ref: '',
      cost_usd: MODELS.portrait.usd_per_image,
    };
  }

  return {
    model: MODELS.still.id,
    input: { prompt, image_urls: refs, image_size: MODELS.still.image_size, num_images: 1 },
    ref: refs[0],
    cost_usd: round(MODELS.still.usd_per_image),
  };
}

// Returns {pending} while the render is queued, or {url, cost_usd}.
export async function generateUgcFrame({ client, name, waitMs = 20000, ...scene }) {
  const request = ugcFrameRequest(scene);

  let out;
  try {
    out = await falRun(request.model, request.input, waitMs);
  } catch (error) {
    if (!request.ref) throw error;
    out = await falRun(
      MODELS.still.fallback.id,
      { prompt: request.input.prompt, image_url: request.ref, strength: 0.7, num_images: 1 },
      waitMs
    );
  }

  if (out.pending) return { pending: out.pending };
  if (!out.url) throw new Error('That ad photo came back empty.');

  return {
    url: await storeFile(client, out.url, name),
    cost_usd: request.cost_usd,
  };
}

// --- The clean pack shot --------------------------------------------------
// Shop photography often carries a promo sticker laid over the pack: a "new"
// burst, a mini-size callout, a sale tag. Every image and video model copies
// whatever is in the picture it is handed, so the sticker ends up in every scene
// and then trips the review. The pack is cleaned once, before the storyboard is
// drawn, and the whole board works from that clean photo.
export const PACK_CLEAN_PROMPT = [
  'Edit this product photo into the same product photo, with the packaging left exactly as it is.',
  'Remove anything stuck onto or laid over the pack that is not printed on the packaging itself: a promotional sticker, a "new" or mini-size callout, a sale flash, a price tag, a review star burst or a promo badge. Take it out cleanly and rebuild the packaging surface and the label underneath it.',
  'Keep everything else identical: the same product, the same angle, the same framing, the same label and every printed word letter for letter, the same colours and background, sharp and photorealistic.',
  'No text added, no text rewritten, no crop, no restyle, no people.',
].join(' ');

// Returns {pending} while the edit is queued, or {url, cost_usd}. A photo
// already free of stickers comes back as the same clean pack.
export async function cleanPackShot({ client, photo, name, pending, waitMs = 25000 }) {
  const out = pending
    ? await falPoll(pending, waitMs)
    : await falRun(
        MODELS.pack.id,
        {
          prompt: PACK_CLEAN_PROMPT,
          image_urls: [photo],
          num_images: 1,
          aspect_ratio: MODELS.pack.aspect_ratio,
        },
        waitMs
      );

  if (out.pending) return { pending: out.pending };
  if (!out.url) throw new Error('That product photo could not be cleaned.');

  return {
    url: await storeFile(client, out.url, name),
    cost_usd: round(MODELS.pack.usd_per_image),
  };
}

// --- Creator angles -------------------------------------------------------
// Three more views of the same person, edited from the front portrait so the
// identity never drifts. The library shows them, and the render models get
// them as identity references.

export const ANGLE_KINDS = ['three_quarter_left', 'three_quarter_right', 'profile'];

const ANGLE_TURN = {
  three_quarter_left:
    'Turn them a quarter turn to their right so their left side reads at a three-quarter angle, eyes still on the lens.',
  three_quarter_right:
    'Turn them a quarter turn to their left so their right side reads at a three-quarter angle, eyes still on the lens.',
  profile: 'Turn them to a near side profile, looking just past the lens, chin level.',
};

export function anglePrompt(creator, kind) {
  return [
    'Edit the reference photo into a new photo of the very same person from a different angle.',
    'Keep this exact individual: identical face, eyes, nose, mouth, hair, skin tone, build and clothing. Do not restyle, beautify, age or otherwise change who this is.',
    creator?.vibe ? `On-camera energy: ${creator.vibe}.` : '',
    ANGLE_TURN[kind] || ANGLE_TURN.three_quarter_left,
    'Same plain home background and same soft natural window light as the reference, vertical 9:16, head and shoulders only, relaxed friendly expression, realistic skin texture, phone camera look.',
    'Their hands and arms are out of frame and nothing is held in front of them.',
    'One person only, alone in the frame. Nothing else appears in the picture: no phone, no phone case, no hand, no arm, no mirror, no reflection, no second person, no duplicated face. No text, no logos, no watermark.',
  ]
    .filter(Boolean)
    .join(' ');
}

export async function renderAngle({ client, creator, kind, waitMs = 20000 }) {
  const ref = creator?.avatar_image || '';
  if (!ref) throw new Error('This creator needs a front portrait first.');

  const out = await falRun(
    MODELS.edit.id,
    {
      prompt: anglePrompt(creator, kind),
      image_urls: [ref],
      image_size: MODELS.edit.image_size,
      num_images: 1,
    },
    waitMs
  );
  if (out.pending) return { pending: out.pending };
  if (!out.url) throw new Error('That angle came back empty.');

  return {
    url: await storeFile(client, out.url, `${creator.id}-angle-${kind}`),
    cost_usd: MODELS.edit.usd_per_image,
  };
}

// --- Image-first UGC ------------------------------------------------------
// One vertical photo ad: the creator (from the angle the user picked) holding
// the product, with an optional headline rendered as real type in the frame.

// The kit's own headline face, so the type in the ad is the brand's type.
export function brandHeadingFont(brand) {
  const details = Array.isArray(brand?.font_details) ? brand.font_details : [];
  const heading =
    details.find((item) => /head|display|title|primary/i.test(String(item?.role || ''))) ||
    details[0];
  const family = String(heading?.family || (Array.isArray(brand?.fonts) ? brand.fonts[0] : '') || '');
  return family.trim();
}

// The ad frame itself is designed in adCreative.ts, which turns the brand kit's
// palette and type into one of four layouts and hands back the whole direction.
export function imageAdPrompt({ layout, creator, product, brand, headline, subline, badge, pills, hasProduct }) {
  return adCreativePrompt({
    layout,
    creator,
    product,
    brand,
    headline: headline || '',
    subline: subline || '',
    badge: badge || '',
    pills: Array.isArray(pills) ? pills : [],
    hasProduct,
  });
}

export async function generateImageAd({
  client,
  creator,
  angle,
  product,
  brand,
  headline,
  subline,
  badge,
  pills,
  layout,
  name,
  pending,
  waitMs = 30000,
}) {
  const creatorRef = angle || creator?.avatar_image || '';

  let out;
  if (pending) {
    out = await falPoll(pending, waitMs);
  } else {
    // The selected pack shot is what the ad is about, and shops often refuse a
    // second fetch of their files, so the render works from our own copy.
    const photo = (Array.isArray(product?.images) ? product.images : []).filter(Boolean)[0] || '';
    const productRef = photo ? await storeFile(client, photo, `${name}-product`) : '';

    // The kit's own palette and type drive the design direction in words. Its
    // downloaded artwork is not sent as an image reference: shop banners carry
    // their own prices and slogans, and the model copies that type into the ad
    // instead of the headline it was given.
    const refs = [creatorRef, productRef].filter(Boolean);

    const prompt = imageAdPrompt({
      layout,
      creator,
      product,
      brand,
      headline,
      subline,
      badge,
      pills,
      hasProduct: Boolean(productRef),
      styleRefs: [],
    });

    out = await falRun(
      MODELS.imageAd.id,
      {
        prompt,
        image_urls: refs,
        num_images: 1,
        aspect_ratio: MODELS.imageAd.aspect_ratio,
      },
      waitMs
    );
  }

  if (out.pending) return { pending: out.pending };
  if (!out.url) throw new Error('That image ad came back empty.');

  return {
    url: await storeFile(client, out.url, name),
    cost_usd: round(MODELS.imageAd.usd_per_image),
  };
}