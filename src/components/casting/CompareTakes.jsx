import { Focus, Loader2, Plus, X } from 'lucide-react';
import PlayTriangle from '@/components/PlayTriangle';
import CastingTile from '@/components/casting/CastingTile';

export const SHORTLIST_MAX = 3;

/** Up to 3 shortlisted creators with the same line. "Play all takes" speaks them in turn. */
export default function CompareTakes({ shortlist, audition, energy, onPlayAll, onFocus, onRemove }) {
  const slots = Array.from({ length: SHORTLIST_MAX }, (_, index) => shortlist[index] || null);
  const anyBusy = Boolean(audition.busyId);

  return (
    <section aria-label="Compare takes" className="flex flex-col gap-5 rounded-panel border border-line bg-raised p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="t-h2 text-ink">Compare takes</h2>
          <span className="t-body-sm text-ink-muted">
            Your shortlist says the same line, one after the other. {shortlist.length} of {SHORTLIST_MAX} picked.
          </span>
        </div>
        <button
          type="button"
          onClick={onPlayAll}
          disabled={shortlist.length === 0 || anyBusy || !audition.line.trim()}
          className="inline-flex h-11 items-center gap-2 rounded-btn bg-ink px-4 t-label text-canvas transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {anyBusy ? <Loader2 size={16} strokeWidth={1.75} className="animate-spin" /> : <PlayTriangle size={14} />}
          {anyBusy ? 'Getting the voice…' : 'Play all takes'}
        </button>
      </div>
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-3 cast-energy-${energy}`}>
        {slots.map((creator, index) => {
          if (!creator) {
            return (
              <div
                key={`empty-${index}`}
                className="flex aspect-[9/16] flex-col items-center justify-center gap-3 rounded-card border-[1.5px] border-dashed border-ink-muted p-6 text-center text-ink-muted"
              >
                <span className="grid h-12 w-12 place-items-center rounded-btn bg-brand-soft text-ink">
                  <Plus size={20} strokeWidth={1.75} />
                </span>
                <span className="t-body-sm">Drag the field, then add whoever’s in frame</span>
              </div>
            );
          }
          const speaking = audition.playing && audition.activeId === creator.id;
          return (
            <div key={creator.id} className="flex min-w-0 flex-col gap-2.5">
              <div className={`relative rounded-card ${speaking ? 'ring-2 ring-brand' : ''}`}>
                <CastingTile
                  creator={creator}
                  caption={audition.captionFor(creator.id)}
                  duration={audition.duration}
                  speaking={speaking}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate t-body font-semibold text-ink">{creator.name}</span>
                  <span className="truncate t-caption font-normal text-ink-muted">
                    AI creator{creator.vibe ? ` · ${creator.vibe}` : ''}
                  </span>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <SmallButton label={`Put ${creator.name} in frame`} onClick={() => onFocus(creator)} Icon={Focus} />
                  <SmallButton label={`Remove ${creator.name} from shortlist`} onClick={() => onRemove(creator)} Icon={X} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SmallButton({ label, onClick, Icon }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-10 w-10 place-items-center rounded-btn border border-line bg-canvas text-ink transition-colors hover:bg-tint-strong"
    >
      <Icon size={16} strokeWidth={1.75} />
    </button>
  );
}
