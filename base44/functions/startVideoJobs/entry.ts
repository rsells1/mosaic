import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { CREDITS_PER_VIDEO, getBalance, isUnlimited } from '../../shared/credits.ts';
import { readCasting, readSeconds } from '../../shared/casting.ts';
import { shotsForScript } from '../../shared/ugcDirector.ts';

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const projectId = data.project_id;
    const scriptIds = Array.isArray(data.script_ids) ? data.script_ids.slice(0, 4) : [];
    if (!projectId || scriptIds.length === 0) {
      return Response.json({ error: 'Pick at least one script.' }, { status: 400 });
    }

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    const project = await db.Project
      .get(projectId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!project) return Response.json({ error: 'Project not found.' }, { status: 404 });

    // Length and direction can still change right up to the moment the videos start.
    const patch = {};
    if (data.casting) patch.casting = readCasting(data.casting);
    if (data.target_seconds) patch.target_seconds = readSeconds(data.target_seconds);
    if (typeof data.template_id === 'string') patch.template_id = data.template_id;
    if (Object.keys(patch).length > 0) {
      Object.assign(project, patch);
      await db.Project.update(projectId, patch);
    }

    const scriptPage = await db.Script.filter({ id: { $in: scriptIds } }, { limit: 4 });
    const scripts = Array.isArray(scriptPage) ? scriptPage : scriptPage.items || [];
    if (scripts.length === 0) {
      return Response.json({ error: 'Pick at least one script.' }, { status: 400 });
    }

    const user = await base44.auth.me().catch(() => null);
    const unlimited = isUnlimited(user);
    const cost = scripts.length * CREDITS_PER_VIDEO;
    const balance = await getBalance(base44.asServiceRole);
    if (!unlimited && balance < cost) {
      return Response.json(
        { error: `You need ${cost} credits for ${scripts.length} videos.`, balance },
        { status: 400 }
      );
    }

    const product = project.product_id
      ? await db.Product.get(project.product_id).catch(() => null)
      : null;

    // A reference clip the ad follows, when the user picked one.
    const template = project.template_id
      ? await db.UgcTemplate.get(project.template_id).catch(() => null)
      : null;

    // Every ad starts on its direction: the beat sheet the director wrote, with
    // the scenes it is going to film. Nothing is drawn until the user has read
    // that direction and approved it.
    const frame = project.frame_url || '';
    const now = Date.now();
    const jobs = await base44.entities.VideoJob.bulkCreate(
      scripts.map((script, index) => {
        const shots = shotsForScript(script, product);
        if (frame && shots[0] && shots[0].kind === 'creator') {
          shots[0].frame_url = frame;
          shots[0].frame_ok = true;
        }
        return {
          project_id: projectId,
          script_id: script.id,
          status: 'direction',
          progress: 0,
          current_step_label: 'Direction ready',
          image_url: frame,
          started_at: new Date(now + index * 1500).toISOString(),
          render: {
            step: 'direction',
            directed: true,
            angle: script.angle || '',
            shots,
            cost_usd: 0,
            template_id: template?.id || '',
            template_url: template?.video_url || '',
            template_seconds: Number(template?.duration_s) || 0,
            frame_url: frame,
            image_url: frame,
            frame_source: frame ? 'image' : '',
          },
        };
      })
    );

    if (!unlimited) {
      await db.CreditLedger.bulkCreate(
        jobs.map((job) => ({
          delta: -CREDITS_PER_VIDEO,
          reason: 'reserve',
          job_id: job.id,
          note: 'Reserved for one video',
        }))
      );
    }

    await db.Project.update(projectId, { status: 'generating' });

    return Response.json({ jobs, balance: unlimited ? balance : balance - cost });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}