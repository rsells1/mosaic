import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// Redraws one scene of a storyboard. The picture is cleared here and drawn by
// the next tick, so the render keeps its own queueing, review and cost trail.
export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to redraw a scene.' }, { status: 401 });

    const jobId = String(data.job_id || '');
    const index = Number(data.scene_index);
    if (!jobId || !Number.isInteger(index) || index < 0) {
      return Response.json({ error: 'A job and a scene are required.' }, { status: 400 });
    }

    const db = base44.asServiceRole.entities;
    const job = await db.VideoJob
      .get(jobId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!job || job.created_by_id !== user.id) {
      return Response.json({ error: 'Video not found.' }, { status: 404 });
    }
    if (job.status !== 'storyboard') {
      return Response.json(
        { error: 'The scene can be redrawn once the storyboard is finished.' },
        { status: 400 }
      );
    }

    const render = { ...(job.render || {}) };
    const shots = Array.isArray(render.shots) ? [...render.shots] : [];
    const shot = shots[index];
    if (!shot) return Response.json({ error: 'That scene does not exist.' }, { status: 404 });

    if (shot.kind === 'broll') {
      // A product scene is a pack shot: redrawing it moves to the next photo of
      // the product instead of inventing a new one.
      const product = job.project_id
        ? await db.Project.get(job.project_id)
            .then((project) =>
              project?.product_id ? db.Product.get(project.product_id).catch(() => null) : null
            )
            .catch(() => null)
        : null;
      const photos = (Array.isArray(product?.images) ? product.images : []).filter(Boolean);
      if (photos.length < 2) {
        return Response.json({ error: 'This product only has one photo.' }, { status: 400 });
      }
      const at = photos.indexOf(shot.photo);
      const next = photos[(at + 1 + photos.length) % photos.length];
      shots[index] = { ...shot, photo: next, frame_url: next, frame_ok: true, req: null };
    } else {
      shots[index] = {
        ...shot,
        frame_url: '',
        frame_ok: false,
        frame_tries: 0,
        frame_issues: [],
        accepted: false,
        req: null,
        req_cost: 0,
      };
    }

    const updated = await db.VideoJob.update(job.id, {
      status: 'rendering_still',
      progress: 12,
      current_step_label: `Redrawing scene ${index + 1} of ${shots.length}`,
      render: { ...render, shots, step: 'storyboard', pending: null, locked_at: 0, attempts: 0 },
    });

    return Response.json({ job: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}