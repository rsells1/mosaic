import { useEffect, useState } from 'react';
import { ArrowRight, Check, Heart, Loader2, Plus } from 'lucide-react';
import CreatorImage from '@/components/casting/CreatorImage';
import Btn from '@/components/Btn';
import PlayTriangle from '@/components/PlayTriangle';
import CastingTile from '@/components/casting/CastingTile';
import { creatorShots } from '@/components/creators/AnglePicker';

export const ENERGIES = [
  ['calm', 'Calm'],
  ['natural', 'Natural'],
  ['hype', 'Hype'],
];

export const SETTINGS = [
  ['own', 'Their space', null],
  ['bathroom', 'Bathroom', '#C9E0E3'],
  ['kitchen', 'Kitchen', '#F2E3C4'],
  ['street', 'Street', '#3A3A45'],
];

const ANGLE_LABELS = ['Front', '3/4 left', '3/4 right', 'Profile'];

const WAVE = Array.from({ length: 28 }, (_, i) => ({
  height: `${35 + ((i * 41) % 65)}%`,
  background: i % 6 === 2 ? 'var(--coral)' : 'var(--link)',
  animationDelay: `${(-(i * 0.07)).toFixed(2)}s`,
}));

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const firstName = (name) => String(name || '').split(/\s+/)[0];

