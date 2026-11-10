import { Textarea } from '@/components/ui/textarea';

export const VIDEO_LENGTHS = [15, 30, 45, 60];

export default function DirectionPanel({ casting, onCasting, seconds, onSeconds, disabled }) {
  return (
    <section className="rounded-card border border-line bg-canvas px-4 py-4">
      <p className="t-label text-ink">What should they do?</p>
      <p className="mt-1 t-caption text-ink-muted">
        Optional. Direct the creator's acting — this goes straight into the video model.
      </p>
      <Textarea
        value={casting?.direction || ''}
        onChange={(event) => onCasting({ direction: event.target.value.slice(0, 320) })}
        placeholder="Hold the bottle up to the camera, smile on the first line, point at the label at the end."
        className="mt-3 min-h-[88px] resize-none bg-raised"
        disabled={disabled}
      />

      <div className="mt-5">
        <p className="t-label text-ink">Length</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {VIDEO_LENGTHS.map((value) => {
            const active = value === seconds;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onSeconds(value)}
                aria-pressed={active}
                disabled={disabled}
                className={`rounded-chip border px-3 py-1.5 t-caption transition-colors ${
                  active
                    ? 'border-transparent bg-brand-soft text-ink ring-2 ring-brand'
                    : 'border-line bg-raised text-ink-muted hover:bg-tint'
                }`}
              >
                {value}s
              </button>
            );
          })}
        </div>
        <p className="mt-2 t-caption text-ink-muted">
          Each ad is eight to ten quick shots of the creator using the product, with one voiceover
          over the whole thing.
        </p>
      </div>
    </section>
  );
}