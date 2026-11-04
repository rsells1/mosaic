import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { CREDITS_PER_VIDEO, getBalance, isUnlimited } from '../../shared/credits.ts';

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const jobId = data.job_id;
    if (!jobId) return Response.json({ error: 'job_id is required.' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    const job = await db.VideoJob
      .get(jobId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!job) return Response.json({ error: 'Video not found.' }, { status: 404 });
    if (job.status !== 'failed') {
      return Response.json({ error: 'Only a failed video can be retried.' }, { status: 400 });
    }

    const user = await base44.auth.me().catch(() => null);
    const unlimited = isUnlimited(user);
    const balance = await getBalance(base44.asServiceRole);
    if (!unlimited && balance < CREDITS_PER_VIDEO) {
      return Response.json(
        { error: `You need ${CREDITS_PER_VIDEO} credits to try again.`, balance },
        { status: 400 }
      );
    }

    const updated = await db.VideoJob.update(jobId, {
      status: 'queued',
      progress: 0,
      current_step_label: 'Queued',
      error_message: '',
      started_at: new Date().toISOString(),
      render: {},
      cost_usd: 0,
    });

    if (!unlimited) {
      await db.CreditLedger.create({
        delta: -CREDITS_PER_VIDEO,
        reason: 'reserve',
        job_id: jobId,
        note: 'Reserved for a retry',
      });
    }

    await db.Project.update(job.project_id, { status: 'generating' });

    return Response.json({
      job: updated,
      balance: unlimited ? balance : balance - CREDITS_PER_VIDEO,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}