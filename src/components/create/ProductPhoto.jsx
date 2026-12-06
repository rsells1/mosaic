import { useState } from 'react';
import { Image } from '@/components/ui/image';
import { Loader2, Sparkles, X } from 'lucide-react';
import { errorMessage, invoke } from '@/lib/api';
import Btn from '@/components/Btn';

export default function ProductPhoto({ product, images, onImages }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await invoke('generateAiImage', {
        kind: 'product',
        id: product.id,
        force: true,
      });
      // The new photo leads; the photos already there stay.
      const made = result?.product?.images?.length ? result.product.images : [result.url];
      onImages([...new Set([...made, ...images].filter(Boolean))]);
    } catch (err) {
      setError(errorMessage(err, 'That photo did not come back. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <span className="t-label text-ink">
        Product photos{images.length > 1 ? ` · ${images.length}` : ''}
      </span>
      {images.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {images.map((src, index) => (
            <div key={src} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-card border border-line bg-tint">
              <Image src={src} alt={`Photo ${index + 1}`} className="absolute inset-0 h-full w-full object-cover" />
              {index === 0 ? (
                <span className="absolute bottom-1 left-1 rounded-full bg-[#121218]/70 px-1.5 t-caption text-white">Main</span>
              ) : null}
              {images.length > 1 ? (
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => onImages(images.filter((item) => item !== src))}
                  className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#121218]/70 text-white"
                >
                  <X size={11} strokeWidth={2} />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-2 grid h-20 w-20 place-items-center rounded-card border border-line bg-tint t-caption text-ink-muted">
          None
        </div>
      )}
      <div className="mt-3">
        <Btn variant="secondary" size="sm" onClick={generate} disabled={busy}>
          {busy ? (
            <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
          ) : (
            <Sparkles size={16} strokeWidth={1.75} />
          )}
          {busy ? 'Generating…' : images[0] ? 'Generate a new photo' : 'Generate a photo'}
        </Btn>
        <p className="mt-1.5 t-caption text-ink-muted">
          Made with AI from your brief. Used in your ads and on the project page.
        </p>
      </div>
      {error ? <p className="mt-2 t-caption text-danger">{error}</p> : null}
    </div>
  );
}
