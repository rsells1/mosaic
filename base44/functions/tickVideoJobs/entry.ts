import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { advanceJob, sceneDuration } from '../../shared/pipeline.ts';
import { getBalance } from '../../shared/credits.ts';

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const projectId = data.project_id;
    if (!projectId) return Response.json({ error: 'project_id is required.' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    const jobPage = await db.VideoJob.filter({ project_id: projectId }, { sort: 'created_date', limit: 20 });
    const jobs = Array.isArray(jobPage) ? jobPage : jobPage.items || [];

    const scriptPage = await db.Script.filter({ project_id: projectId }, { limit: 20 });
    const scripts = Array.isArray(scriptPage) ? scriptPage : scriptPage.items || [];
    const durations = new Map(
      scripts.map((script) => [script.id, Math.round(sceneDuration(script.scenes))])
    );

    const changes = [];
    jobs.forEach((job) => {
      if (job.status === 'complete' || job.status === 'failed') return;
      const next = advanceJob(job, durations.get(job.script_id));
      if (next) changes.push({ id: job.id, ...next });
    });

    const updated = changes.length ? await db.VideoJob.bulkUpdate(changes) : [];
    const byId = new Map(jobs.map((job) => [job.id, job]));
    (Array.isArray(updated) ? updated : []).forEach((job) => byId.set(job.id, job));
    const finalJobs = Array.from(byId.values()).sort(
      (a, b) => new Date(a.created_date) - new Date(b.created_date)
    );

    let project = await db.Project
      .get(projectId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));

    if (project && finalJobs.length > 0) {
      const active = finalJobs.some((job) => job.status !== 'complete' && job.status !== 'failed');
      const anyComplete = finalJobs.some((job) => job.status === 'complete');
      const desired = active ? 'generating' : anyComplete ? 'complete' : 'failed';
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