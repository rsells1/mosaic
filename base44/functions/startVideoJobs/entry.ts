import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { CREDITS_PER_VIDEO, getBalance, isUnlimited } from '../../shared/credits.ts';
import { readCasting, readSeconds } from '../../shared/casting.ts';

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

    // A project can start from a picture the user already made. That picture is
    // the opening frame of every video, and it is approved as-is because they
    // chose it: only the finished take gets reviewed.
    const frame = project.frame_url || '';
    const fromFrame = frame
      ? {
          image_url: frame,
          render: {
            step: 'still_qa',
            frame_url: frame,
            image_url: frame,
            frame_source: 'image',
            qa: { still: { ok: true, for: frame, issues: [] } },
          },
        }
      : {};

    const now = Date.now();
    const jobs = await base44.entities.VideoJob.bulkCreate(
      scripts.map((script, index) => ({
        project_id: projectId,
        script_id: script.id,
        status: 'queued',
        progress: 0,
        current_step_label: 'Queued',
        started_at: new Date(now + index * 1500).toISOString(),
        ...fromFrame,
      }))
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