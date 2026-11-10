import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { brollPrompt } from '../../shared/ugcDirector.ts';

const listOf = (page) => (Array.isArray(page) ? page : page?.items || []);

// Moves an ad forward on the user's say. A job sitting on its direction is
// approved here, with any edits the user made to the beat sheet, and its scenes
// are then drawn. A job whose scenes are already drawn is filmed.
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
        (job.status === 'direction' || job.status === 'storyboard') &&
        Array.isArray(job.render?.shots) &&
        job.render.shots.length > 0
    );

    if (waiting.length === 0) {
      return Response.json({ jobs: [], message: 'That ad is not ready to build yet.' });
    }

    const edits = Array.isArray(data.shots) ? data.shots : [];
    const built = [];

    for (const job of waiting) {
      // Direction approval: the beats the user kept, with their edits, are what
      // the scenes are drawn from.
      if (job.status === 'direction') {
        const shots = job.render.shots.map((shot, index) => {
          const edit = edits[index] || {};
          if (shot.kind === 'broll') {
            const insert = String(edit.insert ?? shot.insert ?? '').trim();
            return {
              ...shot,
              insert,
              prompt: insert ? brollPrompt(insert) : shot.prompt,
              phase: 'clip',
            };
          }
          return {
            ...shot,
            line: String(edit.line ?? shot.line ?? '').slice(0, 240),
            action: String(edit.action ?? shot.action ?? '').slice(0, 240),
            phase: 'clip',
          };
        });

        // An ad following a reference clip needs no storyboard: the clip is the
        // direction, so the next step restages it with the creator and product.
        const following = Boolean(job.render.template_url);

        built.push(
          await db.VideoJob.update(job.id, {
            status: following ? 'rendering_creator' : 'rendering_still',
            progress: following ? 30 : 6,
            current_step_label: following ? 'Following your reference clip' : 'Drawing the scenes',
            error_message: '',
            render: {
              ...job.render,
              shots,
              step: following ? 'template' : 'storyboard',
              directed: true,
              approved: true,
              pending: null,
              locked_at: 0,
              attempts: 0,
            },
          })
        );
        continue;
      }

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