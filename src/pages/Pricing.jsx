import { Link } from 'react-router-dom';
import MarketingHeader from '@/components/MarketingHeader';
import SiteFooter from '@/components/SiteFooter';
import PackCards from '@/components/PackCards';
import { useState } from 'react';

export default function Pricing() {
  const [note, setNote] = useState('');

  return (
    <div className="min-h-screen bg-canvas">
      <MarketingHeader />
      <main className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
        <h1 className="t-h1 max-w-[22ch] text-ink">Credits you buy once.</h1>
        <p className="mt-3 max-w-[52ch] t-body text-ink-muted">
          No subscription, nothing renews. 10 credits makes 1 video — three videos from one brief is 30
          credits.
        </p>

        <div className="mt-12">
          <PackCards onBuy={(pack) => setNote(`${pack.name} checkout isn't connected yet. Payments come next.`)} />
        </div>

        {note ? <p className="mt-6 rounded-card bg-brand-soft p-4 t-body-sm text-ink">{note}</p> : null}

        <div className="mt-12 grid gap-8 border-t border-line pt-10 md:grid-cols-3">
          <div>
            <h2 className="t-h3 text-ink">What a video costs</h2>
            <p className="mt-2 t-body-sm text-ink-muted">
              10 credits per video. A retry after a failed render costs nothing — the credits come back
              first.
            </p>
          </div>
          <div>
            <h2 className="t-h3 text-ink">Credits never expire</h2>
            <p className="mt-2 t-body-sm text-ink-muted">
              Buy a pack, use it whenever. Every change to your balance is listed in credits and billing.
            </p>
          </div>
          <div>
            <h2 className="t-h3 text-ink">Start with 30</h2>
            <p className="mt-2 t-body-sm text-ink-muted">
              Every new studio gets 30 free credits, enough for a first set of three videos.{' '}
              <Link to="/create" className="text-link hover:underline">
                Start free
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}