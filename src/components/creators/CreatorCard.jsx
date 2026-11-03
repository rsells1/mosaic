import { Heart } from 'lucide-react';
import { Image } from '@/components/ui/image';

export default function CreatorCard({ creator, favorite, onOpen, onFavorite }) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onOpen}
        className="w-full overflow-hidden rounded-card border border-line bg-raised text-left transition-shadow hover:shadow-hover"
      >
        <div className="relative aspect-[9/16] bg-tint">
          {creator.avatar_image ? (
            <Image
              src={creator.avatar_image}
              alt={`${creator.name}, AI creator`}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center px-2 text-center t-caption text-ink-muted">
              Avatar not generated yet
            </span>
          )}
          <span className="absolute left-2 top-2 rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-white">
            AI creator
          </span>
        </div>
        <div className="p-3">
          <p className="truncate t-label text-ink">{creator.name}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {(creator.niche_tags || []).slice(0, 2).map((tag) => (
              <span key={tag} className="rounded-chip bg-tint px-1.5 py-0.5 t-caption text-ink-muted">
                {tag}
              </span>
            ))}
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={onFavorite}
        aria-label={favorite ? `Remove ${creator.name} from favorites` : `Save ${creator.name} to favorites`}
        aria-pressed={favorite}
        className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full border border-line bg-raised/90 text-ink transition-colors hover:bg-raised"
      >
        <Heart
          size={15}
          strokeWidth={1.9}
          className={favorite ? 'fill-coral text-coral' : 'text-ink-muted'}
        />
      </button>
    </div>
  );
}