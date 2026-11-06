import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { CREDITS_PER_VIDEO, getBalance, isUnlimited } from '../../shared/credits.ts';
import { shotsForScript } from '../../shared/ugcDirector.ts';

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const scriptId = data.script_id;
    if (!scriptId) return Response.json({ error: 'script_id is required.' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    const script = await db.Script
      .get(scriptId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!script) return Response.json({ error: 'Script not found.' }, { status: 404 });

    const user = await base44.auth.me().catch(() => null);
    const unlimited = isUnlimited(user);
    const balance = await getBalance(base44.asServiceRole);
    if (!unlimited && balance < CREDITS_PER_VIDEO) {
      return Response.json(
        { error: `You need ${CREDITS_PER_VIDEO} credits to make another video.`, balance },
        { status: 400 }
      );
    }

    const swapped = await db.Script.update(scriptId, {
      hook: script.alt_hook || script.hook,
      alt_hook: script.hook || script.alt_hook,
    });

    // The new take is directed before it is drawn: the swapped hook opens the
    // ad and the rest of the beat sheet is the one the director already wrote.
    const project = await db.Project.get(script.project_id).catch(() => null);
    const product = project?.product_id
      ? await db.Product.get(project.product_id).catch(() => null)
      : null;
    const shots = shotsForScript(swapped, product);
    if (shots[0] && shots[0].kind === 'creator' && swapped?.hook) {
      shots[0].line = swapped.hook;
    }
    const frame = project?.frame_url || '';
    if (frame && shots[0] && shots[0].kind === 'creator') {
      shots[0].frame_url = frame;
      shots[0].frame_ok = true;
    }

    const job = await base44.entities.VideoJob.create({
      project_id: script.project_id,
      script_id: scriptId,
      status: 'direction',
      progress: 0,
      current_step_label: 'Direction ready',
      image_url: frame,
      started_at: new Date().toISOString(),
      render: {
        step: 'direction',
        directed: true,
        angle: script.angle || '',
        shots,
        cost_usd: 0,
        frame_url: frame,
        image_url: frame,
        frame_source: frame ? 'image' : '',
      },
    });

    if (!unlimited) {
      await db.CreditLedger.create({
        delta: -CREDITS_PER_VIDEO,
        reason: 'reserve',
        job_id: job.id,
        note: 'Reserved for another hook',
      });
    }

    await db.Project.update(script.project_id, { status: 'generating' });

    return Response.json({
      job,
      script: swapped,
      balance: unlimited ? balance : balance - CREDITS_PER_VIDEO,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}