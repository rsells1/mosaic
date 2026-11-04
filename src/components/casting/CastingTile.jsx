import { Heart, MessageCircle, Share } from 'lucide-react';
import CreatorImage from '@/components/casting/CreatorImage';

const CHIP = 'absolute rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-[#f5f4f0]';

/**
 * A 9:16 creator tile: the real portrait, the line as a caption and the AI creator label.
 * The portrait moves slightly while a take runs. Its speed follows Energy.
 */
export default function CastingTile({ creator, src, caption, duration, speaking = false, settingLabel }) {
  const portrait = src || creator?.avatar_image;
  return (
    <div className="relative aspect-[9/16] w-full overflow-hidden rounded-card bg-tint-strong text-[#f5f4f0]">
      {portrait ? (
        <CreatorImage
          src={portrait}
          width={720}
          height={1280}
          alt={`${creator?.name || 'Creator'}, AI creator`}
          className={`absolute inset-0 h-full w-full object-cover ${speaking ? 'cast-talk' : ''}`}
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center px-3 text-center t-caption text-ink-muted">
          Portrait not generated yet
        </span>
      )}

      {duration ? <span className={`${CHIP} right-2 top-2`}>{duration}</span> : null}
      {settingLabel ? <span className={`${CHIP} left-2 top-2`}>{settingLabel}</span> : null}

      {/* Sits below the face, so the portrait stays readable. */}
      <span className="absolute bottom-[19%] left-1/2 w-max max-w-[84%] -translate-x-1/2 rounded-chip bg-white px-2 py-1 text-center text-[13px] font-semibold leading-[18px] text-[#121218]">
        {caption.pre ? `${caption.pre} ` : ''}
        <span className="rounded-[3px] bg-coral px-[3px] text-[#121218]">{caption.hl}</span>
      </span>

      <span aria-hidden="true" className="absolute right-2 top-10 flex flex-col gap-3 text-white" style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.5))' }}>
        <Heart size={18} strokeWidth={1.75} />
        <MessageCircle size={18} strokeWidth={1.75} />
        <Share size={18} strokeWidth={1.75} />
      </span>

      <span className={`${CHIP} bottom-2 left-2 max-w-[calc(100%-16px)] truncate`}>
        AI creator · {String(creator?.name || '').split(/\s+/)[0]}
      </span>
    </div>
  );
}
