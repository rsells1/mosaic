import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { errorMessage, fetchCreators, invoke } from '@/lib/api';
import { CREDITS_PER_IMAGE } from '@/lib/formats';
import { useAccount } from '@/hooks/useAccount';
import Btn from '@/components/Btn';
import Field from '@/components/create/Field';
import CreatorTile from '@/components/create/CreatorTile';
import ErrorLine from '@/components/create/ErrorLine';
import AnglePicker from '@/components/creators/AnglePicker';

const PLACEMENTS = [
  { id: 'top', label: 'Text on top' },
  { id: 'bottom', label: 'Text at the bottom' },
  { id: 'none', label: 'No text' },
];

export default function ImageStyleStep({ product, onBack, onDone }) {
  const [creatorId, setCreatorId] = useState('');
  const [angle, setAngle] = useState('');
  const [headline, setHeadline] = useState('');
  const [placement, setPlacement] = useState('top');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data: creators = [] } = useQuery({
    queryKey: ['creators'],
    queryFn: () => fetchCreators({ limit: 200 }),
  });
  const { data: account } = useAccount();

  useEffect(() => {
    if (!creatorId && creators.length > 0) setCreatorId(creators[0].id);
  }, [creatorId, creators]);

  const creator = creators.find((item) => item.id === creatorId) || null;

  useEffect(() => {
    setAngle('');
  }, [creatorId]);

  const price = account?.unlimited ? 'Included' : `${CREDITS_PER_IMAGE} credits`;

  const generate = async () => {
    if (!product?.id) {
      setError('Start with a product first.');
      return;
    }
    if (!creatorId) {
      setError('Pick a creator.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await invoke('generateImageAd', {
        product_id: product.id,
        creator_id: creatorId,
        angle_image: angle || creator?.avatar_image || '',
        headline: placement === 'none' ? '' : headline.trim(),
        caption_style: placement,
      });
      if (result?.ad?.id) {
        onDone(result.ad.id);
      } else {
        setError('That image ad did not start. Try again.');
      }
    } catch (err) {
      setError(errorMessage(err, 'That image ad did not start. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-9">
      <header>
        <h2 className="t-h2 text-ink">Pick a creator and the words</h2>
        <p className="mt-2 t-body-sm text-ink-muted">
          One 9:16 photo ad of your creator holding the product, with your headline set in the frame if
          you want it.
        </p>
      </header>

      <section>
        <p className="t-label text-ink">AI creator</p>
        <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-2">
          {creators.map((item) => (
            <CreatorTile
              key={item.id}
              creator={item}
              selected={item.id === creatorId}
              onSelect={setCreatorId}
            />
          ))}
        </div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="t-caption text-ink-muted">{creators.length} creators</p>
          <Link to="/creators" className="t-caption text-link underline-offset-2 hover:underline">
            Browse the full library
          </Link>
        </div>
      </section>

      {creator ? <AnglePicker creator={creator} value={angle} onChange={setAngle} /> : null}

      <section className="space-y-4">
        <Field
          label="Headline"
          hint="Leave it empty for a clean photo. Short lines render best, up to about eight words."
        >
          <input
            className="field"
            placeholder="The serum that actually works"
            value={headline}
            maxLength={90}
            disabled={placement === 'none'}
            onChange={(event) => setHeadline(event.target.value)}
          />
        </Field>

        <div>
          <p className="t-label text-ink">Text placement</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PLACEMENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={placement === item.id}
                onClick={() => setPlacement(item.id)}
                className={`rounded-chip border px-3 py-1.5 t-label transition-colors ${
                  placement === item.id
                    ? 'border-transparent bg-ink text-white'
                    : 'border-line bg-raised text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <ErrorLine text={error} />

      <div className="flex items-center justify-between gap-3 border-t border-line pt-5">
        <Btn variant="quiet" onClick={onBack} disabled={busy}>
          Back
        </Btn>
        <Btn onClick={generate} disabled={busy || !creatorId}>
          {busy ? (
            <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
          ) : (
            <Sparkles size={16} strokeWidth={1.75} />
          )}
          {busy ? 'Starting the render…' : `Generate image ad · ${price}`}
        </Btn>
      </div>
    </div>
  );
}