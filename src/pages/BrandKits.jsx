import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import moment from 'moment';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Download,
  Globe,
  LayoutGrid,
  Loader2,
  Orbit,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, fetchBrands, invoke } from '@/lib/api';
import { brandAssets, brandSources, hostOf, inkOn } from '@/lib/brandAssets';
import Btn from '@/components/Btn';
import AddAssetsDialog from '@/components/brand/AddAssetsDialog';
import AssetCard from '@/components/brand/AssetCard';
import AssetWheel from '@/components/brand/AssetWheel';
import BrandKitEditor from '@/components/brand/BrandKitEditor';
import ProductPages from '@/components/brand/ProductPages';
import BrandTemplates from '@/components/brand/BrandTemplates';
import { useAssetWheel } from '@/components/brand/useAssetWheel';

const FILTERS = [
  ['all', 'All'],
  ['product', 'Products'],
  ['logo', 'Logos'],
  ['icon', 'Icons'],
  ['color', 'Colors'],
  ['font', 'Fonts'],
  ['image', 'Images'],
  ['clip', 'Footage'],
];

const SOURCE_ICONS = { site: Globe, catalog: ShoppingBag, uploads: Upload };

const secondaryIcon = { size: 16, strokeWidth: 1.75 };

function useBrandFonts(brand) {
  useEffect(() => {
    const details = brand?.font_details || [];
    const links = [];
    details.forEach((font) => {
      if (font.file_url) {
        const face = new FontFace(font.family, `url(${JSON.stringify(font.file_url)})`);
        face
          .load()
          .then((loaded) => document.fonts.add(loaded))
          .catch(() => {});
      } else if (font.family) {
        // A font we can't load falls back to Inter Tight on the card.
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font.family)}:wght@400;600&display=swap`;
        document.head.appendChild(link);
        links.push(link);
      }
    });
    return () => links.forEach((link) => link.remove());
  }, [brand?.id, brand?.font_details]);
}

export default function BrandKits() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState('');
  const [creating, setCreating] = useState(false);
  const [url, setUrl] = useState('');
  const [productPage, setProductPage] = useState('');
  const [scanning, setScanning] = useState('');
  const [error, setError] = useState('');

  const { data: brands = [], isLoading } = useQuery({ queryKey: ['brands'], queryFn: fetchBrands });
  const selected = brands.find((brand) => brand.id === selectedId) || brands[0] || null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['brands'] });

  const runScan = async (address, brandId, productPages) => {
    setScanning(hostOf(address) || address);
    setError('');
    try {
      const result = await invoke('generateBrandKit', {
        url: address,
        brand_id: brandId,
        product_pages: productPages,
      });
      await refresh();
      setSelectedId(result.brand.id);
      setCreating(false);
      setUrl('');
      setProductPage('');
      return true;
    } catch (err) {
      setError(errorMessage(err, 'That site could not be read. Try the homepage address.'));
      return false;
    } finally {
      setScanning('');
    }
  };

  const scan = (event) => {
    event.preventDefault();
    const value = url.trim();
    if (!value) {
      setError('Paste your website address.');
      return;
    }
    const page = productPage.trim();
    runScan(
      /^https?:\/\//i.test(value) ? value : `https://${value}`,
      undefined,
      page ? [/^https?:\/\//i.test(page) ? page : `https://${page}`] : undefined
    );
  };

  const startBlank = async () => {
    setError('');
    try {
      const host = hostOf(/^https?:\/\//i.test(url) ? url : `https://${url}`);
      const brand = await base44.entities.Brand.create({ name: host || 'New brand kit', scan_status: 'ready' });
      await refresh();
      setSelectedId(brand.id);
      setCreating(false);
      setUrl('');
    } catch (err) {
      setError('That kit did not save. Try again.');
    }
  };

  const showForm = creating || (!isLoading && brands.length === 0);

  return (
    <div className="space-y-6">
      {brands.length > 0 ? (
        <nav aria-label="Your brand kits" className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          <span className="shrink-0 pr-1 t-caption text-ink-muted">Your brand kits</span>
          {brands.map((brand) => {
            const on = !creating && selected?.id === brand.id;
            return (
              <button
                key={brand.id}
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => {
                  setSelectedId(brand.id);
                  setCreating(false);
                  setError('');
                }}
                className={`flex h-11 shrink-0 items-center gap-2 rounded-btn px-3 t-label transition-colors ${
                  on ? 'bg-brand-soft text-ink' : 'text-ink-muted hover:bg-tint hover:text-ink'
                }`}
              >
                <KitTile brand={brand} size={24} radius={6} />
                {brand.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setError('');
            }}
            className="flex h-11 shrink-0 items-center gap-2 rounded-btn px-3 t-label text-ink-muted transition-colors hover:bg-tint hover:text-ink"
          >
            <span className="grid h-6 w-6 place-items-center rounded-chip border border-dashed border-ink-muted">
              <Plus size={14} strokeWidth={2} />
            </span>
            New brand kit
          </button>
        </nav>
      ) : null}

      {showForm ? (
        <ScanForm
          url={url}
          setUrl={setUrl}
          productPage={productPage}
          setProductPage={setProductPage}
          onSubmit={scan}
          onBlank={startBlank}
          scanning={scanning}
          error={error}
          first={brands.length === 0}
        />
      ) : null}

      {selected && !creating ? (
        <KitView
          key={selected.id}
          brand={selected}
          scanning={scanning}
          scanError={error}
          onSync={() => runScan(selected.website_url, selected.id)}
          refresh={refresh}
        />
      ) : null}

      {isLoading ? (
        <div className="grid h-64 place-items-center">
          <Loader2 size={20} strokeWidth={1.75} className="animate-spin text-brand" />
        </div>
      ) : null}
    </div>
  );
}

function KitTile({ brand, size, radius }) {
  const logo = brand.logos?.[0];
  const url = logo?.url || brand.logo_url;
  const [broken, setBroken] = useState(false);
  const background = logo?.on_dark ? '#121218' : '#F5F4F0';
  const color = brand.palette?.[0]?.hex || '#121218';

  if (url && !broken) {
    return (
      <span
        className="shrink-0 border border-line"
        style={{ width: size, height: size, borderRadius: radius, background, overflow: 'hidden', display: 'inline-flex' }}
      >
        <img
          src={url}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          style={{ width: '100%', height: '100%', objectFit: 'contain', padding: size > 40 ? 10 : 3 }}
        />
      </span>
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center font-semibold"
      style={{ width: size, height: size, borderRadius: radius, background: color, color: inkOn(color), fontSize: size * 0.42 }}
    >
      {(brand.name || 'M').slice(0, 1).toUpperCase()}
    </span>
  );
}

function ScanForm({ url, setUrl, productPage, setProductPage, onSubmit, onBlank, scanning, error, first }) {
  return (
    <form onSubmit={onSubmit} className="rounded-panel border border-line bg-raised p-5 md:p-8">
      <h1 className={first ? 't-h1 text-ink' : 't-h2 text-ink'}>{first ? 'Brand kits' : 'New brand kit'}</h1>
      <p className="mt-2 max-w-[620px] t-body text-ink-muted">
        Paste your website. Mosaic pulls in your logos, icons, colors, fonts, products and photos, so every ad
        looks like you.
      </p>
      <div className="mt-5 flex max-w-[720px] flex-col gap-2 sm:flex-row">
        <input
          className="field"
          type="text"
          inputMode="url"
          placeholder="yourstore.com"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-label="Website address"
          disabled={Boolean(scanning)}
        />
        <Btn type="submit" disabled={Boolean(scanning)} className="shrink-0 sm:w-auto">
          {scanning ? <Loader2 {...secondaryIcon} className="animate-spin" /> : null}
          {scanning ? 'Scanning…' : 'Scan site'}
        </Btn>
      </div>
      <label className="mt-3 block max-w-[720px]">
        <span className="t-caption text-ink-muted">Product page to pull from (optional)</span>
        <input
          className="field mt-1"
          type="text"
          inputMode="url"
          placeholder="yourstore.com/collections/bestsellers"
          value={productPage}
          onChange={(event) => setProductPage(event.target.value)}
          disabled={Boolean(scanning)}
        />
        <span className="mt-1 block t-caption text-ink-muted">
          A product or collection page. The scan pulls those exact products in.
        </span>
      </label>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <p role="status" className="t-caption text-ink-muted">
          {scanning ? `Reading ${scanning}. This takes about 30 seconds.` : 'Takes about 30 seconds.'}
        </p>
        {!scanning ? (
          <button type="button" onClick={onBlank} className="t-caption text-link hover:underline">
            Start with a blank kit instead
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-3 t-body-sm text-danger">{error}</p> : null}
    </form>
  );
}

function KitView({ brand, scanning, scanError, onSync, refresh }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState('wheel');
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState('');

  useBrandFonts(brand);

  const assets = useMemo(() => brandAssets(brand), [brand]);
  const sources = useMemo(() => brandSources(brand, assets), [brand, assets]);

  const counts = useMemo(() => {
    const totals = { all: assets.length };
    assets.forEach((asset) => {
      totals[asset.type] = (totals[asset.type] || 0) + 1;
    });
    return totals;
  }, [assets]);

  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return assets.filter(
      (asset) =>
        (filter === 'all' || asset.type === filter) &&
        (!needle || `${asset.name} ${asset.typeLabel}`.toLowerCase().includes(needle))
    );
  }, [assets, filter, query]);

  const writeBrand = async (patch) => {
    setActionError('');
    try {
      await base44.entities.Brand.update(brand.id, patch);
      await refresh();
    } catch (err) {
      setActionError('That change did not save. Try again.');
      throw err;
    }
  };

  // Keeps the plain fields other parts of the app read in step with the richer lists.
  const withDerived = (patch) => {
    const next = { ...patch };
    if (patch.logos) next.logo_url = patch.logos[0]?.url || '';
    if (patch.font_details) next.fonts = patch.font_details.map((font) => font.family);
    return next;
  };

  const fieldList = (field) => {
    if (field === 'font_details' && !brand.font_details?.length) {
      return (brand.fonts || []).map((family) => ({ family, source: 'site' }));
    }
    if (field === 'logos' && !brand.logos?.length && brand.logo_url) {
      return [{ url: brand.logo_url, name: 'Logo', kind: 'primary', source: 'site' }];
    }
    return brand[field] || [];
  };

  const addAssets = (field, entries) =>
    writeBrand(withDerived({ [field]: [...fieldList(field), ...entries] }));

  const removeAsset = (asset) => {
    const list = fieldList(asset.ref.field);
    const entry = list[asset.ref.index];
    const key = entry?.source_url || entry?.url || entry?.image || entry?.hex || entry?.family;
    return writeBrand(
      withDerived({
        [asset.ref.field]: list.filter((_, index) => index !== asset.ref.index),
        dismissed_urls: key ? [...(brand.dismissed_urls || []), key] : brand.dismissed_urls || [],
      })
    );
  };

  const replaceAsset = async (asset, patch) => {
    const list = fieldList(asset.ref.field);
    return writeBrand(
      withDerived({
        [asset.ref.field]: list.map((entry, index) =>
          index === asset.ref.index ? { ...entry, ...patch, source: 'upload' } : entry
        ),
      })
    );
  };

  const addProductPage = async (page) => {
    const next = [...new Set([...(brand.product_pages || []), page])];
    try {
      await writeBrand({ product_pages: next });
    } catch (err) {
      return;
    }
    await onSync();
  };

  const removeProductPage = (page) =>
    writeBrand({ product_pages: (brand.product_pages || []).filter((item) => item !== page) });

  const syncing = Boolean(scanning);
  const createUrl = `/create?brand=${brand.id}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <KitTile brand={brand} size={64} radius={16} />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="t-body-sm text-ink-muted">
              <span>Brand kits</span> / {brand.name}
            </p>
            <h1 className="t-h1 truncate text-ink">{brand.name}</h1>
            <KitStatus
              brand={brand}
              scanning={scanning}
              total={assets.length}
              sourceCount={sources.length}
              error={scanError}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {brand.website_url ? (
            <Btn variant="secondary" onClick={onSync} disabled={syncing}>
              <RefreshCw {...secondaryIcon} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing…' : 'Sync again'}
            </Btn>
          ) : null}
          <Btn as={Link} to={createUrl}>
            Create a video with this kit
            <ArrowRight {...secondaryIcon} />
          </Btn>
        </div>
      </div>

      <ProductPages
        brand={brand}
        scanning={syncing}
        onAdd={addProductPage}
        onRemove={removeProductPage}
        onSync={onSync}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter assets" className="flex flex-wrap gap-2">
          {FILTERS.filter(([id]) => id === 'all' || counts[id]).map(([id, label]) => {
            const on = id === filter;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(id)}
                className={`inline-flex h-11 items-center gap-2 rounded-btn border px-3.5 t-label transition-colors ${
                  on ? 'border-ink bg-ink text-canvas' : 'border-line bg-raised text-ink hover:border-ink-muted'
                }`}
              >
                {label}
                <span className={`t-caption ${on ? 'opacity-70' : 'text-ink-muted'}`}>{counts[id] || 0}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              size={16}
              strokeWidth={1.75}
              className="pointer-events-none absolute left-3 top-[14px] text-ink-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search assets"
              aria-label="Search brand assets"
              className="field h-11 w-44 py-2 pl-9 t-body-sm"
            />
          </div>
          <div role="group" aria-label="View" className="flex gap-0.5 rounded-btn border border-line bg-raised p-[3px]">
            <SegmentButton on={view === 'wheel'} onClick={() => setView('wheel')} icon={Orbit} label="Wheel" />
            <SegmentButton on={view === 'grid'} onClick={() => setView('grid')} icon={LayoutGrid} label="Grid" />
          </div>
        </div>
      </div>

      {items.length > 0 ? (
        <Stage
          key={`${filter}-${brand.scanned_at || ''}`}
          items={items}
          view={view}
          onUse={(asset) =>
            navigate(asset.type === 'product' ? `${createUrl}&product=${asset.ref.index}` : createUrl)
          }
          onRemove={removeAsset}
          onReplace={replaceAsset}
        />
      ) : (
        <div className="rounded-panel border border-dashed border-ink-muted p-12 text-center">
          <p className="t-h3 text-ink">{query ? 'Nothing matches that search' : 'This kit is empty'}</p>
          <p className="mt-1 t-body-sm text-ink-muted">
            {query ? 'Try another word, or clear the search.' : 'Add your logo, colors and product photos to start.'}
          </p>
        </div>
      )}

      {actionError ? <p className="t-body-sm text-danger">{actionError}</p> : null}

      <BrandTemplates brand={brand} refresh={refresh} />

      <section aria-label="Where these assets came from" className="space-y-3">
        <h2 className="t-h3 text-ink">Pulled in from</h2>
        <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          {sources.map((source) => {
            const Icon = SOURCE_ICONS[source.id] || Globe;
            return (
              <article key={source.id} className="flex items-start gap-3 rounded-card border border-line bg-raised p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-btn border border-line bg-canvas text-ink">
                  <Icon size={20} strokeWidth={1.75} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate t-body font-semibold text-ink">{source.name}</span>
                    <span className="shrink-0 t-caption text-ink-muted">{source.count}</span>
                  </div>
                  <span className="t-body-sm text-ink-muted">{source.desc}</span>
                  <div className="mt-2 h-[3px] overflow-hidden rounded-sm bg-line">
                    <div
                      className={`h-full ${syncing && source.syncs ? 'animate-pulse bg-brand' : 'bg-success'}`}
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex min-h-[88px] items-center gap-3 rounded-card border border-dashed border-ink-muted p-4 text-left transition-colors hover:bg-tint"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-btn bg-brand-soft text-ink">
              <Upload size={20} strokeWidth={1.75} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="t-body font-semibold text-ink">Add assets</span>
              <span className="t-body-sm text-ink-muted">Drop files or paste a link</span>
            </span>
          </button>
        </div>
      </section>

      <BrandKitEditor brand={brand} onSaved={refresh} />

      <AddAssetsDialog open={adding} onOpenChange={setAdding} onAdd={addAssets} />
    </div>
  );
}

function KitStatus({ brand, scanning, total, sourceCount, error }) {
  if (scanning) {
    return (
      <div role="status" className="flex items-center gap-2 t-body-sm text-ink-muted">
        <span className="h-2 w-2 animate-pulse rounded-full bg-brand" />
        Pulling in assets from {scanning}…
      </div>
    );
  }
  if (error) {
    return (
      <p role="alert" className="t-body-sm text-danger">
        {error}
      </p>
    );
  }
  const assetsText = `${total} asset${total === 1 ? '' : 's'} from ${sourceCount} source${sourceCount === 1 ? '' : 's'}`;
  return (
    <div role="status" className="flex items-center gap-2 t-body-sm text-ink-muted">
      {brand.scanned_at ? <Check size={16} strokeWidth={2.2} className="text-success" /> : null}
      {brand.scanned_at ? `Synced ${moment(brand.scanned_at).fromNow()} · ${assetsText}` : assetsText}
      {brand.scan_note ? (
        <span className="ml-1 inline-flex min-w-0 items-center gap-1 text-coral" title={brand.scan_note}>
          <AlertTriangle size={14} /> <span className="max-w-[420px] truncate">{brand.scan_note}</span>
        </span>
      ) : null}
    </div>
  );
}

function SegmentButton({ on, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex h-[38px] items-center gap-1.5 rounded-lg px-3 t-label text-ink transition-colors ${
        on ? 'bg-tint-strong' : 'hover:bg-tint'
      }`}
    >
      <Icon {...secondaryIcon} />
      {label}
    </button>
  );
}

function Stage({ items, view, onUse, onRemove, onReplace }) {
  const wheel = useAssetWheel(items.length, { paused: view === 'grid' });
  const selected = items[wheel.active] || items[0];

  return (
    <div className="flex flex-wrap items-stretch gap-6">
      {view === 'wheel' ? (
        <AssetWheel assets={items} wheel={wheel} />
      ) : (
        <section
          aria-label="All assets"
          className="grid min-h-[620px] min-w-0 content-start gap-2 rounded-panel border border-line p-4"
          style={{ flex: '999 1 560px', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}
        >
          {items.map((asset, index) => {
            const on = index === wheel.active;
            return (
              <button
                key={asset.id}
                type="button"
                aria-pressed={on}
                aria-label={`${asset.typeLabel}: ${asset.name}`}
                onClick={() => wheel.jumpTo(index)}
                className="flex flex-col gap-2 rounded-card text-left text-ink transition-transform duration-200 hover:-translate-y-[3px]"
              >
                <span className={`block w-full rounded-card ${on ? 'ring-2 ring-brand' : ''}`}>
                  <AssetCard asset={asset} height={200} playing={on} />
                </span>
                <span className="line-clamp-2 px-1 t-label">{asset.name}</span>
              </button>
            );
          })}
        </section>
      )}

      {selected ? (
        <DetailPanel
          key={selected.id}
          asset={selected}
          onUse={onUse}
          onRemove={onRemove}
          onReplace={onReplace}
        />
      ) : null}
    </div>
  );
}

function DetailPanel({ asset, onUse, onRemove, onReplace }) {
  const fileInput = useRef(null);
  const colorInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  const canSwapFile = ['product', 'logo', 'icon', 'image', 'clip'].includes(asset.type);

  // The native change event fires once, when the color picker closes. React's onChange
  // fires on every drag inside it, which would save dozens of times.
  useEffect(() => {
    const input = colorInput.current;
    if (!input) return undefined;
    const save = () => onReplace(asset, { hex: input.value.toLowerCase() }).catch(() => {});
    input.addEventListener('change', save);
    return () => input.removeEventListener('change', save);
  }, [asset, onReplace]);

  const copy = async (value) => {
    await navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const swapFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      await onReplace(
        asset,
        asset.type === 'product' ? { image: file_url, images: [file_url] } : { url: file_url }
      );
    } catch (err) {
      setError('That file did not upload. Try another one.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label="Asset details"
      className="flex min-w-0 flex-col gap-5 rounded-panel border border-line bg-raised p-5"
      style={{ flex: '1 1 320px' }}
    >
      <AssetCard asset={asset} height={300} playing />

      <div className="flex flex-col gap-1">
        <span className="t-caption text-ink-muted">{asset.sub}</span>
        <h2 className="t-h2 break-words text-ink">{asset.name}</h2>
      </div>

      {asset.meta?.length ? (
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
          {asset.meta.map((row) => (
            <div key={row.k} className="flex min-w-0 flex-col gap-0.5">
              <dt className="t-caption text-ink-muted">{row.k}</dt>
              <dd className="m-0 break-words t-body-sm tabular-nums text-ink">{row.v}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {asset.tags?.length ? (
        <div className="flex flex-wrap gap-1.5">
          {asset.tags.map((tag) => (
            <span key={tag} className="rounded-chip bg-brand-soft px-2 py-1 t-caption text-ink">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {asset.description ? <p className="line-clamp-4 t-body-sm text-ink">{asset.description}</p> : null}
      <p className="t-body-sm text-ink-muted">{asset.note}</p>

      {asset.linkUrl ? (
        <a href={asset.linkUrl} target="_blank" rel="noreferrer" className="t-body-sm text-link hover:underline">
          View product page
        </a>
      ) : null}

      {error ? <p className="t-body-sm text-danger">{error}</p> : null}

      <div className="mt-auto flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onUse(asset)}
          className="h-11 flex-auto rounded-btn bg-ink px-4 t-label text-canvas transition-opacity hover:opacity-90"
        >
          Use in a video
        </button>

        {asset.type === 'color' ? (
          <Btn variant="secondary" onClick={() => copy(asset.hex)}>
            {copied ? <Check {...secondaryIcon} /> : <Copy {...secondaryIcon} />}
            {copied ? 'Copied' : 'Copy hex'}
          </Btn>
        ) : asset.downloadUrl ? (
          <Btn variant="secondary" as="a" href={asset.downloadUrl} target="_blank" rel="noreferrer" download>
            <Download {...secondaryIcon} />
            Download
          </Btn>
        ) : (
          <Btn variant="secondary" onClick={() => copy(asset.name)}>
            {copied ? <Check {...secondaryIcon} /> : <Copy {...secondaryIcon} />}
            {copied ? 'Copied' : 'Copy name'}
          </Btn>
        )}

        {canSwapFile ? (
          <>
            <input
              ref={fileInput}
              type="file"
              accept={asset.type === 'clip' ? 'video/*' : 'image/*'}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={swapFile}
            />
            <Btn
              variant="secondary"
              aria-label="Replace this asset"
              className="w-11 px-0"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              {busy ? <Loader2 {...secondaryIcon} className="animate-spin" /> : <Pencil {...secondaryIcon} />}
            </Btn>
          </>
        ) : null}

        {asset.type === 'color' ? (
          <label className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-btn border border-line bg-raised text-ink transition-shadow hover:shadow-hover">
            <input
              ref={colorInput}
              type="color"
              aria-label="Change this color"
              className="sr-only"
              defaultValue={asset.hex}
            />
            <Pencil {...secondaryIcon} />
          </label>
        ) : null}

        <Btn
          variant={confirming ? 'danger' : 'secondary'}
          aria-label={confirming ? 'Confirm removing this asset' : 'Remove this asset'}
          className={confirming ? 'px-3' : 'w-11 px-0'}
          onClick={() => {
            if (confirming) onRemove(asset).catch(() => {});
            else setConfirming(true);
          }}
          onBlur={() => setConfirming(false)}
        >
          <Trash2 {...secondaryIcon} />
          {confirming ? 'Remove' : null}
        </Btn>
      </div>
    </aside>
  );
}