import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, AudioLines, Film, Heart, Image as ImageIcon, Layers3, Play } from 'lucide-react';
import { ASPECT_INFO, STAGE_LABELS, modelLabel } from '@/lib/studio';
import { DIRECTION_ICONS } from '@/components/studio/icons';

function Storyboard({ creative }) {
  const Icon = DIRECTION_ICONS[creative.direction] || ImageIcon;
  return (
    <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-br from-[#171a2e] via-[#12121a] to-[#241614] p-4 pt-10">
      <div className="flex items-center gap-2 t-caption text-ink-muted">
        <Icon size={13} />
        <span className="truncate">{creative.concept_name}</span>
      </div>
      <div>
        {creative.kind === 'image' && creative.overlay_lines?.length ? (
          <p className="line-clamp-3 font-semibold leading-tight text-white/90" style={{ fontSize: 18 }}>
            {creative.overlay_lines[0]}
          </p>
        ) : (
          <p className="line-clamp-3 t-body-sm italic text-white/70">{creative.image_prompt}</p>
        )}
        {creative.spoken_line ? (
          <p className="mt-2 line-clamp-2 t-caption text-coral">“{creative.spoken_line}”</p>
        ) : null}
      </div>
    </div>
  );
}

export default function CreativeCard({ creative, catalog, onOpen, onFavorite }) {
  const video = useRef(null);
  const info = ASPECT_INFO[creative.aspect_ratio] || ASPECT_INFO['9:16'];
  const rendering = ['queued', 'keyframe', 'motion'].includes(creative.status);
  const models = (creative.used_models?.length ? creative.used_models : [creative.image_model, creative.video_model]).filter(Boolean);
  const showVideo = creative.status === 'ready' && creative.video_url;
  const showImage = creative.image_url && !showVideo;

  return (
    <article
      className="group relative overflow-hidden rounded-card border border-white/[0.08] bg-white/[0.02] transition-all hover:border-white/25 hover:shadow-overlay"
      onMouseEnter={() => video.current?.play().catch(() => {})}
      onMouseLeave={() => {
        if (video.current) {
          video.current.pause();
          video.current.currentTime = 0;
        }
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        className="relative block w-full overflow-hidden text-left"
        style={{ aspectRatio: `${info.w} / ${info.h}` }}
        aria-label={`Open ${creative.title}`}
      >
        {showVideo ? (
          <video
            ref={video}
            src={creative.video_url}
            poster={creative.image_url || undefined}
            muted
            loop
            playsInline
            preload="none"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : showImage ? (
          <img src={creative.image_url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <Storyboard creative={creative} />
        )}

        {rendering ? (
          <div className="studio-scan absolute inset-0 overflow-hidden bg-black/30">
            <div className="absolute inset-x-3 bottom-3 rounded-[10px] bg-black/60 px-3 py-2 backdrop-blur">
              <p className="flex items-center gap-2 t-caption text-white">
                <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-coral" />
                {creative.stage_label || STAGE_LABELS[creative.status]}
              </p>
            </div>
          </div>
        ) : null}

        {creative.status === 'failed' ? (
          <div className="absolute inset-0 grid place-items-center bg-black/60 p-4 text-center">
            <div>
              <AlertTriangle size={20} className="mx-auto text-coral" />
              <p className="mt-2 line-clamp-3 t-caption text-white/80">{creative.error_message || 'Did not render'}</p>
            </div>
          </div>
        ) : null}

        <div className="absolute left-2 top-2 flex gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 t-caption text-white backdrop-blur">
            {creative.kind === 'video' ? <Film size={11} /> : <ImageIcon size={11} />}
            {creative.aspect_ratio}
            {creative.kind === 'video' && creative.duration_s ? ` · ${creative.duration_s}s` : ''}
          </span>
          {creative.spoken_line ? (
            <span className="inline-flex items-center rounded-full bg-coral/80 px-1.5 py-0.5 text-white">
              <AudioLines size={11} />
            </span>
          ) : null}
        </div>

        {showVideo ? (
          <span className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition-opacity group-hover:opacity-0">
            <Play size={14} fill="currentColor" />
          </span>
        ) : null}
      </button>

      <button
        type="button"
        onClick={onFavorite}
        aria-label={creative.favorite ? 'Remove from favourites' : 'Add to favourites'}
        className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full backdrop-blur transition-all ${
          creative.favorite ? 'bg-coral text-white' : 'bg-black/45 text-white opacity-0 group-hover:opacity-100'
        }`}
      >
        <Heart size={14} fill={creative.favorite ? 'currentColor' : 'none'} />
      </button>

      {creative.image_url && !rendering ? (
        <Link
          to={`/studio/${creative.campaign_id}/edit/${creative.id}`}
          className="studio-cta absolute left-1/2 top-[38%] inline-flex -translate-x-1/2 translate-y-2 items-center gap-1.5 pointer-events-none rounded-full px-3.5 py-2 t-caption font-semibold text-white opacity-0 transition-all group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
        >
          <Layers3 size={13} />
          {creative.layers?.layers?.length > 1 ? 'Edit layers' : 'Open in Studio'}
        </Link>
      ) : null}

      <div className="p-3">
        <p className="line-clamp-1 t-label text-ink">{creative.headline || creative.title}</p>
        <p className="mt-0.5 line-clamp-1 t-caption text-ink-muted">
          {creative.platform} · {creative.concept_name || STAGE_LABELS[creative.status]}
        </p>
        <div className="mt-2 flex flex-wrap gap-1">
          {models.map((key, index) => (
            <span key={`${key}-${index}`} className="rounded-chip bg-white/[0.06] px-1.5 py-0.5 t-caption text-ink-muted">
              {modelLabel(catalog, key)}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
