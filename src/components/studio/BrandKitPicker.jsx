import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, Palette, Plus } from 'lucide-react';
import { fetchBrands } from '@/lib/api';
import { brandKitGaps } from '@/lib/studio';

const logoOf = (brand) => (brand.logos || []).find((logo) => logo?.url && !logo.on_dark)?.url || brand.logo_url || brand.logos?.[0]?.url || '';
const fontsOf = (brand) =>
  ((brand.font_details || []).length ? brand.font_details.map((font) => font.family) : brand.fonts || []).filter(Boolean);

// The brand kit every ad in the batch is built from: its logo goes on every ad,
// its typefaces set every word, its palette colours every graphic. Required.
export default function BrandKitPicker({ brandId, onBrand, productBrandId }) {
  const { data: brands = [], isLoading } = useQuery({ queryKey: ['brands'], queryFn: fetchBrands });

  // Start from the product's own kit, or the only kit there is.
  useEffect(() => {
    if (brandId || !brands.length) return;
    const fromProduct = productBrandId && brands.find((brand) => brand.id === productBrandId);
    const ready = brands.filter((brand) => !brandKitGaps(brand).length);
    const pick = fromProduct || (ready.length === 1 ? ready[0] : null);
    if (pick) onBrand(pick.id);
  }, [brandId, brands, productBrandId, onBrand]);

  if (isLoading) return <div className="reel-shimmer h-28 rounded-card" />;

  if (!brands.length) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-coral/40 bg-coral/[0.06] p-4">
        <span className="t-body-sm text-ink">
          Ads are built from a brand kit — your logo, colours and fonts. Make one from your website in about a minute.
        </span>
        <Link to="/brand-kits" className="inline-flex h-10 items-center gap-2 rounded-btn bg-white px-4 t-label text-[#0b0b10]">
          <Plus size={16} /> Make a brand kit
        </Link>
      </div>
    );
  }

  const selected = brands.find((brand) => brand.id === brandId);
  const gaps = selected ? brandKitGaps(selected) : [];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {brands.map((brand) => {
          const on = brand.id === brandId;
          const missing = brandKitGaps(brand);
          const logo = logoOf(brand);
          const colours = (brand.palette || []).filter((colour) => colour?.hex).slice(0, 6);
          const fonts = fontsOf(brand).slice(0, 2);
          return (
            <button
              key={brand.id}
              type="button"
              onClick={() => onBrand(brand.id)}
              className={`relative rounded-card border p-3 text-left transition ${
                on ? 'border-white bg-white/[0.06]' : 'border-white/10 bg-white/[0.02] hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-btn bg-white">
                  {logo ? <img src={logo} alt="" className="max-h-10 max-w-10 object-contain" /> : <Palette size={18} className="text-[#0b0b10]" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate t-label text-ink">{brand.name || 'Brand kit'}</p>
                  <p className="truncate t-caption text-ink-muted">{fonts.length ? fonts.join(' · ') : 'No fonts yet'}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1">
                {colours.length ? (
                  colours.map((colour, index) => (
                    <span
                      key={`${colour.hex}-${index}`}
                      title={colour.role || colour.hex}
                      className="h-5 w-5 rounded-full border border-white/15"
                      style={{ background: colour.hex.startsWith('#') ? colour.hex : `#${colour.hex}` }}
                    />
                  ))
                ) : (
                  <span className="t-caption text-ink-muted">No colours yet</span>
                )}
              </div>
              {missing.length ? (
                <p className="mt-2 inline-flex items-center gap-1 t-caption text-coral">
                  <AlertTriangle size={12} /> Needs {missing.join(', ')}
                </p>
              ) : null}
              {on ? (
                <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-white text-[#0b0b10]">
                  <Check size={14} strokeWidth={2.5} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {selected && gaps.length ? (
        <p className="t-body-sm text-coral">
          {selected.name || 'This kit'} still needs {gaps.join(', ')} before ads can be built from it.{' '}
          <Link to="/brand-kits" className="underline">
            Finish it in Brand kits
          </Link>
          .
        </p>
      ) : !selected ? (
        <p className="t-caption text-ink-muted">
          Pick the kit to build from. Every ad uses its logo, sets every word in its fonts and colours its graphics
          from its palette.
        </p>
      ) : (
        <p className="t-caption text-ink-muted">
          Every ad carries the {selected.name || 'brand'} logo, sets every word in its fonts and is graded on-brand
          before it ships.{' '}
          <Link to="/brand-kits" className="underline">
            Edit the kit
          </Link>
        </p>
      )}
    </div>
  );
}
