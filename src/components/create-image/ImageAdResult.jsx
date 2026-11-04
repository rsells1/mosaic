import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Download, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { invoke, listOf } from '@/lib/api';
import { Image } from '@/components/ui/image';
import Btn from '@/components/Btn';
import ImageAdActions from '@/components/image-ads/ImageAdActions';

export default function ImageAdResult({ adId, onBack }) {
  // Any of your recent image ads can be picked up from here, so an image made
  // earlier can still be filed or turned into a video.
  const [activeId, setActiveId] = useState(adId);

  const { data, refetch } = useQuery({
    queryKey: ['image-ad', activeId],
    queryFn: () => invoke('generateImageAd', { ad_id: activeId }),
    enabled: Boolean(activeId),
    refetchInterval: (query) => (query.state.data?.ad?.status === 'rendering' ? 3500 : false),
  });

  const { data: recent = [] } = useQuery({
    queryKey: ['image-ads'],
    queryFn: async () =>
      listOf(await base44.entities.ImageAd.list({ sort: '-created_date', limit: 8 })),
  });

  const ad = data?.ad;
  const rendering = !ad || ad.status === 'rendering';
  const ready = recent.filter((item) => item.status === 'ready');

  return (
    <div className="space-y-8">
      <header>
        <h2 className="t-h2 text-ink">
          {rendering ? 'Building your image ad' : ad?.status === 'ready' ? 'Your image ad is ready' : 'That render stopped'}
        </h2>
        <p className="mt-2 t-body-sm text-ink-muted">
          {rendering
            ? 'One 9:16 frame, about 20 seconds. You can leave this page.'
            : ad?.status === 'ready'
              ? 'Click the image to open it full size, or download it straight from here.'
              : 'Nothing was charged for a failed render.'}
        </p>
      </header>

      <div className="grid gap-6 sm:grid-cols-[260px_1fr]">
        <div className="relative aspect-[9/16] overflow-hidden rounded-card border border-line bg-tint">
          {ad?.status === 'ready' && ad.image_url ? (
            <Image
              src={ad.image_url}
              alt="Your image ad"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : rendering ? (
            <div className="absolute inset-0 grid place-items-center">
              <Loader2 size={22} strokeWidth={1.75} className="animate-spin text-brand" />
            </div>
          ) : (
            <div className="absolute inset-0 grid place-items-center px-3 text-center">
              <div className="space-y-1">
                <AlertTriangle size={20} strokeWidth={1.75} className="mx-auto text-danger" />
                <p className="t-caption text-ink-muted">
                  {ad?.error_message || 'That image ad did not render.'}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="t-caption text-ink-muted">Headline</dt>
              <dd className="mt-0.5 t-body-sm text-ink">{ad?.headline || 'No text'}</dd>
            </div>
            <div>
              <dt className="t-caption text-ink-muted">Format</dt>
              <dd className="mt-0.5 t-body-sm text-ink">9:16 image</dd>
            </div>
          </dl>

          {ad?.status === 'ready' && ad.image_url ? <ImageAdActions ad={ad} /> : null}

          <div className="flex flex-wrap gap-2">
            {ad?.status === 'ready' && ad.image_url ? (
              <Btn as="a" href={ad.image_url} target="_blank" rel="noreferrer" variant="quiet">
                <Download size={16} strokeWidth={1.75} />
                Download
              </Btn>
            ) : null}
            {ad?.status === 'failed' ? (
              <Btn variant="secondary" onClick={() => refetch()}>
                Try again
              </Btn>
            ) : null}
            <Btn variant="quiet" onClick={onBack}>
              Make another
            </Btn>
          </div>

          <p className="t-caption text-ink-muted">
            Every creator is AI generated. Keep the AI creator disclosure on any ad you publish.
          </p>
        </div>
      </div>

      {ready.length > 0 ? (
        <section>
          <div className="flex items-baseline justify-between gap-3">
            <p className="t-label text-ink">Your image ads</p>
            <Link to="/projects" className="t-caption text-link underline-offset-2 hover:underline">
              Video projects
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {ready.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                aria-pressed={item.id === activeId}
                aria-label={item.headline || 'Image ad'}
                className={`group relative aspect-[9/16] overflow-hidden rounded-card border bg-tint transition-shadow ${
                  item.id === activeId ? 'border-transparent ring-2 ring-brand' : 'border-line'
                }`}
              >
                <Image
                  src={item.image_url}
                  alt={item.headline || 'Image ad'}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}