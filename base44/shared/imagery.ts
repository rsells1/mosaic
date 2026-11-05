import { MODELS } from './models.ts';
import { falPoll, falRun, storeFile } from './fal.ts';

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
    ? `They hold the product from reference 2 in one hand, turned enough to read clearly. The product is exactly as in that photo: same shape, packaging, printing and colours, unchanged. Never redraw, rewrite, crop or invent any text or label on it.`
    : `They hold ${product?.title ? `a ${product.title}` : 'the product'} in one hand, turned enough to read clearly.`;

  return [
    'Vertical 9:16 opening frame of a user generated video ad, shot on a phone front camera at arm’s length.',
    person,
    productLine,
    product?.description ? `What it is: ${product.description}.` : '',
    benefits ? `What it does: ${benefits}.` : '',
    hook ? `The energy of the moment, do not render these words: ${hook}.` : '',
    `Brand feel: ${tone}.`,
    'Chest-up framing, camera slightly above eye level, they are mid-sentence looking straight into the lens, mouth relaxed and open, natural blink, real skin texture.',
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
    'Exactly one person in the frame, standing alone, holding only the product. No phone, no phone case, no selfie stick, no mirror, no reflection, no second person, no duplicated face, no extra hands, nothing crossing the bottom corners. No on-screen text, no captions, no watermarks, no extra logos, no collage, no split screen. No added labels, stickers or packaging text on the product.',
  ]
    .filter(Boolean)
    .join(' ');
}

// Returns {pending} while the render is queued, or {url, cost_usd}.
export async function generateUgcFrame({
  client,
  creator,
  portrait,
  product,
  script,
  brand,
  name,
  setting,
  environment,
  framing,
  shot,
  fixes,
  waitMs = 20000,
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
    const made = await falRun(
      MODELS.portrait.id,
      { prompt, image_size: MODELS.portrait.image_size, num_images: 1 },
      waitMs
    );
    if (made.pending) return { pending: made.pending };
    return {
      url: await storeFile(client, made.url, name),
      cost_usd: MODELS.portrait.usd_per_image,
    };
  }

  let out;
  try {
    out = await falRun(
      MODELS.still.id,
      { prompt, image_urls: refs, image_size: MODELS.still.image_size, num_images: 1 },
      waitMs
    );
  } catch (error) {
    out = await falRun(
      MODELS.still.fallback.id,
      { prompt, image_url: refs[0], strength: 0.7, num_images: 1 },
      waitMs
    );
  }

  if (out.pending) return { pending: out.pending };
  if (!out.url) throw new Error('That ad photo came back empty.');

  return {
    url: await storeFile(client, out.url, name),
    cost_usd: round(MODELS.still.usd_per_image),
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

const CAPTION_PLACE = {
  top: 'Place the headline in the upper part of the frame, above their eyes and clear of the face.',
  bottom:
    'Place the headline in the lower third of the frame, clear of the face and the product, no band or box behind it.',
};

// The kit's own headline face, so the type in the ad is the brand's type.
export function brandHeadingFont(brand) {
  const details = Array.isArray(brand?.font_details) ? brand.font_details : [];
  const heading =
    details.find((item) => /head|display|title|primary/i.test(String(item?.role || ''))) ||
    details[0];
  const family = String(heading?.family || (Array.isArray(brand?.fonts) ? brand.fonts[0] : '') || '');
  return family.trim();
}

export function imageAdPrompt({
  creator,
  product,
  brand,
  headline,
  caption_style,
  hasProduct,
  fontFamily,
  accent,
}) {
  const brief = product?.brief || {};
  const tone = brand?.tone || brief.tone || 'warm, candid, natural';
  const benefit = Array.isArray(brief.benefits) ? String(brief.benefits[0] || '') : '';
  const words = String(headline || '').trim().replace(/\s+/g, ' ').slice(0, 90);
  const font = String(fontFamily || brandHeadingFont(brand)).trim();

  const person =
    'Reference 1 is the creator exactly as shot from this angle: keep this exact person — same face, same hair, same skin tone, same features, same build.';

  const productLine = hasProduct
    ? 'Reference 2 is the product photo. The object in their hand is that exact product, unchanged: same shape, same packaging, same printing, same colours, same proportions. Never redraw, rewrite, add or invent any text or label on it. It is a real object in the scene, not a pasted picture.'
    : `They present ${product?.title || 'the product'} to the camera at chest height.`;

  return [
    'Vertical 9:16 social media ad photograph, a single frame shot on a phone.',
    person,
    productLine,
    product?.title ? `The product is ${product.title}.` : '',
    benefit ? `Product benefit to convey visually: ${benefit}.` : '',
    `Brand feel: ${tone}.`,
    'Chest-up framing, honest eye contact with the lens, relaxed confident expression, natural skin texture, real hands.',
    'Setting: a real, lived-in home interior with soft daylight from one side and a gentle shadow on the wall. Slightly imperfect and candid, not a studio.',
    'Photorealistic, phone camera look, natural colour, light grain.',
    words
      ? `The frame carries one headline, rendered as real typography: "${words}". Spell every word exactly as written, letter for letter, and add no other words anywhere. Set it in the brand's headline typeface${font ? `, ${font}` : ''}: bold weight, tight tracking, two lines at most${accent ? `, filled ${accent}` : ', white'}, soft drop shadow so it stays readable. ${CAPTION_PLACE[caption_style] || CAPTION_PLACE.top}`
      : 'No text, no captions, no letters or numbers anywhere in the frame.',
    'Exactly one person in the frame, standing alone. The only thing in their hand is the product. No phone, no phone case, no selfie stick, no mirror, no reflection, no second person, no duplicated face, no extra hands, no hand or arm crossing the bottom corners. No logos, no watermarks, no collage, no split screen. Apart from the headline, no added type anywhere: the product keeps only the lettering it already has in the photo, nothing new, nothing redrawn.',
  ]
    .filter(Boolean)
    .join(' ');
}

export async function generateImageAd({
  client,
  creator,
  angle,
  product,
  brand,
  headline,
  caption_style,
  font,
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
    const refs = [creatorRef, productRef].filter(Boolean);

    const prompt = imageAdPrompt({
      creator,
      product,
      brand,
      headline,
      caption_style,
      hasProduct: Boolean(productRef),
      fontFamily: font,
      accent: Array.isArray(brand?.palette) ? brand.palette[0]?.hex || '' : '',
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