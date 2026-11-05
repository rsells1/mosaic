import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const listOf = (page) => (Array.isArray(page) ? page : page?.items || []);

// Starts the video for an ad whose scenes the user has approved: every cut is
// animated from its own scene picture, then stitched into one file.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to build a video.' }, { status: 401 });

    if (!data.job_id && !data.project_id) {
      return Response.json({ error: 'job_id or project_id is required.' }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const query = data.job_id ? { id: data.job_id } : { project_id: data.project_id };
    const page = await db.VideoJob.filter(query, { limit: 20 });

    const waiting = listOf(page).filter(
      (job) =>
        job.created_by_id === user.id &&
        job.status === 'storyboard' &&
        Array.isArray(job.render?.shots) &&
        job.render.shots.length > 0
    );

    if (waiting.length === 0) {
      return Response.json({ jobs: [], message: 'Those scenes are not ready to render yet.' });
    }

    const built = [];
    for (const job of waiting) {
      const shots = job.render.shots.map((shot) => ({
        ...shot,
        phase: shot.clip_url ? 'done' : 'clip',
      }));

      const render = {
        ...job.render,
        shots,
        step: 'takes',
        approved: true,
        pending: null,
        locked_at: 0,
        attempts: 0,
      };

      built.push(
        await db.VideoJob.update(job.id, {
          status: 'rendering_creator',
          progress: 42,
          current_step_label: 'Rendering the cuts',
          error_message: '',
          render,
        })
      );
    }

    if (data.project_id) {
      await db.Project.update(data.project_id, { status: 'generating' }).catch(() => {});
    }

    return Response.json({ jobs: built });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}