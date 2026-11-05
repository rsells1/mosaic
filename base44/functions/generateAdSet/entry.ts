import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { brandHeadingFont } from '../../shared/imagery.ts';
import { AD_LAYOUTS } from '../../shared/adCreative.ts';
import { writeAdSetCopy } from '../../shared/adCopywriter.ts';
import { CREDITS_PER_IMAGE, getBalance, isUnlimited } from '../../shared/credits.ts';

// Four ready-to-post image ads for a project, so something is in hand while the
// videos render. The four are four different layouts — a big-type hook, a proof
// card, three reasons, an offer burst — so the set covers the shapes that
// actually run in a feed, all set in the brand kit's own colours and type.
const COUNT = 4;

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

    // The hooks carry the voice of the ads already written for this project, so
    // the image ads say something in the same register as the videos.
    const hooks = [scripts[0]?.hook, scripts[1]?.hook].map((item) => String(item || ''));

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

    // One writer pass for the whole set, so each layout gets its own job and no
    // two ads say the same line.
    const copySet = await writeAdSetCopy({ client, product, brand, hooks });

    const ads = [];
    for (let index = 0; index < COUNT; index += 1) {
      const layout = AD_LAYOUTS[index] || 'hook';
      const copy = copySet[layout];

      const ad = await base44.entities.ImageAd.create({
        product_id: product.id,
        creator_id: creator?.id || '',
        project_id: projectId,
        angle_image: angles.length ? angles[index % angles.length] : '',
        layout,
        headline: copy.headline,
        subline: copy.subline,
        badge: copy.badge,
        pills: copy.pills,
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