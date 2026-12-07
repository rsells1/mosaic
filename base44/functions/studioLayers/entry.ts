import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  LAYER_CREDITS,
  advanceJob,
  brandFonts,
  buildJob,
  imageSize,
  jobResult,
  readFrame,
  refundLayerCredits,
  reserveLayerCredits,
} from '../../shared/studioLayers.ts';
import { getBalance, isUnlimited } from '../../shared/credits.ts';
import { ARRANGE_CREDITS, arrangeLayers } from '../../shared/studioArrange.ts';
import { sceneBrief } from '../../shared/studioScene.ts';

const BUDGET_MS = 40000;
const STALE_MS = 6 * 60 * 1000;
const OPS = ['decompose', 'edit', 'element', 'extract', 'backdrop'];

// The studio's layer engine. action "start" begins one operation on an ad —
//   decompose: extract every element of the frame (subject, objects, type) onto its own layer
//   edit:      change one layer from a prompt (other layers can be referenced)
//   element:   generate a new cut-out element
//   extract:   lift a named object out of a layer into its own layer
//   backdrop:  generate an empty, on-brand background for the ad's shape
// — action "poll" moves the running job forward and returns it, and action
// "arrange" has the director adjust the layers (place, scale, light, order) so
// the composed ad makes sense, returning the changes for the editor to apply.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to edit layers.' }, { status: 401 });

    const client = base44.asServiceRole;
    const db = client.entities;
    const deadline = Date.now() + BUDGET_MS;

    const creative = await db.AdCreative.get(String(data.creative_id || '')).catch(() => null);
    if (!creative || creative.created_by_id !== user.id) {
      return Response.json({ error: 'Ad not found.' }, { status: 404 });
    }

    if (data.action === 'arrange') {
      const unlimited = isUnlimited(user);
      if (!unlimited && (await getBalance(client)) < ARRANGE_CREDITS) {
        return Response.json({ error: `You need ${ARRANGE_CREDITS} credit for that.` }, { status: 402 });
      }
      if (!data.frame_url || !Array.isArray(data.layers)) {
        return Response.json({ error: 'Send the composed frame and its layers.' }, { status: 400 });
      }
      const campaign = creative.campaign_id ? await db.AdCampaign.get(creative.campaign_id).catch(() => null) : null;
      const brief = [
        sceneBrief(creative, campaign),
        creative.headline ? `Headline: "${creative.headline}".` : '',
        creative.cta ? `Call to action: "${creative.cta}".` : '',
      ]
        .filter(Boolean)
        .join(' ');
      const key = `${creative.id}:arrange:${Date.now()}`;
      if (!unlimited) {
        await db.CreditLedger.create({ delta: -ARRANGE_CREDITS, reason: 'reserve', job_id: key, note: 'Ad Studio: make the layers fit' });
      }
      try {
        const result = await arrangeLayers(client, {
          frameUrl: String(data.frame_url),
          mapUrl: data.map_url ? String(data.map_url) : '',
          layers: data.layers,
          width: Number(data.width) || 1080,
          height: Number(data.height) || 1080,
          brief,
          focus: data.layer_id ? String(data.layer_id) : '',
          ask: String(data.prompt || ''),
        });
        return Response.json({ arrange: result });
      } catch (error) {
        if (!unlimited) {
          await db.CreditLedger.create({ delta: ARRANGE_CREDITS, reason: 'refund', job_id: key, note: 'Ad Studio: refund, the layers could not be arranged' }).catch(() => {});
        }
        return Response.json({ error: `Could not arrange the layers: ${error.message}` }, { status: 502 });
      }
    }

    let job = creative.layer_job && creative.layer_job.id ? creative.layer_job : null;

    if (data.action === 'start') {
      const op = String(data.op || '');
      if (!OPS.includes(op)) return Response.json({ error: 'Unknown layer operation.' }, { status: 400 });
      if (!creative.image_url && !data.src) {
        return Response.json({ error: 'Render the ad first, then open its layers.' }, { status: 400 });
      }
      if (job && job.status === 'running' && Date.now() - Number(job.started_at || 0) < STALE_MS) {
        return Response.json({ error: 'A layer edit is already running on this ad.', job }, { status: 409 });
      }
      if (op === 'element' && !String(data.prompt || '').trim()) {
        return Response.json({ error: 'Describe the element to make.' }, { status: 400 });
      }
      if (op === 'backdrop' && !String(data.prompt || '').trim()) {
        return Response.json({ error: 'Describe the background to make.' }, { status: 400 });
      }
      if (op === 'edit' && (!String(data.prompt || '').trim() || !data.src)) {
        return Response.json({ error: 'Pick a layer and say what to change.' }, { status: 400 });
      }

      const unlimited = isUnlimited(user);
      const credits = LAYER_CREDITS[op] || 2;
      if (!unlimited) {
        const balance = await getBalance(client);
        if (balance < credits) {
          return Response.json({ error: `You need ${credits} credits for that.`, balance }, { status: 402 });
        }
      }

      let fonts = [];
      let world = '';
      if (op === 'backdrop') {
        // The campaign's brand world, so a new background sits on the brand's feed.
        const campaign = creative.campaign_id ? await db.AdCampaign.get(creative.campaign_id).catch(() => null) : null;
        world = String(campaign?.strategy?.brand_world || '');
      }
      if (op === 'decompose') {
        // The brand's own typefaces, so the words are matched to them.
        const campaign = creative.campaign_id ? await db.AdCampaign.get(creative.campaign_id).catch(() => null) : null;
        const brand = campaign?.brand_id ? await db.Brand.get(campaign.brand_id).catch(() => null) : null;
        fonts = brandFonts(brand);
      }
      const frame = String(data.src || creative.image_url);
      // The frame is read (what is in it, and where) while its size is looked up
      // for the segmentation boxes.
      const [read, size] =
        op === 'decompose' ? await Promise.all([readFrame(client, frame, fonts), imageSize(frame)]) : [null, null];
      job = buildJob({ op, creative, params: { ...data, fonts, size, world }, read });
      if (!unlimited) await reserveLayerCredits(db, creative, job);
      else job.credits = 0;
    } else if (!job) {
      return Response.json({ job: null });
    }

    if (job.status === 'running') {
      job = await advanceJob({ client, job, deadline, name: `${creative.id}-layer` });
      if (job.status === 'done') job.result = jobResult(job, creative);
      if (job.status === 'failed' && job.credits) await refundLayerCredits(db, creative, job).catch(() => {});
    }

    const patch = { layer_job: job };
    // A finished split becomes the ad's layer document straight away, so the
    // studio opens on it even if the tab was closed while it ran.
    if (job.status === 'done' && job.op === 'decompose' && job.result?.doc && !job.applied) {
      patch.layers = job.result.doc;
      job.applied = true;
    }
    const saved = await db.AdCreative.update(creative.id, patch);

    return Response.json({ job, layers: saved?.layers || creative.layers || null });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
