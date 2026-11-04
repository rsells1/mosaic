import { Image } from '@/components/ui/image';
import { creatorFirstName } from '@/lib/reelProjects';
import { cn } from '@/lib/utils';

/** Round AI creator portrait, with an initial when the portrait is missing. */
export default function CreatorAvatar({ creator, size = 52, className }) {
  return (
    <span
      className={cn('relative block shrink-0 overflow-hidden rounded-full bg-tint-strong', className)}
      style={{ width: size, height: size }}
    >
      {creator?.avatar_image ? (
        <Image
          src={creator.avatar_image}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center t-label text-ink-muted">
          {creatorFirstName(creator).charAt(0)}
        </span>
      )}
    </span>
  );
}
