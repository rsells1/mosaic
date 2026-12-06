import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readCasting, readSeconds } from '../../shared/casting.ts';
import {
  CRITIC_SCHEMA,
  FORMATS,
  TREATMENT_SCHEMA,
  applyFixes,
  beatCount,
  criticPrompt,
  directorPrompt,
  normaliseAds,
} from '../../shared/ugcDirector.ts';
import { askOpus } from '../../shared/opus.ts';

// The orchestration model: the director and its review pass both run on the
// strongest reasoning model, because this pass decides the whole ad.
const DIRECTOR_MODEL = 'claude_opus_5_5';

function parseResult(result) {
  if (!result) return {};
  if (typeof result === 'string') {
    try {
      return JSON.parse(result);
    } catch (error) {
      return {};
    }
  }
  return result;
}

// The director writes the ad: who speaks, what they say, what they do, the room,
// and what the silent product inserts show. Nothing is drawn until the user has
// read that direction and approved it.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const format = FORMATS[data.format] ? data.format : 'problem_solution';

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    // An image the user already made can seed the project: it carries the
    // product, the creator and the picture every video should start from.
    const imageAd = data.image_ad_id
      ? await db.ImageAd.get(data.image_ad_id).catch(() => null)
      : null;
    const productId = imageAd?.product_id || data.product_id;
    if (!productId) return Response.json({ error: 'Pick a product first.' }, { status: 400 });

    const product = await db.Product
      .get(productId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!product) return Response.json({ error: 'Product not found.' }, { status: 404 });

    const creatorId = data.creator_id || imageAd?.creator_id || '';
    const creator = creatorId ? await db.Creator.get(creatorId).catch(() => null) : null;

    const casting = readCasting(data.casting);
    const seconds = readSeconds(data.target_seconds);

    const project = await db.Project.create({
      product_id: product.id,
      name: product.title || 'Untitled product',
      format,
      creator_id: creatorId,
      aspect_ratio: '9:16',
      target_seconds: seconds,
      frame_url: imageAd?.image_url || '',
      status: 'draft',
      casting,
      template_id: String(data.template_id || ''),
    });

    const brand = product.brand_id
      ? await db.Brand.get(product.brand_id).catch(() => null)
      : null;

    const photos = (Array.isArray(product.images) ? product.images : []).filter(Boolean);
    const beats = beatCount(seconds);

    const prompt = directorPrompt({
      product,
      brand,
      creator,
      format,
      casting,
      seconds,
      words: Math.round(seconds * 2.5),
      hasPhotos: photos.length > 0,
    });

    // The user's own Opus key first; Opus through the platform if that call fails.
    const ask = (text, schema) =>
      askOpus({ prompt: text, schema }).catch(() =>
        base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: text,
          model: DIRECTOR_MODEL,
          response_json_schema: schema,
        })
      );

    const draft = parseResult(await ask(prompt, TREATMENT_SCHEMA));

    // The review pass: a second, cheap look that rewrites the weakest beat of
    // each ad before a single frame is paid for.
    let reviewed = draft;
    try {
      const critique = parseResult(await ask(criticPrompt(draft), CRITIC_SCHEMA));
      if (Array.isArray(critique?.fixes) && critique.fixes.length > 0) {
        reviewed = applyFixes(draft, critique.fixes);
      }
    } catch (error) {
      reviewed = draft;
    }

    const ads = normaliseAds(reviewed, seconds);
    if (ads.length === 0) {
      return Response.json({ error: 'The director came back empty. Try again.' }, { status: 502 });
    }

    const scripts = await db.Script.bulkCreate(
      ads.map((ad) => ({
        project_id: project.id,
        angle: ad.angle,
        hook: ad.hook,
        alt_hook: ad.alt_hook,
        body: ad.body,
        cta: ad.cta,
        scenes: ad.scenes,
        selected: true,
      }))
    );

    // The image now belongs to the project it seeded.
    if (imageAd?.id) {
      await db.ImageAd.update(imageAd.id, { project_id: project.id }).catch(() => {});
    }

    return Response.json({ project, scripts });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}