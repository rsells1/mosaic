import Btn from '@/components/Btn';
import { PACKS } from '@/lib/formats';

export default function PackCards({ onBuy }) {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {PACKS.map((pack) => (
        <div
          key={pack.id}
          className={`flex flex-col rounded-card border p-6 ${
            pack.popular ? 'border-line bg-brand-soft' : 'border-line bg-raised'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="t-label text-ink">{pack.name}</p>
            {pack.popular ? (
              <span className="rounded-chip bg-coral px-2 py-0.5 t-caption text-[#121218]">Most popular</span>
            ) : null}
          </div>
          <p className="mt-4 t-h1 text-ink">${pack.price}</p>
          <p className="mt-2 t-body-sm text-ink">
            {pack.credits} credits
          </p>
          <p className="t-body-sm text-ink-muted">{pack.videos} videos</p>
          <Btn
            variant={pack.popular ? 'primary' : 'secondary'}
            className="mt-6 w-full"
            onClick={() => onBuy(pack)}
          >
            Buy credits
          </Btn>
        </div>
      ))}
    </div>
  );
}