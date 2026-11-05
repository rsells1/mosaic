import { useState } from 'react';
import { Link2, Loader2, Plus, X } from 'lucide-react';
import Btn from '@/components/Btn';

// Links the user gives the scan so it pulls the exact products they sell,
// instead of whatever the homepage happens to link to.
export default function ProductPages({ brand, scanning, onAdd, onRemove, onSync }) {
  const [value, setValue] = useState('');
  const pages = brand.product_pages || [];

  const submit = async (event) => {
    event.preventDefault();
    const next = value.trim();
    if (!next) return;
    setValue('');
    await onAdd(/^https?:\/\//i.test(next) ? next : `https://${next}`);
  };

  return (
    <section className="rounded-card border border-line bg-raised p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="t-label text-ink">Product pages</p>
          <p className="mt-0.5 t-caption text-ink-muted">
            Give the scan a product or collection page and it pulls those products into this kit.
          </p>
        </div>
        {pages.length ? (
          <Btn variant="secondary" size="sm" onClick={onSync} disabled={scanning}>
            {scanning ? <Loader2 size={14} strokeWidth={1.75} className="animate-spin" /> : null}
            {scanning ? 'Pulling…' : 'Pull these products'}
          </Btn>
        ) : null}
      </div>

      {pages.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {pages.map((page) => (
            <span
              key={page}
              className="inline-flex max-w-full items-center gap-2 rounded-chip border border-line bg-canvas px-2.5 py-1.5"
            >
              <Link2 size={13} strokeWidth={1.75} className="shrink-0 text-ink-muted" />
              <span className="truncate t-caption text-ink">{page.replace(/^https?:\/\//i, '')}</span>
              <button
                type="button"
                onClick={() => onRemove(page)}
                aria-label={`Remove ${page}`}
                className="shrink-0 text-ink-muted transition-colors hover:text-ink"
              >
                <X size={13} strokeWidth={2} />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          className="field h-11 flex-1"
          type="text"
          inputMode="url"
          placeholder="yourstore.com/collections/bestsellers"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label="Product page address"
          disabled={scanning}
        />
        <Btn type="submit" variant="secondary" disabled={scanning || !value.trim()} className="shrink-0">
          <Plus size={16} strokeWidth={1.75} />
          Add and pull in
        </Btn>
      </form>
    </section>
  );
}