import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { brandHeadingFont } from '../../shared/imagery.ts';
import { CREDITS_PER_IMAGE, getBalance, isUnlimited } from '../../shared/credits.ts';

// Four ready-to-post image ads for a project, so something is in hand while the
// videos render. Each one uses the brand kit's headline face and the same
// creator and product as the video.
const COUNT = 4;

const clean = (text, max = 60) =>
  String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const PLACES = ['top', 'bottom', 'top', 'none'];

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const projectId = String(data.project_id || '');
    if (!projectId) return Response.json({ error: 'Pick a project first.' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to make image ads.' }, { status: 401 });

    const client = base44.asServiceRole;
    const db = client.entities;
    const unlimited = isUnlimited(user);

    const project = await db.Project.get(projectId).catch(() => null);
    if (!project) return Response.json({ error: 'That project is gone.' }, { status: 404 });

    const product = project.product_id
      ? await db.Product.get(project.product_id).catch(() => null)
      : null;
    if (!product) return Response.json({ error: 'Add a product to this project first.' }, { status: 400 });

    const brand = product.brand_id
      ? await db.Brand.get(product.brand_id).catch(() => null)
      : null;
    const creator = project.creator_id
      ? await db.Creator.get(project.creator_id).catch(() => null)
      : null;

    const scriptPage = await db.Script
      .filter({ project_id: projectId }, { limit: 4 })
      .catch(() => ({ items: [] }));
    const scripts = Array.isArray(scriptPage) ? scriptPage : scriptPage.items || [];

    const brief = product.brief || {};
    const benefits = Array.isArray(brief.benefits) ? brief.benefits : [];

    const ideas = [
      scripts[0]?.hook,
      scripts[1]?.hook,
      brand?.tagline,
      benefits[0],
      benefits[1],
      scripts[0]?.cta,
      ...benefits.slice(2),
    ]
      .map((item) => clean(item))
      .filter(Boolean);

    const headlines = [];
    ideas.forEach((idea) => {
      if (headlines.length >= COUNT) return;
      if (headlines.some((text) => text.toLowerCase() === idea.toLowerCase())) return;
      headlines.push(idea);
    });

    const title = clean(product.title, 36) || 'it';
    [`Meet ${title}`, `Why ${title}?`, `${title}, honestly`, `Try ${title}`].forEach((idea) => {
      if (headlines.length >= COUNT) return;
      if (!headlines.includes(idea)) headlines.push(idea);
    });

    const angles = [
      creator?.avatar_image,
      ...(Array.isArray(creator?.angle_images) ? creator.angle_images : []),
    ].filter(Boolean);

    const font = brandHeadingFont(brand);
    const cost = COUNT * CREDITS_PER_IMAGE;
    const balance = await getBalance(client);

    if (!unlimited && balance < cost) {
      return Response.json(
        { error: `You need ${cost} credits for 4 image ads.`, balance },
        { status: 400 }
      );
    }

    const ads = [];
    for (let index = 0; index < COUNT; index += 1) {
      const ad = await base44.entities.ImageAd.create({
        product_id: product.id,
        creator_id: creator?.id || '',
        project_id: projectId,
        angle_image: angles.length ? angles[index % angles.length] : '',
        headline: headlines[index] || '',
        caption_style: PLACES[index] || 'top',
        font,
        status: 'rendering',
      });

      if (!unlimited) {
        await db.CreditLedger.create({
          delta: -CREDITS_PER_IMAGE,
          reason: 'reserve',
          job_id: ad.id,
          note: 'Reserved for one image ad',
        });
      }

      ads.push(ad);
    }

    return Response.json({ ads, balance: await getBalance(client) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}