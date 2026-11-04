import { ArrowRight, Check, Heart, Plus, Sparkles } from 'lucide-react';
import Btn from '@/components/Btn';
import AngleStrip from '@/components/creators/AngleStrip';
import Segmented from '@/components/creators/Segmented';
import { creatorShots } from '@/components/creators/AnglePicker';
import { ENERGIES, MAX_LINE_CHARS, SETTINGS } from '@/lib/casting';

const capitalize = (text) => String(text || '').charAt(0).toUpperCase() + String(text || '').slice(1);
const firstName = (name) => String(name || '').split(/\s+/)[0];

/** The creator who is in frame: who they are, every angle, and the direction for the cast. */
export default function CreatorCard({
  creator,
  line,
  setLine,
  energy,
  setEnergy,
  setting,
  setSetting,
  inShortlist,
  shortlistFull,
  onToggleShortlist,
  favorite,
  onFavorite,
  onCast,
}) {
  const first = firstName(creator.name);
  const shots = creatorShots(creator);
  const facts = [
    creator.age_range ? `in their ${creator.age_range}` : '',
    creator.gender ? capitalize(creator.gender) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      aria-label={`${creator.name}, AI creator`}
      className="rounded-panel border border-line bg-raised p-5 md:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-chip bg-brand-soft px-2 py-1 t-caption text-ink">
            <Sparkles size={13} strokeWidth={2} />
            AI creator{creator.vibe ? ` · ${capitalize(creator.vibe)}` : ''}
          </span>
          <h2 aria-live="polite" className="break-words t-h1 text-ink">
            {creator.name}
          </h2>
          <p className="t-body text-ink-muted">
            {creator.tagline || 'Ready for your next ad.'}
            {facts ? ` · ${facts}` : ''}
          </p>
          {(creator.niche_tags || []).length ? (
            <div className="flex flex-wrap gap-1.5">
              {creator.niche_tags.slice(0, 4).map((tag) => (
                <span key={tag} className="rounded-chip border border-line bg-canvas px-2 py-1 t-caption text-ink">
                  {capitalize(tag)}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onFavorite}
            aria-pressed={favorite}
            aria-label={favorite ? `Remove ${creator.name} from favorites` : `Save ${creator.name} to favorites`}
            className="grid h-11 w-11 place-items-center rounded-btn border border-line bg-raised hover:bg-tint"
          >
            <Heart size={17} strokeWidth={1.9} className={favorite ? 'fill-coral text-coral' : 'text-ink-muted'} />
          </button>
          <Btn
            variant="secondary"
            aria-pressed={inShortlist}
            className={inShortlist ? 'border-brand bg-brand-soft' : ''}
            onClick={onToggleShortlist}
          >
            {inShortlist ? <Check size={16} strokeWidth={1.75} /> : <Plus size={16} strokeWidth={1.75} />}
            {inShortlist ? 'On your shortlist' : shortlistFull ? 'Swap into shortlist' : 'Add to shortlist'}
          </Btn>
        </div>
      </div>

      <div className="mt-5 grid gap-6 border-t border-line pt-5 lg:grid-cols-2 lg:gap-8">
        <div className="flex min-w-0 flex-col gap-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="t-label text-ink">Every angle</h3>
            <span className="t-caption text-ink-muted">
              {shots.length > 1 ? `${shots.length} shots · all go to the model` : 'More angles on the way'}
            </span>
          </div>
          <AngleStrip key={creator.id} creator={creator} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label htmlFor="casting-line" className="t-label text-ink">
              Give them a line
            </label>
            <textarea
              id="casting-line"
              rows={2}
              value={line}
              maxLength={MAX_LINE_CHARS}
              onChange={(event) => setLine(event.target.value.slice(0, MAX_LINE_CHARS))}
              className="field resize-none bg-canvas"
            />
            <span className="t-caption text-ink-muted">
              It opens the first script when you cast them. {MAX_LINE_CHARS - line.length} characters left.
            </span>
          </div>

          <div className="flex flex-col gap-3">
            <Segmented
              label="Energy"
              options={ENERGIES.map(([key, name]) => ({ key, name }))}
              value={energy}
              onChange={setEnergy}
            />
            <Segmented
              label="Setting"
              options={SETTINGS.map(([key, name, swatch]) => ({ key, name, swatch }))}
              value={setting}
              onChange={setSetting}
            />
            <span className="t-caption text-ink-muted">Both carry into the video when you cast them.</span>
          </div>

          <Btn onClick={onCast} className="mt-auto w-full">
            Cast {first} in a project
            <ArrowRight size={18} strokeWidth={1.75} />
          </Btn>
        </div>
      </div>
    </section>
  );
}