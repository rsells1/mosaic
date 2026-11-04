import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { ensureGrant, isUnlimited } from '../../shared/credits.ts';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    const balance = await ensureGrant(base44.asServiceRole);
    return Response.json({ balance, unlimited: isUnlimited(user) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}