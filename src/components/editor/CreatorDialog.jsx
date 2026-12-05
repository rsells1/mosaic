import { useState } from 'react';
import { Loader2, UserPlus, X } from 'lucide-react';
import CreatorSelect, { useCreatorLibrary } from '@/components/studio/CreatorSelect';

// Puts a creator from the library into the ad as a cut-out layer, their face
// kept from the library photo, optionally holding the campaign's product.
export default function CreatorDialog({ open, onClose, onAdd, productImage = '', productName = '', busy = false }) {
  const { data: creators = [] } = useCreatorLibrary();
  const [creatorId, setCreatorId] = useState('');
  const [pose, setPose] = useState('');
  const [holding, setHolding] = useState(Boolean(productImage));
  if (!open) return null;

  const creator = creators.find((item) => item.id === creatorId);
  const submit = () => {
    if (!creator?.avatar_image) return;
    const withProduct = holding && productImage;
    onAdd({
      name: creator.name,
      refs: withProduct ? [creator.avatar_image, productImage] : [creator.avatar_image],
      prompt: [
        `${creator.name}${creator.look ? `, ${creator.look}` : ''}`,
        pose.trim() || 'looking into the camera with a natural, warm expression',
        withProduct
          ? `holding ${productName || 'the product'} from reference image 2 — keep the product's exact shape, colours and label`
          : '',
      ]
        .filter(Boolean)
        .join(', '),
    });
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onPointerDown={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#101018] p-5 text-ink shadow-2xl"
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="t-label text-ink">Add a creator</p>
            <p className="mt-0.5 t-caption text-ink-muted">
              Pick someone from your creator library. They come in as their own cut-out layer you can move and resize.
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <CreatorSelect value={creatorId} onChange={setCreatorId} allowNone={false} className="mt-4" />

        <label className="mt-4 block">
          <span className="t-caption uppercase tracking-[0.14em] text-ink-muted">Pose & expression</span>
          <input
            value={pose}
            onChange={(event) => setPose(event.target.value)}
            placeholder="Pointing at the headline, laughing, mid-sentence…"
            className="mt-1.5 h-10 w-full rounded-btn border border-white/10 bg-black/20 px-3 t-body-sm text-ink placeholder:text-ink-muted outline-none focus:border-white/30"
          />
        </label>

        {productImage ? (
          <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-card border border-white/10 p-2.5">
            <input type="checkbox" checked={holding} onChange={(event) => setHolding(event.target.checked)} className="h-4 w-4 accent-[#2f5bff]" />
            <img src={productImage} alt="" className="h-9 w-9 rounded-md object-cover" />
            <span className="t-body-sm text-ink">Holding {productName || 'the product'}</span>
          </label>
        ) : null}

        <button
          type="button"
          disabled={!creator?.avatar_image || busy}
          onClick={submit}
          className="studio-cta mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-btn t-label text-white disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          {creator ? `Add ${creator.name} · 2 cr` : 'Pick a creator'}
        </button>
        {creator && !creator.avatar_image ? (
          <p className="mt-2 t-caption text-coral">This creator has no portrait yet — generate one in the library first.</p>
        ) : null}
      </div>
    </div>
  );
}
