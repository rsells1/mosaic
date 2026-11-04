import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Loader2, Play, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Image } from '@/components/ui/image';
import { errorMessage, invoke } from '@/lib/api';
import { FORMAT_NAMES } from '@/lib/creators';
import Btn from '@/components/Btn';

const ANGLE_LABELS = ['Front', '3/4 left', '3/4 right', 'Profile'];

export default function CreatorPanel({ creator, open, favorite, onFavorite, onClose }) {
  const navigate = useNavigate();
  const audioRef = useRef(null);
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSrc(creator?.voice_sample_url || '');
    setError('');
  }, [creator?.id, creator?.voice_sample_url]);

  if (!creator) return null;

  const shots = [creator.avatar_image, ...(creator.angle_images || [])].filter(Boolean);

  const preview = async () => {
    setError('');
    if (src) {
      audioRef.current?.play().catch(() => {});
      return;
    }
    setBusy(true);
    try {
      const result = await invoke('previewCreatorVoice', { creator_id: creator.id });
      setSrc(result.url);
      setTimeout(() => audioRef.current?.play().catch(() => {}), 80);
    } catch (err) {
      setError(errorMessage(err, 'That voice sample did not come back. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const use = () => {
    onClose();
    navigate(`/create?creator=${creator.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-[760px] gap-0 p-0">
        <div className="grid sm:grid-cols-[220px_1fr]">
          <div className="relative aspect-[9/16] bg-tint sm:aspect-auto sm:min-h-[340px]">
            {creator.avatar_image ? (
              <Image
                src={creator.avatar_image}
                alt={`${creator.name}, AI creator`}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <span className="absolute inset-0 grid place-items-center t-caption text-ink-muted">
                Avatar not generated yet
              </span>
            )}
          </div>

          <div className="space-y-5 p-5 md:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <DialogTitle className="t-h3 text-ink">{creator.name}</DialogTitle>
                <p className="mt-1 t-body-sm text-ink-muted">
                  {creator.tagline || 'AI creator'} · AI creator
                </p>
              </div>
              <button
                type="button"
                onClick={onFavorite}
                aria-pressed={favorite}
                aria-label={favorite ? 'Remove from favorites' : 'Save to favorites'}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-raised hover:bg-tint"
              >
                <Heart
                  size={16}
                  strokeWidth={1.9}
                  className={favorite ? 'fill-coral text-coral' : 'text-ink-muted'}
                />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3">
              {[
                ['Vibe', creator.vibe],
                ['Age', creator.age_range],
                ['Gender', creator.gender],
                ['Voice', creator.voice_style],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="t-caption text-ink-muted">{label}</dt>
                  <dd className="mt-0.5 t-body-sm text-ink">{value || 'Not set'}</dd>
                </div>
              ))}
            </dl>

            <div>
              <p className="t-caption text-ink-muted">Niches</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(creator.niche_tags || []).map((tag) => (
                  <span key={tag} className="rounded-chip bg-tint px-2 py-0.5 t-caption text-ink">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <p className="t-caption text-ink-muted">Recommended formats</p>
              <p className="mt-1 t-body-sm text-ink">
                {(creator.recommended_formats || []).map((format) => FORMAT_NAMES[format] || format).join(', ') ||
                  'Any format'}
              </p>
            </div>

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="t-caption text-ink-muted">Angles</p>
                <p className="t-caption text-ink-muted">
                  {shots.length > 1
                    ? 'Every angle is sent to the model with your render.'
                    : 'Angles are being generated.'}
                </p>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-2">
                {shots.map((src, index) => (
                  <div
                    key={src}
                    className="relative aspect-[9/16] overflow-hidden rounded-chip border border-line bg-tint"
                  >
                    <Image
                      src={src}
                      alt={`${creator.name}, angle ${index + 1}`}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-[#121218]/72 py-0.5 text-center t-caption text-white">
                      {ANGLE_LABELS[index] || 'Angle'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-card border border-line bg-canvas p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="t-label text-ink">Voice sample</p>
                  <p className="t-caption text-ink-muted">
                    {src ? 'Five seconds in this creator’s voice.' : 'Generated once, then reused.'}
                  </p>
                </div>
                <Btn variant="secondary" size="sm" onClick={preview} disabled={busy}>
                  {busy ? (
                    <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
                  ) : (
                    <Play size={15} strokeWidth={1.75} />
                  )}
                  {busy ? 'Making the sample…' : src ? 'Play sample' : 'Preview voice'}
                </Btn>
              </div>
              {src ? <audio ref={audioRef} src={src} controls className="mt-3 w-full" /> : null}
              {error ? <p className="mt-2 t-caption text-danger">{error}</p> : null}
            </div>

            <div className="flex justify-end">
              <Btn onClick={use}>
                <Sparkles size={16} strokeWidth={1.75} />
                Use this creator
              </Btn>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}