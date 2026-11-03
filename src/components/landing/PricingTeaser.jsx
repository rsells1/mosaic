import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PACKS } from '@/lib/formats';

export default function PricingTeaser() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-16 md:px-6 md:py-24 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div>
          <h2 className="t-h2 max-w-[20ch] text-ink">Credits, not subscriptions.</h2>
          <p className="mt-3 max-w-[46ch] t-body text-ink-muted">
            Buy credits once. 10 credits makes 1 video. Nothing renews.
          </p>
          <Link
            to="/pricing"
            className="mt-6 inline-flex items-center gap-1.5 t-label text-link transition-opacity hover:opacity-80"
          >
            See all packs
            <ArrowRight size={20} strokeWidth={1.75} />
          </Link>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {PACKS.map((pack) => (
            <div key={pack.id} className="rounded-card border border-line bg-raised p-5">
              <p className="t-label text-ink">{pack.name}</p>
              <p className="mt-3 t-h2 text-ink">${pack.price}</p>
              <p className="mt-1 t-caption text-ink-muted">
                {pack.credits} credits · {pack.videos} videos
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}