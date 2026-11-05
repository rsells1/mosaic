import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Download, Loader2 } from 'lucide-react';
import { invoke } from '@/lib/api';
import { Image } from '@/components/ui/image';

// One image ad from the set: polls its render until the picture is ready.
export default function ImageAdSlot({ adId }) {
  const { data } = useQuery({
    queryKey: ['image-ad', adId],
    queryFn: () => invoke('generateImageAd', { ad_id: adId }),
    refetchInterval: (query) => (query.state.data?.ad?.status === 'rendering' ? 4000 : false),
  });

  const ad = data?.ad;
  const ready = ad?.status === 'ready' && ad.image_url;
  const failed = ad?.status === 'failed';

  return (
    <div className="space-y-2">
      <div className="relative aspect-[9/16] overflow-hidden rounded-card border border-line bg-tint">
        {ready ? (
          <Image
            src={ad.image_url}
            alt={ad.headline || 'Image ad'}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            {failed ? (
              <AlertTriangle size={18} strokeWidth={1.75} className="text-ink-muted" />
            ) : (
              <Loader2 size={18} strokeWidth={1.75} className="animate-spin text-brand" />
            )}
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-2">
        <p className="t-caption text-ink-muted">
          {failed ? 'That one did not render' : ad?.headline || 'No text'}
        </p>
        {ready ? (
          <a
            href={ad.image_url}
            target="_blank"
            rel="noreferrer"
            aria-label="Download this image ad"
            className="shrink-0 text-ink-muted hover:text-ink"
          >
            <Download size={15} strokeWidth={1.75} />
          </a>
        ) : null}
      </div>
    </div>
  );
}