import { Image } from '@/components/ui/image';

export default function CreatorTile({ creator, selected, onSelect }) {
  const play = (event) => {
    const video = event.currentTarget.querySelector('video');
    if (video) video.play().catch(() => {});
  };

  const stop = (event) => {
    const video = event.currentTarget.querySelector('video');
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
  };

  return (
    <button
      type="button"
      onClick={() => onSelect(creator.id)}
      onMouseEnter={play}
      onMouseLeave={stop}
      aria-pressed={selected}
      className={`group w-[124px] shrink-0 overflow-hidden rounded-card border text-left transition-shadow ${
        selected ? 'border-transparent ring-2 ring-brand' : 'border-line hover:shadow-hover'
      }`}
    >
      <div className="relative aspect-[9/16] bg-tint">
        <Image
          src={creator.avatar_image}
          alt={`${creator.name}, AI creator`}
          className="absolute inset-0 h-full w-full object-cover"
        />
        {creator.preview_video_url ? (
          <video
            src={creator.preview_video_url}
            muted
            loop
            playsInline
            preload="none"
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          />
        ) : null}
        <span className="absolute left-2 top-2 rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-white">
          AI creator
        </span>
      </div>
      <div className="bg-raised p-2.5">
        <p className="truncate t-label text-ink">{creator.name}</p>
        <p className="truncate t-caption text-ink-muted">{creator.tagline}</p>
      </div>
    </button>
  );
}