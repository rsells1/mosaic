import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { generateImageAd } from '../../shared/imagery.ts';
import { checkAdText } from '../../shared/qa.ts';
import { AD_LAYOUTS } from '../../shared/adCreative.ts';
import { CREDITS_PER_IMAGE, getBalance, isUnlimited } from '../../shared/credits.ts';

const BUDGET_MS = 50000;

const notFound = () => Response.json({ error: 'Image ad not found.' }, { status: 404 });

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to make an image ad.' }, { status: 401 });

    const client = base44.asServiceRole;
    const db = client.entities;
    const unlimited = isUnlimited(user);

    let ad = null;

    if (data.ad_id) {
      // Second and later polls land here: the render is already in flight.
      ad = await db.ImageAd
        .get(data.ad_id)
        .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
      if (!ad || ad.created_by_id !== user.id) return notFound();
      if (ad.status !== 'rendering') return Response.json({ ad });
    } else {
      const productId = String(data.product_id || '');
      if (!productId) return Response.json({ error: 'Pick a product first.' }, { status: 400 });

      const balance = await getBalance(client);
      if (!unlimited && balance < CREDITS_PER_IMAGE) {
        return Response.json(
          { error: `You need ${CREDITS_PER_IMAGE} credits for an image ad.`, balance },
          { status: 400 }
        );
      }

      ad = await base44.entities.ImageAd.create({
        product_id: productId,
        creator_id: String(data.creator_id || ''),
        angle_image: String(data.angle_image || ''),
        layout: AD_LAYOUTS.includes(data.layout) ? data.layout : 'hook',
        headline: String(data.headline || '').trim().replace(/\s+/g, ' ').slice(0, 90),
        subline: String(data.subline || '').trim().replace(/\s+/g, ' ').slice(0, 60),
        badge: String(data.badge || '').trim().replace(/\s+/g, ' ').slice(0, 16),
        pills: [],
        caption_style: ['top', 'bottom', 'none'].includes(data.caption_style)
          ? data.caption_style
          : 'top',
        font: String(data.font || '').slice(0, 60),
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
    }

    const product = await db.Product.get(ad.product_id).catch(() => null);
    if (!product) throw new Error('That product is no longer available.');

    const creator = ad.creator_id ? await db.Creator.get(ad.creator_id).catch(() => null) : null;
    const brand = product.brand_id
      ? await db.Brand.get(product.brand_id).catch(() => null)
      : null;

    // Every line the frame is supposed to carry, checked after it renders.
    const lines = [ad.headline, ad.subline, ad.badge, ...(Array.isArray(ad.pills) ? ad.pills : [])].filter(
      Boolean
    );

    const render = () =>
      generateImageAd({
        client,
        creator,
        angle: ad.angle_image,
        product,
        brand,
        headline: ad.headline,
        subline: ad.subline,
        badge: ad.badge,
        pills: ad.pills,
        layout: ad.layout,
        name: `${ad.id}-image`,
        pending: ad.render?.pending,
        waitMs: BUDGET_MS,
      });

    let made;
    try {
      made = await render();

      // A frame with a misspelled line, or with words lifted from another
      // campaign, is rolled once more before it is handed over.
      if (!made?.pending) {
        const type = await checkAdText({ client, imageUrl: made.url, lines });
        if (!type.ok) made = await render();
      }
    } catch (error) {
      const failed = await db.ImageAd.update(ad.id, {
        status: 'failed',
        error_message: String(error.message || 'That image ad did not render.').slice(0, 240),
        render: {},
      });

      const reserved = await db.CreditLedger.filter(
        { job_id: ad.id, reason: 'reserve' },
        { limit: 1 }
      );
      const rows = Array.isArray(reserved) ? reserved : reserved?.items || [];
      if (rows.length > 0) {
        await db.CreditLedger.create({
          delta: CREDITS_PER_IMAGE,
          reason: 'refund',
          job_id: ad.id,
          note: 'Refund for a failed image ad',
        });
      }

      return Response.json({ ad: failed, balance: await getBalance(client) });
    }

    if (made.pending) {
      const waiting = await db.ImageAd.update(ad.id, {
        status: 'rendering',
        render: { pending: made.pending },
      });
      return Response.json({ ad: waiting, balance: await getBalance(client) });
    }

    const ready = await db.ImageAd.update(ad.id, {
      status: 'ready',
      image_url: made.url,
      cost_usd: made.cost_usd || 0,
      error_message: '',
      render: {},
    });

    return Response.json({ ad: ready, balance: await getBalance(client) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}