export default function AuditionPanel({
  creator,
  audition,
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
  const shots = creatorShots(creator);
  const [shot, setShot] = useState('');
  useEffect(() => setShot(''), [creator.id]);

  const first = firstName(creator.name);
  const speaking = audition.playing && audition.activeId === creator.id;
  const busy = audition.busyId === creator.id;
  const settingLabel = setting === 'own' ? '' : SETTINGS.find((row) => row[0] === setting)?.[1];
  const details = [creator.tagline, creator.age_range].filter(Boolean).join(' · ');

  return (
    <aside
      aria-label="Audition"
      className="flex min-w-0 flex-[1_1_380px] flex-col gap-[18px] rounded-panel border border-line bg-raised p-5"
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className={`relative w-[168px] shrink-0 cast-energy-${energy}`}>
          <CastingTile
            creator={creator}
            src={shot}
            caption={audition.captionFor(creator.id)}
            duration={audition.duration}
            speaking={speaking}
            settingLabel={speaking ? '' : settingLabel}
          />
          {speaking ? (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-chip bg-coral px-2 py-0.5 t-caption font-semibold text-[#121218]">
              <span className="reel-live h-1.5 w-1.5 rounded-full bg-[#121218]" />
              Take
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-[1_1_160px] flex-col gap-2 self-stretch">
          <div className="flex items-center justify-between gap-2">
            <span className="t-caption text-ink-muted">Now auditioning</span>
            <button
              type="button"
              onClick={onFavorite}
              aria-pressed={favorite}
              aria-label={favorite ? `Remove ${creator.name} from favorites` : `Save ${creator.name} to favorites`}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-raised hover:bg-tint"
            >
              <Heart size={16} strokeWidth={1.9} className={favorite ? 'fill-coral text-coral' : 'text-ink-muted'} />
            </button>
          </div>
          <h2 aria-live="polite" className="break-words t-h1 text-ink">
            {creator.name}
          </h2>
          <span className="t-body-sm text-ink-muted">AI creator{details ? ` · ${details}` : ''}</span>
          <div className="flex flex-wrap gap-1.5">
            {creator.vibe ? (
              <span className="rounded-chip bg-brand-soft px-2 py-1 t-caption text-ink">{capitalize(creator.vibe)}</span>
            ) : null}
            {(creator.niche_tags || []).slice(0, 2).map((tag) => (
              <span key={tag} className="rounded-chip border border-line bg-canvas px-2 py-[3px] t-caption text-ink">
                {capitalize(tag)}
              </span>
            ))}
          </div>
          {creator.voice_style ? (
            <p className="t-body-sm text-ink">{capitalize(creator.voice_style).replace(/\.+\s*$/, '')}.</p>
          ) : null}
          <div aria-hidden="true" className="mt-auto flex h-7 items-center gap-[3px]">
            {WAVE.map((bar, index) => (
              <span
                key={index}
                className="cast-wave flex-1 rounded-[2px]"
                style={{ ...bar, animationPlayState: speaking ? 'running' : 'paused' }}
              />
            ))}
          </div>
        </div>
      </div>

      {shots.length > 1 ? (
        <div role="group" aria-label="Angles" className="flex gap-2">
          {shots.map((src, index) => {
            const on = (shot || shots[0]) === src;
            return (
              <button
                key={src}
                type="button"
                aria-pressed={on}
                aria-label={ANGLE_LABELS[index] || 'Angle'}
                onClick={() => setShot(src)}
                className={`relative h-14 w-10 shrink-0 overflow-hidden rounded-chip border ${
                  on ? 'border-transparent ring-2 ring-brand' : 'border-line'
                }`}
              >
                <CreatorImage
                  src={src}
                  width={80}
                  height={112}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <label htmlFor="audition-line" className="t-label text-ink">
          Give them a line
        </label>
        <textarea
          id="audition-line"
          rows={2}
          value={audition.line}
          onChange={(event) => audition.setLine(event.target.value)}
          className="field resize-none bg-canvas"
        />
        <span className="t-caption text-ink-muted">
          Your line opens the first script when you cast them. {audition.charsLeft} characters left.
        </span>
      </div>

      <div className="flex flex-col gap-3">
        <Segmented
          label="Energy"
          options={ENERGIES.map(([key, name]) => ({ key, name }))}
          value={energy}
          onChange={(key) => {
            setEnergy(key);
            audition.typeOut(creator.id, key);
          }}
        />
        <Segmented
          label="Setting"
          options={SETTINGS.map(([key, name, swatch]) => ({ key, name, swatch }))}
          value={setting}
          onChange={setSetting}
        />
        <span className="t-caption text-ink-muted">Both carry into the video when you cast them.</span>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Btn
            variant="secondary"
            className="flex-auto"
            disabled={busy || !audition.line.trim()}
            onClick={() => audition.speak(creator.id, energy)}
          >
            {busy ? <Loader2 size={16} strokeWidth={1.75} className="animate-spin" /> : <PlayTriangle size={14} />}
            {busy ? 'Getting the voice…' : `Hear ${first} say it`}
          </Btn>
          <Btn
            variant="secondary"
            aria-pressed={inShortlist}
            className={`flex-auto ${inShortlist ? 'border-brand bg-brand-soft' : ''}`}
            onClick={onToggleShortlist}
          >
            {inShortlist ? <Check size={16} strokeWidth={1.75} /> : <Plus size={16} strokeWidth={1.75} />}
            {inShortlist ? 'On your shortlist' : shortlistFull ? 'Swap into shortlist' : 'Add to shortlist'}
          </Btn>
        </div>
        {audition.error ? (
          <p role="alert" className="t-caption text-danger">
            {audition.error}
          </p>
        ) : null}
        <p className="t-caption text-ink-muted">
          Voice preview only. The video model performs the final voice, so it can sound different.
        </p>
        <Btn onClick={onCast} className="w-full">
          Cast {first} in a project
          <ArrowRight size={18} strokeWidth={1.75} />
        </Btn>
      </div>
    </aside>
  );
}

function Segmented({ label, options, value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="w-16 shrink-0 t-caption text-ink-muted">{label}</span>
      <div role="group" aria-label={label} className="flex flex-wrap gap-0.5 rounded-btn border border-line bg-canvas p-[3px]">
        {options.map((option) => {
          const on = option.key === value;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(option.key)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium text-ink transition-colors ${
                on ? 'bg-line' : 'hover:bg-tint'
              }`}
            >
              {option.swatch ? (
                <span className="h-2.5 w-2.5 rounded-[3px] border border-line" style={{ background: option.swatch }} />
              ) : null}
              {option.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
