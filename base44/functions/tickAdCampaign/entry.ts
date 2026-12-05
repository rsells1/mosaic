import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { modelLabels } from '../../shared/studioModels.ts';
import { tickCampaign } from '../../shared/studioRender.ts';
import { isUnlimited } from '../../shared/credits.ts';

const BUDGET_MS = 40000;
// A tick that runs an Opus review can overrun its budget, so the lock outlives
// it: two tabs must never review the same take twice.
const LOCK_MS = 75000;

// Drives a campaign's renders forward. The studio calls this on a loop while
// anything is rendering; a lock keeps two open tabs from doubling the work.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401 });

    const client = base44.asServiceRole;
    const db = client.entities;
    const deadline = Date.now() + BUDGET_MS;

    const campaign = await db.AdCampaign.get(String(data.campaign_id || '')).catch(() => null);
    if (!campaign || campaign.created_by_id !== user.id) {
      return Response.json({ error: 'Campaign not found.' }, { status: 404 });
    }

    if (Date.now() - (Number(campaign.tick_lock_at) || 0) < LOCK_MS) {
      return Response.json({ campaign, busy: true });
    }
    await db.AdCampaign.update(campaign.id, { tick_lock_at: Date.now() });

    try {
      const result = await tickCampaign({ client, db, campaign, deadline, labels: modelLabels(), unlimited: isUnlimited(user) });
      return Response.json({ campaign: result.campaign, active: result.active, counts: result.counts });
    } catch (error) {
      await db.AdCampaign.update(campaign.id, { tick_lock_at: 0 }).catch(() => {});
      throw error;
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
