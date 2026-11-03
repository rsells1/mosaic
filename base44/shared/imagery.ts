import { MODELS } from './models.ts';
import { falRun, storeFile } from './fal.ts';

// The imagery layer: one vertical picture ad per script, built from the
// product photography the user already gave us. The words of the hook are
// only a mood cue — the model never renders lettering.
export function stillPrompt(product, script, brand) {
  const brief = product?.brief || {};
  const hook = String(script?.hook || '').trim();
  const benefits = Array.isArray(brief.benefits) ? brief.benefits.slice(0, 3).join(', ') : '';
  const tone = brand?.tone || brief.tone || 'clean, modern, warm';

  return [
    `Vertical 9:16 social feed ad photograph for ${product?.title || 'a product'}.`,
    product?.description ? `What it is: ${product.description}.` : '',
    benefits ? `What it does: ${benefits}.` : '',
    hook ? `The mood of the ad (do not render these words): ${hook}.` : '',
    `Brand feel: ${tone}.`,
    'Composition: the product is the hero, sitting in the lower two thirds of the frame, with calm empty space in the upper third where a headline will sit.',
    'Styled on a warm neutral surface or held in a real home setting, soft daylight from one side, gentle contact shadow, shallow depth of field.',
    'The product itself stays exactly as in the reference photo: same shape, same label, same colours, same packaging. Only the scene around it changes.',
    'Photorealistic, shot on a phone. No added text, no added logos, no watermarks, no typography, no captions anywhere in the frame.',
  ]
    .filter(Boolean)
    .join(' ');
}

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

// Returns {pending} while the render is still queued, or {url, cost_usd}.
export async function generateAdStill({ client, product, script, brand, name, waitMs = 20000 }) {
  const photos = (Array.isArray(product?.images) ? product.images : []).filter(Boolean);
  const photo = photos[0] || '';
  const prompt = stillPrompt(product, script, brand);

  if (!photo) {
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
      {
        prompt,
        image_urls: [photo],
        image_size: MODELS.still.image_size,
        num_images: 1,
      },
      waitMs
    );
  } catch (error) {
    out = await falRun(
      MODELS.still.fallback.id,
      { prompt, image_url: photo, strength: 0.72, num_images: 1 },
      waitMs
    );
  }

  if (out.pending) return { pending: out.pending };
  if (!out.url) throw new Error('That ad still came back empty.');

  return {
    url: await storeFile(client, out.url, name),
    cost_usd: round(MODELS.still.usd_per_image),
  };
}