import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { falImage } from '../../shared/fal.ts';

const KINDS = ['creator', 'product'];

function creatorPrompt(creator) {
  const look =
    creator.look ||
    `A friendly content creator who makes videos about ${creator.tagline || 'everyday products'}`;
  return [
    'Vertical selfie-style portrait photograph of an AI content creator, shot on a phone front camera at home.',
    `Subject: ${look}.`,
    creator.tagline ? `They make videos about: ${creator.tagline}.` : '',
    creator.voice_style ? `Their on-camera energy: ${creator.voice_style}` : '',
    'Natural window light, uncluttered domestic background, realistic skin texture, relaxed expression, looking at the camera.',
    'No text, no logos, no watermarks, nothing with lettering in frame. Photorealistic, candid, not a studio headshot.',
  ]
    .filter(Boolean)
    .join(' ');
}

function productPrompt(product) {
  const brief = product.brief || {};
  const benefits = Array.isArray(brief.benefits) ? brief.benefits.slice(0, 3).join(', ') : '';
  return [
    `Product photograph of ${product.title || 'a product'}.`,
    product.description ? `${product.description}.` : '',
    benefits ? `Key qualities: ${benefits}.` : '',
    brief.tone ? `Brand feel: ${brief.tone}.` : '',
    'One product centred on a warm neutral surface, soft daylight from the side, gentle contact shadow, shallow depth of field, photorealistic e-commerce still life.',
    'The packaging is plain and unbranded: a solid colour label with at most one small stylised illustration, and absolutely no letters, no numbers, no words, no logos anywhere in the frame. No people, no hands.',
  ]
    .filter(Boolean)
    .join(' ');
}

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const kind = String(data.kind || '').trim();
    const id = String(data.id || '').trim();

    if (!KINDS.includes(kind) || !id) {
      return Response.json({ error: 'Send a creator or product id.' }, { status: 400 });
    }

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    if (kind === 'creator') {
      const creator = await db.Creator
        .get(id)
        .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
      if (!creator) return Response.json({ error: 'Creator not found.' }, { status: 404 });

      const url = await falImage(creatorPrompt(creator), 'portrait_16_9');
      const record = await db.Creator.update(id, { avatar_image: url });
      return Response.json({ url, creator: record });
    }

    const product = await db.Product
      .get(id)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!product) return Response.json({ error: 'Product not found.' }, { status: 404 });

    const url = await falImage(productPrompt(product), 'square_hd');
    const existing = Array.isArray(product.images) ? product.images : [];

    const record = await db.Product.update(id, {
      images: [url, ...existing].slice(0, 6),
    });
    return Response.json({ url, product: record });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}