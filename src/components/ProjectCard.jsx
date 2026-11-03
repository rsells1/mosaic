import { Link } from 'react-router-dom';
import { Image } from '@/components/ui/image';
import StatusBadge from '@/components/StatusBadge';
import { formatName } from '@/lib/formats';
import { formatDate } from '@/lib/format';

export default function ProjectCard({ project, thumbs = [] }) {
  const tiles = thumbs.slice(0, 3);

  return (
    <Link
      to={`/projects/${project.id}`}
      className="group block rounded-card border border-line bg-raised p-2 transition-shadow duration-200 hover:shadow-hover"
    >
      <div className="grid grid-cols-3 gap-2">
        {tiles.length > 0 ? (
          tiles.map((src, index) => (
            <div key={`${src}-${index}`} className="relative aspect-[9/16] overflow-hidden rounded-chip bg-tint">
              <Image src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
            </div>
          ))
        ) : (
          <div className="col-span-3 grid aspect-[9/16] place-items-center rounded-chip bg-tint">
            <span className="t-caption text-ink-muted">No videos yet</span>
          </div>
        )}
      </div>
      <div className="px-2 pb-2 pt-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="truncate t-h3 text-ink">{project.name}</h3>
          <StatusBadge status={project.status} />
        </div>
        <p className="mt-1 t-body-sm text-ink-muted">
          {formatName(project.format)} · {formatDate(project.created_date)}
        </p>
      </div>
    </Link>
  );
}