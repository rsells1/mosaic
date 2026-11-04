import { Focus, Plus, X } from 'lucide-react';
import CreatorImage from '@/components/casting/CreatorImage';

export const SHORTLIST_MAX = 3;

/** The shortlist, side by side: the faces you are choosing between before you cast. */
export default function CompareTakes({ shortlist, onFocus, onRemove }) {
  const slots = Array.from({ length: SHORTLIST_MAX }, (_, index) => shortlist[index] || null);

  return (
    <section aria-label="Shortlist" className="flex flex-col gap-5 rounded-panel border border-line bg-raised p-5 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="t-h2 text-ink">Your shortlist</h2>
        <span className="t-body-sm text-ink-muted">
          Side by side before you commit. {shortlist.length} of {SHORTLIST_MAX} picked.
        </span>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
          return (
            <div key={creator.id} className="flex min-w-0 flex-col gap-2.5">
              <div className="relative aspect-[9/16] overflow-hidden rounded-card bg-tint-strong">
                <CreatorImage
                  src={creator.avatar_image}
                  width={720}
                  height={1280}
                  alt={`${creator.name}, AI creator`}
                  className="h-full w-full object-cover"
                />
                <span className="absolute bottom-2 left-2 rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-[#f5f4f0]">
                  AI creator · {String(creator.name || '').split(/\s+/)[0]}
                </span>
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