import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookmarkPlus, ImagePlus, Loader2, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { fetchCampaign } from '@/lib/studio';

const listOf = (res) => (Array.isArray(res) ? res : res?.items || []);
const http = (url) => /^(https?:\/\/|data:image\/|blob:)/.test(String(url || ''));

export function useBackgroundLibrary() {
  return useQuery({
    queryKey: ['background-library'],
    queryFn: async () => listOf(await base44.entities.Background.list('-created_date', 200)),
    staleTime: 30000,
  });
}

// Saves a picture to the library. Returns the record, or null if it could not be kept.
export async function keepBackground(record) {
  try {
    return await base44.entities.Background.create(record);
  } catch {
    return null;
  }
}

function Tile({ url, label, active, onPick, onDelete }) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => onPick(url)}
        title={label}
        className={`relative block aspect-[3/4] w-full overflow-hidden rounded-lg border bg-black/40 transition ${
          active ? 'border-[#7d97ff] ring-2 ring-[#7d97ff]/40' : 'border-white/10 hover:border-white/40'
        }`}
      >
        <img src={url} alt={label} className="h-full w-full object-cover" loading="lazy" />
        <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-1.5 py-0.5 text-left text-[10px] text-white/85">{label}</span>
      </button>
      {onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Remove ${label} from the library`}
          className="absolute right-1 top-1 hidden rounded-md bg-black/70 p-1 text-white/70 hover:text-white group-hover:block"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );
}

function Group({ title, children }) {
  return (
    <div className="mt-4">
      <p className="mb-2 t-caption uppercase tracking-[0.14em] text-ink-muted">{title}</p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">{children}</div>
    </div>
  );
}

// The background library: pick any saved, brand or generated background for
// the ad, upload one, make a new one on brand, or keep the current one.
export default function BackgroundLibrary({ open, onClose, doc, creative, campaignId, current, onApply, onUpload, onGenerate, onSaveCurrent, busy = false }) {
  const file = useRef(null);
  const [prompt, setPrompt] = useState('');
  const { data: library = [], refetch } = useBackgroundLibrary();
  const { data: kit } = useQuery({
    queryKey: ['studio-editor-kit', campaignId],
    queryFn: async () => {
      const campaign = await fetchCampaign(campaignId);
      const brand = campaign?.brand_id ? await base44.entities.Brand.get(campaign.brand_id).catch(() => null) : null;
      const concept = (campaign?.concepts || []).find((item) => item.index === creative.concept_index) || null;
      return { campaign, brand, scene: concept?.scene || concept?.visual_world || '' };
    },
    staleTime: 600000,
    enabled: open,
  });
  if (!open) return null;

  const brandImages = (kit?.brand?.images || [])
    .filter((image) => http(image?.url) && !['logo', 'icon'].includes(image?.kind))
    .slice(0, 15);
  const thisAd = [
    [doc?.fidelity?.source || doc?.source || creative.image_url, 'The original frame'],
    [doc?.fidelity?.heal, 'This scene, empty'],
  ].filter(([url]) => http(url));
  const remove = async (id) => {
    await base44.entities.Background.delete(id).catch(() => {});
    refetch();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onPointerDown={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-white/10 bg-[#101018] p-5 text-ink shadow-2xl"
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="t-label text-ink">Backgrounds</p>
            <p className="mt-0.5 t-caption text-ink-muted">Pick one to put behind the ad. Your layers stay where they are; undo to go back.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <p className="flex items-center gap-1.5 t-caption text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-[#ffb199]" /> Make a new one, in the brand's world, with room for the product
          </p>
          <div className="mt-2 flex gap-2">
            <input
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder={kit?.scene ? `e.g. ${kit.scene.slice(0, 80)}` : 'A sunlit kitchen counter in the morning…'}
              className="h-10 min-w-0 flex-1 rounded-btn border border-white/10 bg-black/20 px-3 t-body-sm text-ink placeholder:text-ink-muted outline-none focus:border-white/30"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (prompt.trim() || kit?.scene)) onGenerate(prompt.trim() || kit.scene);
              }}
            />
            <button
              type="button"
              disabled={busy || !(prompt.trim() || kit?.scene)}
              onClick={() => onGenerate(prompt.trim() || kit.scene)}
              className="studio-cta inline-flex h-10 shrink-0 items-center gap-1.5 rounded-btn px-3 t-label text-white disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Generate · 2 credits
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-1.5 rounded-btn border border-white/10 px-2.5 py-1.5 t-caption text-ink hover:bg-white/[0.06]">
              <Upload className="h-3.5 w-3.5" /> Upload
            </button>
            {current ? (
              <button type="button" onClick={onSaveCurrent} className="inline-flex items-center gap-1.5 rounded-btn border border-white/10 px-2.5 py-1.5 t-caption text-ink hover:bg-white/[0.06]">
                <BookmarkPlus className="h-3.5 w-3.5" /> Keep the current background
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-1 min-h-0 flex-1 overflow-y-auto pr-1">
          {thisAd.length ? (
            <Group title="This ad">
              {thisAd.map(([url, label]) => (
                <Tile key={url} url={url} label={label} active={url === current} onPick={onApply} />
              ))}
            </Group>
          ) : null}
          <Group title={`Your library · ${library.length}`}>
            {library.length ? (
              library.map((item) => (
                <Tile
                  key={item.id}
                  url={item.url}
                  label={item.name || { generated: 'Generated', ad: 'From an ad', brand: 'Brand', upload: 'Upload' }[item.kind] || 'Background'}
                  active={item.url === current}
                  onPick={onApply}
                  onDelete={() => remove(item.id)}
                />
              ))
            ) : (
              <p className="col-span-full flex items-center gap-2 t-caption text-ink-muted">
                <ImagePlus className="h-4 w-4" /> Backgrounds you generate, upload or keep land here, for every ad.
              </p>
            )}
          </Group>
          {brandImages.length ? (
            <Group title={`${kit?.brand?.name || 'Brand'} imagery`}>
              {brandImages.map((image) => (
                <Tile key={image.url} url={image.url} label={image.name || 'Brand image'} active={image.url === current} onPick={onApply} />
              ))}
            </Group>
          ) : null}
        </div>

        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (event) => {
            const picked = event.target.files?.[0];
            event.target.value = '';
            if (picked) {
              await onUpload(picked);
              refetch();
            }
          }}
        />
      </div>
    </div>
  );
}
