import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ImagePlus, Link2, Loader2, Package } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, fetchBrands, invoke, listOf } from '@/lib/api';
import ErrorLine from '@/components/create/ErrorLine';

// The product the batch sells: one already in Mosaic, a product page to read,
// or photos to read. The real pack shot is what every image model keeps.
export default function ProductPicker({ productId, onProduct, brandId, onBrand, suggestedUrl }) {
  const queryClient = useQueryClient();
  const fileInput = useRef(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['studio-products'],
    queryFn: async () =>
      listOf(
        await base44.entities.Product.filter(
          { brief_status: 'ready' },
          { sort: '-created_date', limit: 24 }
        )
      ),
  });
  const { data: brands = [] } = useQuery({ queryKey: ['brands'], queryFn: fetchBrands });

  const imported = async (payload, kind) => {
    setBusy(kind);
    setError('');
    try {
      const out = await invoke('extractProductBrief', payload);
      if (!out?.product) throw new Error(out?.error || 'That product could not be read.');
      if (out.product.brief_status === 'failed') throw new Error(out.error || 'That link did not load.');
      await queryClient.invalidateQueries({ queryKey: ['studio-products'] });
      onProduct(out.product.id);
      setUrl('');
    } catch (err) {
      setError(errorMessage(err, 'That product could not be read.'));
    } finally {
      setBusy('');
    }
  };

  const upload = async (files) => {
    const picked = Array.from(files || []).slice(0, 6);
    if (!picked.length) return;
    setBusy('upload');
    setError('');
    try {
      const urls = [];
      for (const file of picked) {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
        urls.push(file_url);
      }
      await imported({ image_urls: urls }, 'upload');
    } catch (err) {
      setError(errorMessage(err, 'Those photos did not upload.'));
      setBusy('');
    }
  };

  const linkValue = url || '';

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="flex items-center gap-2 rounded-btn border border-white/10 bg-white/[0.03] px-3 focus-within:border-brand">
          <Link2 size={16} className="shrink-0 text-ink-muted" />
          <input
            className="h-11 w-full bg-transparent t-body text-ink outline-none placeholder:text-ink-muted"
            placeholder={suggestedUrl || 'Paste a product page URL'}
            value={linkValue}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (url || suggestedUrl)) {
                event.preventDefault();
                imported({ url: url || suggestedUrl }, 'link');
              }
            }}
          />
          <button
            type="button"
            disabled={Boolean(busy) || !(url || suggestedUrl)}
            onClick={() => imported({ url: url || suggestedUrl }, 'link')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] bg-white px-3 t-label text-[#0b0b10] disabled:opacity-40"
          >
            {busy === 'link' ? <Loader2 size={14} className="animate-spin" /> : null}
            Import
          </button>
        </div>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => fileInput.current?.click()}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-btn border border-white/10 bg-white/[0.03] px-4 t-label text-ink hover:bg-white/[0.06] disabled:opacity-40"
        >
          {busy === 'upload' ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
          Upload photos
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            upload(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      <ErrorLine text={error} />

      {isLoading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="aspect-square animate-pulse rounded-card bg-white/[0.05]" />
          ))}
        </div>
      ) : products.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {products.map((product) => {
            const on = product.id === productId;
            const image = (product.images || []).find(Boolean);
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onProduct(on ? '' : product.id)}
                className={`group relative overflow-hidden rounded-card border text-left transition-all ${
                  on ? 'studio-ring border-transparent' : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className="aspect-square bg-white/[0.04]">
                  {image ? (
                    <img src={image} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  ) : (
                    <div className="grid h-full place-items-center text-ink-muted">
                      <Package size={22} />
                    </div>
                  )}
                </div>
                <p className="truncate px-2 py-1.5 t-caption text-ink">{product.title || 'Product'}</p>
                {on ? (
                  <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-white text-[#0b0b10]">
                    <Check size={14} strokeWidth={2.5} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="t-body-sm text-ink-muted">
          No products yet. Import one from a link or photos — or skip it and sell straight from the brief.
        </p>
      )}

      {brands.length ? (
        <label className="flex flex-wrap items-center gap-3">
          <span className="t-label text-ink">Brand kit</span>
          <select
            value={brandId}
            onChange={(event) => onBrand(event.target.value)}
            className="h-10 rounded-btn border border-white/10 bg-white/[0.03] px-3 t-body-sm text-ink"
          >
            <option value="">From the product</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
          <span className="t-caption text-ink-muted">Palette, type, voice and banned words.</span>
        </label>
      ) : null}
    </div>
  );
}
