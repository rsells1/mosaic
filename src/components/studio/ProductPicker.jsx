import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ImagePlus, Link2, Loader2, Package } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, fetchBrands, invoke, listOf } from '@/lib/api';
import { kitProductRecord, productPhotos } from '@/lib/brandAssets';
import ErrorLine from '@/components/create/ErrorLine';

const kitKey = (brandId, name) => `${brandId}::${String(name || '').trim().toLowerCase()}`;

// The product the batch sells: one from a brand kit, one already in Mosaic, a
// product page to read, or photos to read. The real pack shot is what every
// image model keeps, so every photo the kit holds is shown and carried over.
export default function ProductPicker({ productId, onProduct, onBrand, suggestedUrl }) {
  const queryClient = useQueryClient();
  const fileInput = useRef(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [kitId, setKitId] = useState('');

  const { data: brands = [] } = useQuery({ queryKey: ['brands'], queryFn: fetchBrands });
  const kits = brands.filter((brand) => (brand.products || []).length);
  const kit = kits.find((brand) => brand.id === kitId) || kits[0] || null;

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

  // A kit product becomes a Product once, with all of its photos; picking it
  // again reuses that record.
  const pickKitProduct = async (brand, item, key) => {
    setBusy(key);
    setError('');
    try {
      const title = item.name || 'Product';
      const existing = listOf(
        await base44.entities.Product.filter({ brand_id: brand.id, title }, { sort: '-created_date', limit: 5 })
      ).find((product) => product.brand_id === brand.id && product.title === title);
      const photos = productPhotos(item);
      let record = existing;
      if (!record) {
        record = await base44.entities.Product.create(kitProductRecord(brand, item));
      } else if (photos.some((photo) => !(record.images || []).includes(photo))) {
        record = await base44.entities.Product.update(record.id, {
          images: [...new Set([...(record.images || []), ...photos])],
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['studio-products'] });
      onProduct(record.id);
      onBrand?.(brand.id);
    } catch (err) {
      setError(errorMessage(err, 'That product did not save. Try again.'));
    } finally {
      setBusy('');
    }
  };

  const kitKeys = new Set(kits.flatMap((brand) => brand.products.map((item) => kitKey(brand.id, item.name || 'Product'))));
  const ownProducts = products.filter((product) => !(product.brand_id && kitKeys.has(kitKey(product.brand_id, product.title))));

  const selected = products.find((product) => product.id === productId) || null;
  const selectedKey = selected?.brand_id ? kitKey(selected.brand_id, selected.title) : '';
  const selectedPhotos = selected ? productPhotos(selected) : [];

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

      {kits.length ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="t-label text-ink">From your brand kits</p>
            <div className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto">
              {kits.map((brand) => (
                <button
                  key={brand.id}
                  type="button"
                  aria-pressed={kit?.id === brand.id}
                  onClick={() => setKitId(brand.id)}
                  className={`shrink-0 rounded-full border px-3 py-1 t-caption transition-colors ${
                    kit?.id === brand.id
                      ? 'border-white bg-white text-[#0b0b10]'
                      : 'border-white/10 text-ink-muted hover:border-white/30 hover:text-ink'
                  }`}
                >
                  {brand.name || 'Brand'} · {brand.products.length}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {(kit?.products || []).map((item, index) => {
              const key = kitKey(kit.id, item.name || 'Product');
              const photos = productPhotos(item);
              const on = key === selectedKey;
              return (
                <button
                  key={`${key}-${index}`}
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => (on ? onProduct('') : pickKitProduct(kit, item, key))}
                  className={`group relative overflow-hidden rounded-card border text-left transition-all disabled:cursor-wait ${
                    on ? 'studio-ring border-transparent' : 'border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="relative aspect-square bg-white/[0.04]">
                    {photos[0] ? (
                      <img src={photos[0]} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    ) : (
                      <div className="grid h-full place-items-center text-ink-muted">
                        <Package size={22} />
                      </div>
                    )}
                    {photos.length > 1 ? (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#0b0b10]/75 px-1.5 py-0.5 font-mono t-caption text-white">
                        {photos.length} photos
                      </span>
                    ) : null}
                    {busy === key ? (
                      <span className="absolute inset-0 grid place-items-center bg-[#0b0b10]/50">
                        <Loader2 size={18} className="animate-spin text-white" />
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate px-2 pt-1.5 t-caption text-ink">{item.name || 'Product'}</p>
                  <p className="truncate px-2 pb-1.5 t-caption text-ink-muted">{item.price || '\u00a0'}</p>
                  {on ? (
                    <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-white text-[#0b0b10]">
                      <Check size={14} strokeWidth={2.5} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {kits.length && ownProducts.length ? <p className="t-label text-ink">Imported products</p> : null}

      {isLoading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="aspect-square animate-pulse rounded-card bg-white/[0.05]" />
          ))}
        </div>
      ) : ownProducts.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {ownProducts.map((product) => {
            const on = product.id === productId;
            const photos = productPhotos(product);
            const image = photos[0];
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onProduct(on ? '' : product.id)}
                className={`group relative overflow-hidden rounded-card border text-left transition-all ${
                  on ? 'studio-ring border-transparent' : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className="relative aspect-square bg-white/[0.04]">
                  {photos.length > 1 ? (
                    <span className="absolute bottom-1.5 left-1.5 z-10 rounded-full bg-[#0b0b10]/75 px-1.5 py-0.5 font-mono t-caption text-white">
                      {photos.length} photos
                    </span>
                  ) : null}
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
      ) : kits.length ? null : (
        <p className="t-body-sm text-ink-muted">
          No products yet. Import one from a link or photos — or skip it and sell straight from the brief.
        </p>
      )}

      {selectedPhotos.length ? (
        <div className="rounded-card border border-white/10 bg-white/[0.02] p-3">
          <p className="t-caption text-ink-muted">
            {selected.title || 'This product'} · {selectedPhotos.length} {selectedPhotos.length === 1 ? 'photo' : 'photos'}
          </p>
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
            {selectedPhotos.map((photo, index) => (
              <a
                key={photo}
                href={photo}
                target="_blank"
                rel="noreferrer"
                className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[10px] border border-white/10 bg-white/[0.04]"
              >
                <img src={photo} alt={`Photo ${index + 1}`} loading="lazy" className="h-full w-full object-cover" />
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
