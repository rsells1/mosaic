import { Image } from '@/components/ui/image';

export const ANGLE_LABELS = ['Front', '3/4 left', '3/4 right', 'Profile'];

export function creatorShots(creator) {
  if (!creator) return [];
  return [creator.avatar_image, ...(creator.angle_images || [])].filter(Boolean);
}

export default function AnglePicker({ creator, value, onChange }) {
  const shots = creatorShots(creator);
  if (!creator || shots.length === 0) return null;

  const active = value || shots[0];

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="t-label text-ink">Angle</p>
        <p className="t-caption text-ink-muted">
          {shots.length > 1 ? 'Every angle goes to the model with the render.' : 'More angles are on the way.'}
        </p>
      </div>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
        {shots.map((src, index) => (
          <button
            key={src}
            type="button"
            onClick={() => onChange(src)}
            aria-pressed={src === active}
            className={`w-[66px] shrink-0 overflow-hidden rounded-chip border text-left transition-shadow ${
              src === active ? 'border-transparent ring-2 ring-brand' : 'border-line hover:shadow-hover'
            }`}
          >
            <span className="relative block aspect-[9/16] bg-tint">
              <Image src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
            </span>
            <span className="block bg-raised px-1 py-1 text-center t-caption text-ink-muted">
              {ANGLE_LABELS[index] || 'Angle'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}