import { MODELS } from './models.ts';
import { falRun, storeFile } from './fal.ts';

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

// The ad photo. Every ad starts with one vertical 9:16 frame of the chosen AI
// creator holding the product. It is the picture layer of the ad and the first
// frame the UGC video model animates, so both layers share one look and the
// video never has to invent a scene from text.
export function ugcFramePrompt({ creator, product, script, brand, hasCreator, hasProduct }) {
  const brief = product?.brief || {};
  const hook = String(script?.hook || '').trim();
  const benefits = Array.isArray(brief.benefits) ? brief.benefits.slice(0, 3).join(', ') : '';
  const tone = brand?.tone || brief.tone || 'warm, candid, natural';

  const person = hasCreator
    ? 'Reference 1 is the creator: keep this exact person — same face, same hair, same skin tone, same features. Do not restyle or beautify them.'
    : `The person: ${creator?.look || creator?.tagline || 'a friendly content creator'}${creator?.vibe ? `, ${creator.vibe} energy` : ''}.`;

  const productLine = hasProduct
    ? `They hold the product from reference 2 in one hand, label facing the lens. The product keeps its exact shape, packaging, label and colours from the reference.`
    : `They hold ${product?.title ? `a ${product.title}` : 'the product'} in one hand, label facing the lens.`;

  return [
    'Vertical 9:16 opening frame of a user generated video ad, shot on a phone front camera at arm’s length.',
    person,
    productLine,
    product?.description ? `What it is: ${product.description}.` : '',
    benefits ? `What it does: ${benefits}.` : '',
    hook ? `The energy of the moment, do not render these words: ${hook}.` : '',
    `Brand feel: ${tone}.`,
    'Chest-up framing, camera slightly above eye level, they are mid-sentence looking straight into the lens, mouth relaxed and open, natural blink, real skin texture.',
    'Setting: a real, lived-in home interior with soft daylight from one side and a gentle shadow on the wall. Slightly imperfect and candid, not a studio.',
    'Photorealistic, phone camera look, natural colour, light grain. No on-screen text, no captions, no watermarks, no extra logos, no collage, no split screen.',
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