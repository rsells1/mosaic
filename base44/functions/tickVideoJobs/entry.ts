import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { advanceRender } from '../../shared/render.ts';
import { getBalance, refundReserve } from '../../shared/credits.ts';

const BUDGET_MS = 26000;
const LOCK_MS = 30000;

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const projectId = data.project_id;
    if (!projectId) return Response.json({ error: 'project_id is required.' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const client = base44.asServiceRole;
    const db = client.entities;
    const deadline = Date.now() + BUDGET_MS;

    const jobPage = await db.VideoJob.filter({ project_id: projectId }, { sort: 'created_date', limit: 20 });
    const jobs = Array.isArray(jobPage) ? jobPage : jobPage.items || [];

    // A directed or storyboarded job is waiting on the user, so it is not driven
    // here until they approve it.
    const active = jobs.filter(
      (job) =>
        job.status !== 'complete' &&
        job.status !== 'failed' &&
        job.status !== 'storyboard' &&
        job.status !== 'direction'
    );

    if (active.length > 0) {
      const scriptIds = active.map((job) => job.script_id).filter(Boolean);
      const scripts = scriptIds.length
        ? (await db.Script.filter({ id: { $in: scriptIds } }, { limit: 20 }))
        : { items: [] };
      const scriptList = Array.isArray(scripts) ? scripts : scripts.items || [];
      const scriptById = new Map(scriptList.map((script) => [script.id, script]));

      const project = await db.Project.get(projectId).catch(() => null);
      const product = project?.product_id
        ? await db.Product.get(project.product_id).catch(() => null)
        : null;
      const creator = project?.creator_id
        ? await db.Creator.get(project.creator_id).catch(() => null)
        : null;
      const brand = product?.brand_id
        ? await db.Brand.get(product.brand_id).catch(() => null)
        : null;

      for (const job of active) {
        if (deadline - Date.now() < 4000) break;

        const lockedAt = Number(job.render?.locked_at || 0);
        if (Date.now() - lockedAt < LOCK_MS) continue;

        const base = { ...(job.render || {}), locked_at: Date.now() };
        await db.VideoJob.update(job.id, { render: base }).catch(() => {});

        try {
          await advanceRender({
            client,
            db,
            job: { ...job, render: base },
            script: scriptById.get(job.script_id),
            creator,
            product,
            brand,
            casting: project?.casting,
            project,
            deadline,
          });
        } catch (error) {
          const attempts = (Number(base.attempts) || 0) + 1;

          // A step that broke is picked up again before the user ever sees a
          // failure: the render keeps going from where it left off.
          if (attempts < 3) {
            await db.VideoJob
              .update(job.id, {
                error_message: '',
                current_step_label: 'Picking that back up',
                render: {
                  ...base,
                  attempts,
                  pending: null,
                  locked_at: 0,
                },
              })
              .catch(() => {});
            continue;
          }

          // Out of goes: the ad is assembled from whatever clips it already
          // has, and the assembly step turns the ad photo into a moving clip
          // when there are none. A video still comes back.
          if (!base.recovered) {
            await db.VideoJob
              .update(job.id, {
                error_message: '',
                current_step_label: 'Saving what we have',
                render: {
                  ...base,
                  step: 'assemble',
                  attempts: 0,
                  recovered: true,
                  pending: null,
                  locked_at: 0,
                },
              })
              .catch(() => {});
            continue;
          }

          await db.VideoJob
            .update(job.id, {
              status: 'failed',
              error_message: String(error.message || 'That render failed.').slice(0, 240),
              render: { ...base, attempts, locked_at: 0 },
            })
            .catch(() => {});
          // A render that fails must not cost the user its credits.
          await refundReserve(db, job.id).catch(() => {});
          continue;
        }

        // Release the lock so the next poll can run the following step.
        const latest = await db.VideoJob.get(job.id).catch(() => null);
        if (latest && latest.status !== 'complete' && latest.status !== 'failed') {
          await db.VideoJob
            .update(job.id, { render: { ...(latest.render || {}), locked_at: 0 } })
            .catch(() => {});
        }
      }
    }

    const refreshed = await db.VideoJob.filter({ project_id: projectId }, { sort: 'created_date', limit: 20 });
    const finalJobs = Array.isArray(refreshed) ? refreshed : refreshed.items || [];

    let project = await db.Project
      .get(projectId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));

    if (project && finalJobs.length > 0) {
      const open = finalJobs.some((job) => job.status !== 'complete' && job.status !== 'failed');
      const anyComplete = finalJobs.some((job) => job.status === 'complete');
      const desired = open ? 'generating' : anyComplete ? 'complete' : 'failed';
      if (project.status !== desired) {
        project = await db.Project.update(projectId, { status: desired });
      }
    }

    const balance = await getBalance(base44.asServiceRole);

    return Response.json({ jobs: finalJobs, project, balance });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}