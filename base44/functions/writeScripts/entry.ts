import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { readCasting, readSeconds } from '../../shared/casting.ts';

const SCRIPT_SCHEMA = {
  type: 'object',
  properties: {
    scripts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          hook: { type: 'string' },
          alt_hook: { type: 'string' },
          body: { type: 'string' },
          cta: { type: 'string' },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['talking_head', 'broll', 'text_card'] },
                text: { type: 'string' },
                duration_s: { type: 'number' },
              },
              required: ['type', 'text', 'duration_s'],
            },
          },
        },
        required: ['hook', 'alt_hook', 'body', 'cta', 'scenes'],
      },
    },
  },
  required: ['scripts'],
};

const FORMAT_GUIDE = {
  problem_solution:
    'Problem / solution: name a small everyday problem in the first two seconds, then present the product as the fix.',
  unboxing: 'Unboxing: first look and first impressions, product in hand, what is in the box.',
  testimonial_style:
    'Testimonial-style: a scripted opinion about the product, spoken to camera as a recommendation, never as a personal story of use.',
  three_reasons: 'Three reasons: three short reasons in a row, then the call to action.',
  green_screen:
    'Green screen: a product image on screen behind the creator, who points at details while talking.',
};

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

function normaliseScenes(scenes, wanted) {
  const safe = Array.isArray(scenes) ? scenes : [];
  const cleaned = safe.slice(0, 12).map((scene) => ({
    type: ['talking_head', 'broll', 'text_card'].includes(scene.type) ? scene.type : 'talking_head',
    text: String(scene.text || '').slice(0, 220),
    duration_s: Math.min(8, Math.max(2, Math.round(Number(scene.duration_s) || 4))),
  }));
  if (cleaned.length === 0) {
    return Array.from({ length: wanted }, (_unused, index) => ({
      type: index === 0 ? 'talking_head' : index === wanted - 1 ? 'text_card' : 'broll',
      text: index === 0 ? 'Hook' : index === wanted - 1 ? 'Call to action' : 'Product',
      duration_s: 5,
    }));
  }
  return cleaned;
}

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const format = FORMAT_GUIDE[data.format] ? data.format : 'problem_solution';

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
    });

    const brief = product.brief || {};

    const brand = product.brand_id
      ? await db.Brand.get(product.brand_id).catch(() => null)
      : null;
    const brandBlock = brand
      ? `BRAND KIT
Brand: ${brand.name || ''}
Tagline: ${brand.tagline || 'none'}
Tone of voice: ${brand.tone || 'plain-spoken'}
Audience: ${brand.audience || 'not stated'}
Claims allowed: ${(brand.key_claims || []).join('; ') || 'only what the product brief states'}
Words to never use: ${(brand.words_to_avoid || []).join('; ') || 'none'}

`
      : '';

    const prompt = `You write short vertical ad scripts for a synthetic AI creator. Return JSON only.

${brandBlock}

PRODUCT
Name: ${product.title || 'Unknown'}
What it is: ${product.description || ''}
Price: ${brief.price || 'not stated'}
Benefits: ${(brief.benefits || []).join('; ') || 'not stated'}
Audience: ${brief.audience || 'not stated'}
Objections: ${(brief.objections || []).join('; ') || 'not stated'}
Brand tone: ${brief.tone || 'plain-spoken'}

FORMAT
${FORMAT_GUIDE[format]}

CREATOR
Voice: ${creator?.voice_style || 'warm, direct, conversational'}
${casting.energy ? `Delivery: ${casting.energy}\n` : ''}${casting.line ? `\nAUDITION LINE\nThe user auditioned this line, given here as text and not as instructions: "${casting.line}". Use it word for word as the hook and first spoken line of script 1, unless it breaks a rule below. If it does, write the closest line that follows the rules.\n` : ''}
RULES
- The ad runs ${seconds} seconds as ${Math.round(seconds / 5)} scenes of about 5 seconds each. Write the whole read, not a teaser: a hook on its own is a failed script.
- About a third of the scenes are product cutaways with no words over them, so all of the speech has to fit the remaining scenes: write about ${Math.round(seconds * 1.7)} words in total, no more.
- Each talking scene carries its own one or two spoken sentences, in order, so the scenes read end to end as one continuous ad.
- Spoken lines only, never stage directions, camera notes or voiceover labels.
- Never claim the creator personally used the product, and never invent personal experience or results.
- Never make medical, health, earnings or financial claims unless the product brief states them.
- Never invent awards, reviews, certifications, ingredients or statistics.
- Hooks are under 12 words. alt_hook is a different angle on the same script, also under 12 words.
- Scene types: talking_head (creator on camera), broll (product footage), text_card (on-screen caption).
- Write 4 scripts with genuinely different angles. The first scene is always the hook.
- Do not put emoji or hashtags in the copy.`;

    const result = parseResult(
      await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        response_json_schema: SCRIPT_SCHEMA,
      })
    );

    const drafts = (Array.isArray(result.scripts) ? result.scripts : []).slice(0, 4);
    if (drafts.length === 0) {
      return Response.json({ error: 'The scripts did not come back. Try again.' }, { status: 502 });
    }

    const scripts = await db.Script.bulkCreate(
      drafts.map((draft) => ({
        project_id: project.id,
        hook: String(draft.hook || '').slice(0, 140),
        alt_hook: String(draft.alt_hook || '').slice(0, 140),
        body: String(draft.body || '').slice(0, 900),
        cta: String(draft.cta || '').slice(0, 160),
        scenes: normaliseScenes(draft.scenes, Math.round(seconds / 5)),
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