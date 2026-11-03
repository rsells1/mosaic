import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { errorMessage, fetchBrands, invoke } from '@/lib/api';
import { Image } from '@/components/ui/image';
import Btn from '@/components/Btn';
import BrandKitEditor from '@/components/brand/BrandKitEditor';

export default function BrandKits() {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const { data: brands = [], isLoading } = useQuery({ queryKey: ['brands'], queryFn: fetchBrands });

  const selected = brands.find((brand) => brand.id === selectedId) || brands[0] || null;

  const scan = async () => {
    if (!url.trim()) {
      setError('Paste your website address.');
      return;
    }
    setScanning(true);
    setError('');
    try {
      const result = await invoke('generateBrandKit', { url: url.trim() });
      await queryClient.invalidateQueries({ queryKey: ['brands'] });
      setSelectedId(result.brand.id);
      setUrl('');
    } catch (err) {
      setError(errorMessage(err, 'That site could not be read. Try the homepage address.'));
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="t-h1 text-ink">Brand kits</h1>
        <p className="mt-2 t-body-sm text-ink-muted">
          Point Mosaic at your site once. We pull your colours, fonts, voice and product photos, and every
          ad after that sounds like you.
        </p>
      </header>

      <div className="rounded-panel border border-line bg-raised p-5 md:p-6">
        <p className="t-label text-ink">Scan a website</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            className="field"
            type="url"
            placeholder="https://yourstore.com"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-label="Website address"
          />
          <Btn onClick={scan} disabled={scanning} className="sm:w-auto">
            {scanning ? (
              <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
            ) : (
              <Sparkles size={16} strokeWidth={1.75} />
            )}
            {scanning ? 'Reading the site…' : 'Scan brand'}
          </Btn>
        </div>
        <p className="mt-2 t-caption text-ink-muted">
          The homepage plus up to three product pages. About 30 seconds.
        </p>
        {error ? <p className="mt-2 t-body-sm text-danger">{error}</p> : null}
      </div>

      {brands.length === 0 && !isLoading ? (
        <div className="rounded-card border border-dashed border-line bg-canvas p-8 text-center">
          <p className="t-label text-ink">No brand kits yet</p>
          <p className="mt-1 t-body-sm text-ink-muted">
            Scan a site above and your first kit lands here, editable down to the hex codes.
          </p>
        </div>
      ) : null}

      {brands.length > 0 ? (
        <div className="grid gap-7 lg:grid-cols-[260px_1fr]">
          <aside className="space-y-2">
            {brands.map((brand) => {
              const active = selected?.id === brand.id;
              return (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => setSelectedId(brand.id)}
                  className={`flex w-full items-center gap-3 rounded-card border p-3 text-left transition-colors ${
                    active ? 'border-transparent bg-brand-soft ring-2 ring-brand' : 'border-line bg-raised hover:bg-tint'
                  }`}
                >
                  <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-chip border border-line bg-canvas">
                    {brand.logo_url ? (
                      <Image src={brand.logo_url} alt="" className="absolute inset-0 h-full w-full object-contain" />
                    ) : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate t-label text-ink">{brand.name}</span>
                    <span className="mt-1 flex gap-1">
                      {(brand.palette || []).slice(0, 4).map((color, index) => (
                        <span
                          key={`${color.hex}-${index}`}
                          className="h-2.5 w-2.5 rounded-[2px] border border-line"
                          style={{ backgroundColor: color.hex }}
                        />
                      ))}
                    </span>
                  </span>
                </button>
              );
            })}
          </aside>

          {selected ? (
            <div className="rounded-panel border border-line bg-raised p-5 md:p-7">
              <BrandKitEditor
                key={selected.id}
                brand={selected}
                onSaved={() => queryClient.invalidateQueries({ queryKey: ['brands'] })}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}