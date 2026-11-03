import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { listOf } from '@/lib/api';
import Btn from '@/components/Btn';
import ProjectCard from '@/components/ProjectCard';
import { Mark } from '@/components/brand/Logo';

export default function Projects() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: async () =>
      listOf(await base44.entities.Project.filter({}, { sort: '-created_date', limit: 60 })),
  });

  const { data: jobs = [] } = useQuery({
    queryKey: ['project-thumbs'],
    queryFn: async () =>
      listOf(
        await base44.entities.VideoJob.filter({ status: 'complete' }, { sort: '-created_date', limit: 120 })
      ),
  });

  const thumbsFor = (projectId) =>
    jobs
      .filter((job) => job.project_id === projectId && job.thumbnail_url)
      .map((job) => job.thumbnail_url);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-h1 text-ink">Your projects</h1>
          <p className="mt-2 t-body-sm text-ink-muted">
            Every product you have made videos for, newest first.
          </p>
        </div>
        {projects.length > 0 ? (
          <Btn as={Link} to="/create">
            New project
          </Btn>
        ) : null}
      </div>

      {isLoading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-[300px] animate-pulse rounded-card border border-line bg-tint" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="mt-8 rounded-panel border border-line bg-raised px-6 py-16 text-center">
          <div className="flex justify-center">
            <Mark size={44} />
          </div>
          <h2 className="mt-6 t-h2 text-ink">No projects yet</h2>
          <p className="mx-auto mt-2 max-w-[42ch] t-body-sm text-ink-muted">
            Paste a product link and Mosaic writes three ad scripts, then renders them as vertical
            videos.
          </p>
          <Btn as={Link} to="/create" className="mt-6">
            Make your first video
          </Btn>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} thumbs={thumbsFor(project.id)} />
          ))}
        </div>
      )}
    </div>
  );
}