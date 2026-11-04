import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Image } from '@/components/ui/image';
import { Loader2, Upload, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { fetchBrands } from '@/lib/api';
import { invoke } from '@/lib/api';
import Btn from '@/components/Btn';
import Field from '@/components/create/Field';
import ChipList from '@/components/create/ChipList';
import ErrorLine from '@/components/create/ErrorLine';
import ProductPhoto from '@/components/create/ProductPhoto';

const MAX_IMAGES = 6;
const TABS = [
  { id: 'link', label: 'Paste a link' },
  { id: 'upload', label: 'Upload photos' },
  { id: 'brand', label: 'Brand kit' },
];

const FAILED_LINK = "That link didn't load. Paste the product page URL, or upload photos instead.";

export default function StepProduct({ product, onProduct, onNext }) {
  // /create?brand=<id>&product=<index> comes from "Use in a video" on a brand kit.
  const [linked] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return { brand: params.get('brand') || '', product: params.get('product') };
  });
  const [tab, setTab] = useState(linked.brand ? 'brand' : 'link');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [photos, setPhotos] = useState([]);

  useEffect(() => {
    if (product?.brief_status !== 'ready') return;
    const brief = product.brief || {};
    setDraft({
      title: product.title || '',
      description: product.description || '',
      benefits: brief.benefits || [],
      objections: brief.objections || [],
      audience: brief.audience || '',
      tone: brief.tone || '',
      price: brief.price || '',
    });
    setPhotos(Array.isArray(product.images) ? product.images : []);
  }, [product]);

  const patch = (changes) => setDraft((prev) => ({ ...prev, ...changes }));

  const { data: brands = [] } = useQuery({ queryKey: ['brands'], queryFn: fetchBrands });
  const [brandId, setBrandId] = useState(linked.brand);
  const activeBrand = brands.find((item) => item.id === brandId) || brands[0] || null;

  const applyBrandProduct = async (item) => {
    if (!activeBrand) return;
    setBusy(true);
    setError('');
    try {
      const created = await base44.entities.Product.create({
        title: item.name,
        source_url: item.url || activeBrand.website_url || '',
        images: item.images?.length ? item.images.slice(0, MAX_IMAGES) : item.image ? [item.image] : [],
        description: item.description || activeBrand.tagline || item.name,
        brief: {
          benefits: activeBrand.key_claims || [],
          audience: activeBrand.audience || '',
          objections: [],
          tone: activeBrand.tone || '',
          price: item.price || '',
        },
        brief_status: 'ready',
        brand_id: activeBrand.id,
      });
      onProduct(created);
    } catch (err) {
      setError('That product did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const appliedLink = useRef(false);
  useEffect(() => {
    if (appliedLink.current || product || linked.product === null || !activeBrand) return;
    const item = activeBrand.products?.[Number(linked.product)];
    if (activeBrand.id === linked.brand && item) {
      appliedLink.current = true;
      applyBrandProduct(item);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBrand, product]);

  const extract = async (payload) => {
    setBusy(true);
    setError('');
    try {
      const result = await invoke('extractProductBrief', payload);
      if (result?.product?.brief_status === 'ready') {
        onProduct(result.product);
      } else {
        setError(FAILED_LINK);
        setTab('upload');
      }
    } catch (err) {
      setError(FAILED_LINK);
      setTab('upload');
    } finally {
      setBusy(false);
    }
  };

  const readLink = () => {
    if (!url.trim()) {
      setError('Paste a product page link.');
      return;
    }
    extract({ url: url.trim() });
  };

  const readPhotos = () => {
    if (images.length === 0) {
      setError('Add at least one photo.');
      return;
    }
    extract({ image_urls: images, description: description.trim() });
  };

  const addFiles = async (event) => {
    const files = Array.from(event.target.files || []).slice(0, MAX_IMAGES - images.length);
    if (files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const uploaded = [];
      for (const file of files) {
        const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
        uploaded.push(file_url);
      }
      setImages((prev) => [...prev, ...uploaded].slice(0, MAX_IMAGES));
    } catch (err) {
      setError('That photo did not upload. Try another file.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const saveBrief = async () => {
    if (!product?.id) return;
    setBusy(true);
    setError('');
    try {
      await base44.entities.Product.update(product.id, {
        title: draft.title,
        description: draft.description,
        images: photos,
        brief: {
          benefits: draft.benefits,
          audience: draft.audience,
          objections: draft.objections,
          tone: draft.tone,
          price: draft.price,
        },
      });
      onNext();
    } catch (err) {
      setError('That did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (draft) {
    return (
      <div className="space-y-8">
        <header>
          <h2 className="t-h2 text-ink">Check the brief</h2>
          <p className="mt-2 t-body-sm text-ink-muted">
            This is what Mosaic writes from. Change anything that is off.
          </p>
        </header>

        <ProductPhoto product={product} images={photos} onImages={setPhotos} />

        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Product name">
            <input className="field" value={draft.title} onChange={(e) => patch({ title: e.target.value })} />
          </Field>
          <Field label="Price">
            <input className="field" value={draft.price} placeholder="$34" onChange={(e) => patch({ price: e.target.value })} />
          </Field>
          <Field label="Who it's for">
            <input className="field" value={draft.audience} onChange={(e) => patch({ audience: e.target.value })} />
          </Field>
          <Field label="Brand tone">
            <input className="field" value={draft.tone} onChange={(e) => patch({ tone: e.target.value })} />
          </Field>
        </div>

        <Field label="One-line description">
          <textarea rows={2} className="field resize-y" value={draft.description} onChange={(e) => patch({ description: e.target.value })} />
        </Field>

        <ChipList
          label="Benefits"
          items={draft.benefits}
          placeholder="Add a benefit"
          onChange={(value) => patch({ benefits: value })}
        />
        <ChipList
          label="Objections"
          items={draft.objections}
          placeholder="Add an objection"
          onChange={(value) => patch({ objections: value })}
        />

        <ErrorLine text={error} />

        <div className="flex justify-end border-t border-line pt-5">
          <Btn onClick={saveBrief} disabled={busy}>
            Continue
          </Btn>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <header>
        <h2 className="t-h2 text-ink">Start with a product</h2>
        <p className="mt-2 t-body-sm text-ink-muted">
          Paste a product page link, or upload up to six photos.
        </p>
      </header>

      <div role="tablist" aria-label="Product source" className="inline-flex rounded-btn border border-line bg-canvas p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-[7px] px-3 py-1.5 t-label transition-colors ${
              tab === item.id ? 'bg-raised text-ink shadow-hover' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'link' ? (
        <div className="space-y-3">
          <Field label="Product page link" hint="We read the page for the name, benefits, audience and price.">
            <input
              type="url"
              className="field"
              placeholder="https://yourstore.com/products/serum"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
          </Field>
        </div>
      ) : tab === 'upload' ? (
        <div className="space-y-5">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line bg-canvas px-4 py-8 text-center transition-colors hover:bg-tint">
            <input type="file" accept="image/*" multiple className="hidden" onChange={addFiles} />
            <Upload size={20} strokeWidth={1.75} className="text-ink-muted" />
            <span className="t-label text-ink">Add product photos</span>
            <span className="t-caption text-ink-muted">
              {uploading ? 'Uploading…' : `Up to ${MAX_IMAGES} images`}
            </span>
          </label>

          {images.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {images.map((src) => (
                <div key={src} className="relative h-24 w-20 overflow-hidden rounded-card border border-line bg-tint">
                  <Image src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setImages((prev) => prev.filter((item) => item !== src))}
                    className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#121218]/70 text-white"
                  >
                    <X size={11} strokeWidth={2} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <Field label="What is it, in one line?">
            <input
              className="field"
              placeholder="A vitamin C serum for tired skin"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
        </div>
      ) : (
        <div className="space-y-5">
          {brands.length === 0 ? (
            <div className="rounded-card border border-dashed border-line bg-canvas p-6 text-center">
              <p className="t-label text-ink">No brand kits yet</p>
              <p className="mt-1 t-body-sm text-ink-muted">
                Scan your site once and its colours, voice and products land here.
              </p>
              <Link to="/brand-kits" className="mt-3 inline-block t-label text-link hover:underline">
                Set up a brand kit
              </Link>
            </div>
          ) : (
            <>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {brands.map((brand) => (
                  <button
                    key={brand.id}
                    type="button"
                    aria-pressed={activeBrand?.id === brand.id}
                    onClick={() => setBrandId(brand.id)}
                    className={`shrink-0 rounded-chip border px-3 py-1.5 t-label transition-colors ${
                      activeBrand?.id === brand.id
                        ? 'border-transparent bg-ink text-white'
                        : 'border-line bg-raised text-ink-muted hover:text-ink'
                    }`}
                  >
                    {brand.name}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {(activeBrand?.products || []).map((item, index) => (
                  <button
                    key={`${item.name}-${index}`}
                    type="button"
                    disabled={busy}
                    onClick={() => applyBrandProduct(item)}
                    className="overflow-hidden rounded-card border border-line bg-raised text-left transition-shadow hover:shadow-hover disabled:opacity-60"
                  >
                    <div className="relative aspect-square bg-tint">
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt=""
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="p-2.5">
                      <p className="truncate t-label text-ink">{item.name}</p>
                      {item.price ? <p className="t-caption text-ink-muted">{item.price}</p> : null}
                    </div>
                  </button>
                ))}
              </div>

              {activeBrand && (activeBrand.products || []).length === 0 ? (
                <p className="t-body-sm text-ink-muted">
                  This kit has no products yet. Add product photos on the brand kits page, or paste a
                  product link instead.
                </p>
              ) : null}
            </>
          )}
        </div>
      )}

      <ErrorLine text={error} />

      {busy ? (
        <div className="flex items-center gap-3 rounded-card border border-line bg-canvas p-4">
          <Loader2 size={20} strokeWidth={1.75} className="animate-spin text-brand" />
          <div>
            <p className="t-label text-ink">Reading your product page…</p>
            <p className="t-body-sm text-ink-muted">About 15 seconds.</p>
          </div>
        </div>
      ) : null}

      {tab !== 'brand' ? (
        <div className="flex justify-end border-t border-line pt-5">
          <Btn onClick={tab === 'link' ? readLink : readPhotos} disabled={busy || uploading}>
            {tab === 'link' ? 'Read product page' : 'Read photos'}
          </Btn>
        </div>
      ) : null}
    </div>
  );
}