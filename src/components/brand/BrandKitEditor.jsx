import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage } from '@/lib/api';
import Btn from '@/components/Btn';
import ChipList from '@/components/create/ChipList';

const FIELDS = [
  { key: 'name', label: 'Brand name', rows: 1 },
  { key: 'tagline', label: 'Tagline', rows: 1 },
  { key: 'audience', label: 'Target audience', rows: 2 },
  { key: 'tone', label: 'Tone of voice', rows: 3 },
];

const TEXT_KEYS = ['name', 'tagline', 'audience', 'tone', 'key_claims', 'words_to_avoid'];

const pick = (brand) =>
  Object.fromEntries(
    TEXT_KEYS.map((key) => [
      key,
      brand[key] ?? (key === 'key_claims' || key === 'words_to_avoid' ? [] : ''),
    ])
  );

// The words behind a kit: how the brand speaks, and what scripts may and may not say.
export default function BrandKitEditor({ brand, onSaved }) {
  const [draft, setDraft] = useState(() => pick(brand));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft(pick(brand));
    setError('');
  }, [brand]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(pick(brand));

  const patch = (changes) => {
    setSaved(false);
    setDraft((prev) => ({ ...prev, ...changes }));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await base44.entities.Brand.update(brand.id, draft);
      await onSaved();
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, 'That did not save. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Brand voice" className="rounded-panel border border-line bg-raised p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="t-h3 text-ink">Voice and rules</h2>
          <p className="t-body-sm text-ink-muted">Every script Mosaic writes for this kit follows these.</p>
        </div>
        <div className="flex items-center gap-3">
          {saved && !dirty ? (
            <span className="inline-flex items-center gap-1.5 t-caption text-success">
              <Check size={14} strokeWidth={2} />
              Saved
            </span>
          ) : null}
          <Btn variant="secondary" onClick={save} disabled={saving || !dirty}>
            {saving ? <Loader2 size={16} strokeWidth={1.75} className="animate-spin" /> : null}
            {saving ? 'Saving…' : 'Save changes'}
          </Btn>
        </div>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {FIELDS.map((field) => (
          <label key={field.key} className={field.rows > 1 ? 'md:col-span-2' : ''}>
            <span className="t-caption text-ink-muted">{field.label}</span>
            {field.rows === 1 ? (
              <input
                className="field mt-1"
                value={draft[field.key]}
                onChange={(event) => patch({ [field.key]: event.target.value })}
              />
            ) : (
              <textarea
                rows={field.rows}
                className="field mt-1 resize-y"
                value={draft[field.key]}
                onChange={(event) => patch({ [field.key]: event.target.value })}
              />
            )}
          </label>
        ))}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <ChipList
          label="Claims allowed"
          items={draft.key_claims}
          placeholder="Add a claim"
          onChange={(value) => patch({ key_claims: value })}
        />
        <ChipList
          label="Words to avoid"
          items={draft.words_to_avoid}
          placeholder="Add a word"
          onChange={(value) => patch({ words_to_avoid: value })}
        />
      </div>

      {error ? <p className="mt-4 t-body-sm text-danger">{error}</p> : null}
    </section>
  );
}
