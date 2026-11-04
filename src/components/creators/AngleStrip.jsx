import { useState } from 'react';
import CreatorImage from '@/components/casting/CreatorImage';
import { ANGLE_LABELS, creatorShots } from '@/components/creators/AnglePicker';

/** Every angle of one creator side by side, at a size you can actually read the face. */
export default function AngleStrip({ creator }) {
  const shots = creatorShots(creator);
  const [picked, setPicked] = useState('');
  const active = picked || shots[0];

  if (shots.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-line p-6 text-center t-body-sm text-ink-muted">
        This creator’s angles are still rendering.
      </p>
    );
  }

  return (
    <div role="group" aria-label="Creator angles" className="grid grid-cols-4 gap-2.5">
      {shots.map((src, index) => {
        const on = src === active;
        const label = ANGLE_LABELS[index] || 'Angle';
        return (
          <button
            key={src}
            type="button"
            aria-pressed={on}
            aria-label={`${creator.name}, ${label}`}
            onClick={() => setPicked(src)}
            className={`relative overflow-hidden rounded-card border transition-shadow ${
              on ? 'border-transparent ring-2 ring-brand' : 'border-line hover:shadow-hover'
            }`}
          >
            <span className="block aspect-[9/16] bg-tint">
              <CreatorImage
                src={src}
                width={420}
                height={746}
                alt={`${creator.name} from the ${label.toLowerCase()}`}
                className="h-full w-full object-cover"
              />
            </span>
            <span className="absolute inset-x-0 bottom-0 bg-[#121218]/72 px-1.5 py-1 text-center t-caption text-[#f5f4f0]">
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}