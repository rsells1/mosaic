import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Image } from '@/components/ui/image';
import { Loader2, Plus, Upload, X } from 'lucide-react';
import { errorMessage } from '@/lib/api';
import Btn from '@/components/Btn';
import ChipList from '@/components/create/ChipList';

const FIELDS = [
  { key: 'name', label: 'Brand name', rows: 1 },
  { key: 'tagline', label: 'Tagline', rows: 1 },
  { key: 'audience', label: 'Target audience', rows: 2 },
  { key: 'tone', label: 'Tone of voice', rows: 3 },
];

export default function BrandKitEditor({ brand, onSaved }) {
  const [draft, setDraft] = useState(brand);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newFont, setNewFont] = useState('');
  const [newProduct, setNewProduct] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setDraft(brand);
    setError('');
  }, [brand]);

  const patch = (changes) => setDraft((prev) => ({ ...prev, ...changes }));

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const saved = await base44.entities.Brand.update(draft.id, {
        name: draft.name,
        tagline: draft.tagline || '',
        audience: draft.audience || '',
        tone: draft.tone || '',
        fonts: draft.fonts || [],
        palette: draft.palette || [],
        key_claims: draft.key_claims || [],
        words_to_avoid: draft.words_to_avoid || [],
        products: draft.products || [],
        logo_url: draft.logo_url || '',
      });
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err, 'That did not save. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const addFont = () => {
    const value = newFont.trim();
    if (!value) return;
    patch({ fonts: [...(draft.fonts || []), value] });
    setNewFont('');
  };

  const addProductPhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      patch({
        products: [
          ...(draft.products || []),
          { name: newProduct.trim() || file.name.replace(/\.[^.]+$/, ''), price: '', url: '', image: file_url },
        ],
      });
      setNewProduct('');
    } catch (err) {
      setError('That photo did not upload. Try another file.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const products = draft.products || [];

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {draft.logo_url ? (
            <span className="relative h-12 w-12 overflow-hidden rounded-card border border-line bg-raised">
              <Image src={draft.logo_url} alt="" className="absolute inset-0 h-full w-full object-contain" />
            </span>
          ) : null}
          <div>
            <h2 className="t-h3 text-ink">{draft.name}</h2>
            <p className="t-caption text-ink-muted">{draft.website_url}</p>
          </div>
        </div>
        <Btn onClick={save} disabled={saving}>
          {saving ? <Loader2 size={16} strokeWidth={1.75} className="animate-spin" /> : null}
          {saving ? 'Saving…' : 'Save kit'}
        </Btn>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {FIELDS.map((field) => (
          <label key={field.key} className={field.rows > 1 ? 'md:col-span-2' : ''}>
            <span className="t-caption text-ink-muted">{field.label}</span>
            {field.rows === 1 ? (
              <input
                className="field mt-1"
                value={draft[field.key] || ''}
                onChange={(event) => patch({ [field.key]: event.target.value })}
              />
            ) : (
              <textarea
                rows={field.rows}
                className="field mt-1 resize-y"
                value={draft[field.key] || ''}
                onChange={(event) => patch({ [field.key]: event.target.value })}
              />
            )}
          </label>
        ))}
      </div>

      <section>
        <p className="t-label text-ink">Colour palette</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {(draft.palette || []).map((color, index) => (
            <div
              key={`${color.hex}-${index}`}
              className="flex items-center gap-2 rounded-chip border border-line bg-raised px-2 py-1"
            >
              <span
                className="h-5 w-5 rounded-[4px] border border-line"
                style={{ backgroundColor: color.hex }}
              />
              <span className="t-caption text-ink">{color.hex}</span>
              <span className="t-caption text-ink-muted">{color.role}</span>
              <button
                type="button"
                aria-label={`Remove ${color.hex}`}
                onClick={() => patch({ palette: draft.palette.filter((_, i) => i !== index) })}
                className="text-ink-muted hover:text-ink"
              >
                <X size={12} strokeWidth={2} />
              </button>
            </div>
          ))}
          <label className="flex items-center gap-2 rounded-chip border border-line bg-raised px-2 py-1">
            <Plus size={12} strokeWidth={2} className="text-ink-muted" />
            <input
              type="color"
              aria-label="Add a colour"
              className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
              onChange={(event) =>
                patch({
                  palette: [...(draft.palette || []), { hex: event.target.value, role: 'accent' }],
                })
              }
            />
          </label>
        </div>
      </section>

      <section>
        <p className="t-label text-ink">Fonts</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {(draft.fonts || []).map((font, index) => (
            <span
              key={`${font}-${index}`}
              className="flex items-center gap-1.5 rounded-chip bg-tint px-2 py-1 t-caption text-ink"
            >
              {font}
              <button
                type="button"
                aria-label={`Remove ${font}`}
                onClick={() => patch({ fonts: draft.fonts.filter((_, i) => i !== index) })}
                className="text-ink-muted hover:text-ink"
              >
                <X size={11} strokeWidth={2} />
              </button>
            </span>
          ))}
          <input
            className="field h-8 w-40 py-1 t-caption"
            placeholder="Add a font"
            value={newFont}
            onChange={(event) => setNewFont(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addFont();
              }
            }}
          />
          <Btn variant="quiet" size="sm" onClick={addFont}>
            Add
          </Btn>
        </div>
      </section>

      <ChipList
        label="Claims allowed"
        items={draft.key_claims || []}
        placeholder="Add a claim"
        onChange={(value) => patch({ key_claims: value })}
      />

      <ChipList
        label="Words to avoid"
        items={draft.words_to_avoid || []}
        placeholder="Add a word"
        onChange={(value) => patch({ words_to_avoid: value })}
      />

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="t-label text-ink">Product photos</p>
            <p className="t-caption text-ink-muted">
              Used as b-roll and product shots in your ads.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="field h-9 w-40 py-1"
              placeholder="Product name"
              value={newProduct}
              onChange={(event) => setNewProduct(event.target.value)}
              aria-label="New product name"
            />
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-btn border border-line bg-raised px-3 t-label text-ink hover:shadow-hover">
              <input type="file" accept="image/*" className="hidden" onChange={addProductPhoto} />
              {uploading ? (
                <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
              ) : (
                <Upload size={15} strokeWidth={1.75} />
              )}
              {uploading ? 'Uploading…' : 'Upload'}
            </label>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product, index) => (
            <div
              key={`${product.name}-${index}`}
              className="overflow-hidden rounded-card border border-line bg-raised"
            >
              <div className="relative aspect-square bg-tint">
                {product.image ? (
                  <Image src={product.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : null}
                <button
                  type="button"
                  aria-label={`Remove ${product.name}`}
                  onClick={() => patch({ products: products.filter((_, i) => i !== index) })}
                  className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#121218]/70 text-white"
                >
                  <X size={12} strokeWidth={2} />
                </button>
              </div>
              <div className="p-2">
                <p className="truncate t-caption text-ink">{product.name}</p>
                {product.price ? <p className="t-caption text-ink-muted">{product.price}</p> : null}
              </div>
            </div>
          ))}
        </div>

        {products.length === 0 ? (
          <p className="mt-3 rounded-card border border-dashed border-line bg-canvas p-6 text-center t-body-sm text-ink-muted">
            No product photos yet. Upload one, or rescan the site.
          </p>
        ) : null}
      </section>

      {error ? <p className="t-body-sm text-danger">{error}</p> : null}
    </div>
  );
}