import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Film } from 'lucide-react';
import { fetchTemplates } from '@/lib/api';
import Btn from '@/components/Btn';

// The UGC library: real clips kept as reference direction. The model follows the
// clip's camera, pacing and hand actions, and swaps in our creator and product.
export default function Templates() {
  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['ugc-templates'],
    queryFn: () => fetchTemplates(),
  });

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[560px]">
          <h1 className="t-h1 text-ink">UGC library</h1>
          <p className="mt-2 t-body-sm text-ink-muted">
            Real clips worth copying. Pick one and the video model keeps its camera, its pacing and
            its hand actions, while your AI creator and your product take the shot.
          </p>
        </div>
        <Btn as={Link} to="/create">
          Create an ad
        </Btn>
      </header>

      {isLoading ? <p className="t-body-sm text-ink-muted">Loading the library…</p> : null}

      {!isLoading && templates.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-canvas p-10 text-center">
          <Film size={22} strokeWidth={1.75} className="mx-auto text-ink-muted" />
          <p className="mt-3 t-label text-ink">No reference clips yet</p>
          <p className="mt-1 t-body-sm text-ink-muted">
            Add a UGC clip and it becomes a template every ad can follow.
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
        {templates.map((template) => (
          <article key={template.id} className="overflow-hidden rounded-card border border-line bg-raised">
            <video
              src={template.video_url}
              muted
              loop
              playsInline
              controls
              preload="metadata"
              className="aspect-[9/16] w-full bg-tint object-cover"
            />
            <div className="space-y-2 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate t-label text-ink">{template.name}</p>
                <p className="shrink-0 t-caption text-ink-muted">
                  {Math.round(Number(template.duration_s) || 0)}s
                </p>
              </div>
              {template.direction ? (
                <p className="truncate t-caption text-ink-muted">{template.direction}</p>
              ) : null}
              <Btn
                as={Link}
                to={`/create?template=${template.id}`}
                variant="secondary"
                size="sm"
                className="w-full"
              >
                Build an ad with this clip
              </Btn>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}