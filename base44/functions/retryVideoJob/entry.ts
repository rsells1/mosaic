import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { CREDITS_PER_VIDEO, getBalance, isUnlimited } from '../../shared/credits.ts';
import { shotsForScript } from '../../shared/ugcDirector.ts';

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

    // The retry starts from the ad's own direction again, so the beat sheet is
    // still what gets filmed rather than an improvised plan.
    const script = job.script_id
      ? await db.Script.get(job.script_id).catch(() => null)
      : null;
    const project = await db.Project.get(job.project_id).catch(() => null);
    const product = project?.product_id
      ? await db.Product.get(project.product_id).catch(() => null)
      : null;
    const shots = shotsForScript(script, product);
    const frame = project?.frame_url || '';
    if (frame && shots[0] && shots[0].kind === 'creator') {
      shots[0].frame_url = frame;
      shots[0].frame_ok = true;
    }

    const updated = await db.VideoJob.update(jobId, {
      status: shots.length > 0 ? 'direction' : 'queued',
      progress: 0,
      current_step_label: shots.length > 0 ? 'Direction ready' : 'Queued',
      error_message: '',
      image_url: frame,
      started_at: new Date().toISOString(),
      render:
        shots.length > 0
          ? {
              step: 'direction',
              directed: true,
              angle: script?.angle || '',
              shots,
              cost_usd: 0,
              frame_url: frame,
              image_url: frame,
              frame_source: frame ? 'image' : '',
            }
          : {},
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