import { Film, Image as ImageIcon } from 'lucide-react';
import { MAX_ADS, VOLUME_PRESETS } from '@/lib/studio';
import Toggle from '@/components/studio/Toggle';

function Row({ icon: Icon, label, value, max, onChange, accent }) {
  const fill = `${Math.round((value / Math.max(1, max)) * 100)}%`;
  return (
    <div className="studio-panel rounded-card p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 t-label text-ink">
          <span className={`grid h-7 w-7 place-items-center rounded-full ${accent}`}>
            <Icon size={14} />
          </span>
          {label}
        </span>
        <input
          type="number"
          min={0}
          max={max}
          value={value}
          onChange={(event) => onChange(Math.max(0, Math.min(max, Math.round(Number(event.target.value) || 0))))}
          className="h-9 w-20 rounded-btn border border-white/10 bg-white/[0.04] px-2 text-right font-mono t-body text-ink"
          aria-label={`${label} count`}
        />
      </div>
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="studio-range mt-4"
        style={/** @type {any} */ ({ '--fill': fill })}
        aria-label={label}
      />
    </div>
  );
}

export default function VolumeControl({ images, videos, onImages, onVideos }) {
  const total = images + videos;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {VOLUME_PRESETS.map((preset) => (
          <Toggle
            key={preset.id}
            on={preset.images === images && preset.videos === videos}
            onClick={() => {
              onImages(preset.images);
              onVideos(preset.videos);
            }}
          >
            {preset.label}
            <span className="font-mono t-caption opacity-60">{preset.images + preset.videos}</span>
          </Toggle>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Row
          icon={ImageIcon}
          label="Image ads"
          value={images}
          max={MAX_ADS - videos}
          onChange={onImages}
          accent="bg-brand/25 text-ink"
        />
        <Row
          icon={Film}
          label="Video ads"
          value={videos}
          max={MAX_ADS - images}
          onChange={onVideos}
          accent="bg-coral/25 text-ink"
        />
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
        <div className="bg-brand transition-all" style={{ width: `${(images / Math.max(1, MAX_ADS)) * 100}%` }} />
        <div className="bg-coral transition-all" style={{ width: `${(videos / Math.max(1, MAX_ADS)) * 100}%` }} />
      </div>
      <p className="t-caption text-ink-muted">
        {total} of {MAX_ADS} ads per batch. Opus spreads them across every concept, format and placement.
      </p>
    </div>
  );
}
