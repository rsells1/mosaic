import { Link } from 'react-router-dom';
import { Check, LayoutTemplate } from 'lucide-react';

// The brand kit's ad templates a campaign builds its stills on: all of them
// (the director picks one per concept), a chosen few, or none.
export default function TemplatePicker({ kit, mode, ids, onChange }) {
  const templates = (Array.isArray(kit?.templates) ? kit.templates : []).filter((template) => template?.url);
  const ready = templates.filter((template) => template.spec?.layout);
  if (!kit) return null;
  if (!templates.length) {
    return (
      <p className="flex items-center gap-2 t-caption text-ink-muted">
        <LayoutTemplate size={14} strokeWidth={1.75} />
        Have past ads or layouts? Add them as templates in{' '}
        <Link to="/brand-kits" className="underline">
          Brand kits
        </Link>{' '}
        and the stills are built on them.
      </p>
    );
  }
  const on = mode !== 'off';
  const picked = ids.filter((id) => ready.some((template) => template.id === id));
  const toggle = (id) => onChange({ mode: 'auto', ids: picked.includes(id) ? picked.filter((item) => item !== id) : [...picked, id] });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="t-label text-ink">Use your templates' layouts</p>
          <p className="mt-0.5 t-caption text-ink-muted">
            {!on
              ? 'Off: the director designs every layout from scratch.'
              : picked.length
                ? `Only the ${picked.length} you picked. The director borrows the composition of one per concept.`
                : `All ${ready.length} read templates. The director borrows the composition of one per concept.`}
            {templates.length > ready.length ? ` ${templates.length - ready.length} still being read.` : ''}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Use your templates' layouts"
          onClick={() => onChange({ mode: on ? 'off' : 'auto', ids: picked })}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-brand' : 'bg-line'}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
        </button>
      </div>
      {on && ready.length ? (
        <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }}>
          {ready.map((template) => {
            const chosen = picked.includes(template.id);
            return (
              <button
                key={template.id}
                type="button"
                aria-pressed={chosen}
                title={`${template.name}${template.spec?.summary ? ` — ${template.spec.summary}` : ''}`}
                onClick={() => toggle(template.id)}
                className={`relative overflow-hidden rounded-card border text-left transition ${
                  chosen ? 'border-brand ring-2 ring-brand/30' : picked.length ? 'border-line opacity-60 hover:opacity-100' : 'border-line hover:border-ink-muted'
                }`}
              >
                <img src={template.url} alt="" className="aspect-[4/5] w-full bg-tint object-contain" loading="lazy" />
                <span className="block truncate px-1.5 py-1 t-caption text-ink">{template.name}</span>
                {chosen ? (
                  <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-brand text-white">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
