import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchTemplates } from '@/lib/api';

// The library of real UGC clips an ad can follow. Picking one hands the model a
// film to copy the camera, the pacing and the hand actions from, instead of a
// storyboard it has to invent.
export default function TemplateStrip({ value, onPick, disabled }) {
  const { data: templates = [] } = useQuery({
    queryKey: ['ugc-templates'],
    queryFn: () => fetchTemplates(),
  });

  if (templates.length === 0) return null;

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="t-label text-ink">Reference clip</p>
          <p className="mt-1 t-caption text-ink-muted">
            Follow a real UGC clip — same camera, pacing and hand actions — with your creator and
            your product inside it.
          </p>
        </div>
        <Link to="/templates" className="t-caption text-link underline-offset-2 hover:underline">
          Browse the library
        </Link>
      </div>

      <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => onPick('')}
          aria-pressed={!value}
          disabled={disabled}
          className={`flex w-[104px] shrink-0 flex-col items-center justify-center gap-1 rounded-card border px-2 py-3 t-caption transition-colors ${
            !value
              ? 'border-transparent bg-brand-soft text-ink ring-2 ring-brand'
              : 'border-line bg-raised text-ink-muted hover:bg-tint'
          }`}
        >
          None
        </button>

        {templates.map((template) => {
          const active = template.id === value;
          return (
            <button
              key={template.id}
              type="button"
              onClick={() => onPick(template.id)}
              aria-pressed={active}
              disabled={disabled}
              className={`w-[104px] shrink-0 overflow-hidden rounded-card border text-left transition-colors ${
                active ? 'border-transparent ring-2 ring-brand' : 'border-line hover:bg-tint'
              }`}
            >
              <span className="relative block aspect-[9/16] bg-tint">
                <video
                  src={template.video_url}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="absolute bottom-1 left-1 rounded-chip bg-[#121218]/72 px-1 py-0.5 t-caption text-white">
                  {Math.round(Number(template.duration_s) || 0)}s
                </span>
              </span>
              <span className="block truncate px-1.5 py-1 t-caption text-ink">{template.name}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}