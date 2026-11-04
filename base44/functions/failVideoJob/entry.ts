import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { CREDITS_PER_VIDEO, getBalance } from '../../shared/credits.ts';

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
    if (job.status === 'complete' || job.status === 'failed') {
      return Response.json({ job });
    }

    const updated = await db.VideoJob.update(jobId, {
      status: 'failed',
      error_message: 'Rendering stopped before this video finished.',
    });

    // Only refund what was actually set aside — unlimited accounts reserve nothing.
    const reserved = await db.CreditLedger.filter(
      { job_id: jobId, reason: 'reserve' },
      { limit: 1 }
    );
    const reserveRows = Array.isArray(reserved) ? reserved : reserved?.items || [];
    if (reserveRows.length > 0) {
      await db.CreditLedger.create({
        delta: CREDITS_PER_VIDEO,
        reason: 'refund',
        job_id: jobId,
        note: 'Refund for a failed render',
      });
    }

    const balance = await getBalance(base44.asServiceRole);

    return Response.json({ job: updated, balance });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}