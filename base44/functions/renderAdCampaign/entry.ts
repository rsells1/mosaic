import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { creativeCost } from '../../shared/studioModels.ts';
import { ACTIVE, logLine, queueCreatives } from '../../shared/studioRender.ts';
import { isUnlimited } from '../../shared/credits.ts';
import { agentReady } from '../../shared/studioAgent.ts';

const listOf = (res) => (Array.isArray(res) ? res : res?.items || []);

// Sends ads to the render queue: every planned ad in the campaign, or the ones
// named (a re-render after an edit included). Credits are reserved per ad and
// given back for any ad that does not come out.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to render.' }, { status: 401 });

    const client = base44.asServiceRole;
    const db = client.entities;

    const campaign = await db.AdCampaign.get(String(data.campaign_id || '')).catch(() => null);
    if (!campaign || campaign.created_by_id !== user.id) {
      return Response.json({ error: 'Campaign not found.' }, { status: 404 });
    }

    const all = listOf(await db.AdCreative.filter({ campaign_id: campaign.id }, { sort: 'slot', limit: 500 }));
    const ids = Array.isArray(data.creative_ids) ? new Set(data.creative_ids.map(String)) : null;

    const picked = all.filter((row) =>
      ids ? ids.has(row.id) && !ACTIVE.includes(row.status) : row.status === 'planned'
    );
    if (picked.length === 0) {
      return Response.json({ error: 'Nothing to render: every ad is already rendering or done.' }, { status: 400 });
    }

    // An edit may have changed the models, so the price is worked out again.
    const priced = picked.map((row) => ({ ...row, credits: creativeCost(row, agentReady(), campaign.quality).credits }));
    await Promise.all(
      priced
        .filter((row, i) => row.credits !== picked[i].credits)
        .map((row) => db.AdCreative.update(row.id, { credits: row.credits }))
    );

    const queued = await queueCreatives({ client, db, unlimited: isUnlimited(user), creatives: priced });
    if (queued.queued === 0) {
      const needed = priced[0]?.credits || 0;
      return Response.json(
        { error: `Not enough credits: the next ad needs ${needed}.`, balance: queued.balance },
        { status: 402 }
      );
    }

    let log = logLine(
      campaign,
      ids
        ? `Re-rendering ${queued.queued} ad${queued.queued === 1 ? '' : 's'}.`
        : `Rendering ${queued.queued} ads on fal — ${queued.spent} credits reserved.`,
      'render'
    );
    if (queued.short) log = logLine({ log }, `${queued.short} ads wait: not enough credits for them yet.`, 'warn');

    const updated = await db.AdCampaign.update(campaign.id, {
      status: 'rendering',
      credits_spent: (Number(campaign.credits_spent) || 0) + queued.spent,
      log,
    });

    return Response.json({ campaign: updated, queued });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
