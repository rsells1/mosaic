import { AlertTriangle, Heart, MessageCircle, Plus, Share } from 'lucide-react';
import { Image } from '@/components/ui/image';
import PlayTriangle from '@/components/PlayTriangle';
import { creatorFirstName } from '@/lib/reelProjects';

const FILL = 'absolute inset-0 block overflow-hidden rounded-card';
const CHIP = 'absolute rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-[#f5f4f0]';

/**
 * One take in any state. Fills a 9:16 box and only renders inline elements so it can sit
 * inside a button. `playing` plays the clip muted; everything else stays on its poster.
 */
export default function TakeSlot({ take, creator, index, total, compact = false, playing = false }) {
  if (take.state === 'video') {
    return (
      <VideoTake take={take} creator={creator} compact={compact} playing={playing} />
    );
  }
  if (take.state === 'draft') {
    return (
      <span className={`${FILL} flex flex-col items-center justify-center gap-3 border-[1.5px] border-dashed border-ink-muted bg-raised p-4 text-center`}>
        {compact ? (
          <span className="t-body-sm text-ink-muted">Not rendered yet</span>
        ) : (
          <>
            <span className="grid h-12 w-12 place-items-center rounded-btn bg-brand-soft text-ink">
              <Plus size={20} strokeWidth={1.75} />
            </span>
            <span className="t-body font-semibold text-ink">Draft</span>
            <span className="t-caption text-ink-muted">
              {take.hook ? 'Script written · not rendered' : 'Not rendered yet'}
            </span>
          </>
        )}
      </span>
    );
  }

  const failed = take.state === 'failed';
  const queued = take.state === 'queued';
  const label = failed
    ? 'Rendering stopped'
    : queued
      ? 'Queued'
      : `Rendering video ${index + 1} of ${total}`;

  // A still from the pipeline shows through once the ad image exists. Text sits on a scrim.
  const onImage = Boolean(take.poster);
  return (
    <span className={`${FILL} border border-line bg-raised`}>
      {take.poster ? (
        <Image
          src={take.poster}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      {onImage ? <span className="absolute inset-0 bg-[#121218]/55" /> : null}
      {!failed && !queued ? <span className="reel-shimmer absolute inset-0" /> : null}
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3.5 text-left">
        <span className={`flex items-center gap-1.5 t-body-sm ${onImage ? 'text-white' : failed ? 'text-danger' : 'text-ink-muted'}`}>
          {failed ? <AlertTriangle size={16} strokeWidth={1.75} className="shrink-0" /> : null}
          {label}
        </span>
        {!failed && take.step && !queued ? (
          <span className={`t-caption ${onImage ? 'text-white/80' : 'text-ink-muted'}`}>{take.step}</span>
        ) : null}
        {!failed ? (
          <span className={`block h-1 overflow-hidden rounded-[2px] ${onImage ? 'bg-white/25' : 'bg-line'}`}>
            <span
              className="block h-full bg-brand transition-[width] duration-700"
              style={{ width: `${take.progress}%` }}
            />
          </span>
        ) : null}
      </span>
    </span>
  );
}

function VideoTake({ take, creator, compact, playing }) {
  const poster = take.poster || creator?.avatar_image;
  return (
    <span className={`${FILL} bg-tint-strong text-[#f5f4f0]`}>
      {poster ? (
        <Image
          src={poster}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      {playing ? (
        <video
          src={take.videoUrl}
          poster={poster || undefined}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}

      {take.duration ? <span className={`${CHIP} right-2 top-2`}>{take.duration}</span> : null}

      {take.caption && !compact ? (
        <span className="absolute left-1/2 top-[28%] w-max max-w-[84%] -translate-x-1/2 rounded-chip bg-white px-2 py-1 text-center text-[13px] font-semibold leading-[18px] text-[#121218]">
          {take.caption.pre}
          {take.caption.hl ? (
            <span className="rounded-[3px] bg-coral px-[3px] text-[#121218]">{take.caption.hl}</span>
          ) : null}
          {take.caption.post}
        </span>
      ) : null}

      {compact ? (
        <span
          className="absolute inset-0 grid place-items-center text-white"
          style={{ filter: 'drop-shadow(0 2px 10px rgba(0,0,0,0.35))' }}
        >
          <PlayTriangle size={26} />
        </span>
      ) : (
        <span aria-hidden="true" className="absolute bottom-10 right-2 flex flex-col gap-3 text-white">
          <Heart size={18} strokeWidth={1.75} />
          <MessageCircle size={18} strokeWidth={1.75} />
          <Share size={18} strokeWidth={1.75} />
        </span>
      )}

      <span className={`${CHIP} bottom-2 left-2 max-w-[calc(100%-16px)] truncate`}>
        AI creator · {creatorFirstName(creator)}
      </span>
    </span>
  );
}
