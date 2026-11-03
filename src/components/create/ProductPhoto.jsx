import { useState } from 'react';
import { Image } from '@/components/ui/image';
import { Loader2, Sparkles } from 'lucide-react';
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
      onImages(result?.product?.images || [result.url]);
    } catch (err) {
      setError(errorMessage(err, 'That photo did not come back. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <span className="t-label text-ink">Product photo</span>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-card border border-line bg-tint">
          {images[0] ? (
            <Image src={images[0]} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span className="grid h-full w-full place-items-center t-caption text-ink-muted">None</span>
          )}
        </div>
        <div className="min-w-[200px] flex-1">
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
      </div>
      {error ? <p className="mt-2 t-caption text-danger">{error}</p> : null}
    </div>
  );
}