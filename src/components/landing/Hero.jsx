import { Link } from 'react-router-dom';
import Btn from '@/components/Btn';
import BentoWall from '@/components/landing/BentoWall';

export default function Hero() {
  return (
    <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 pb-16 pt-10 md:px-6 md:pb-24 md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <div className="animate-fade-up">
        <span className="inline-flex items-center gap-2 rounded-chip border border-line bg-raised px-2 py-1 t-caption text-ink-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-coral" aria-hidden="true" />
          AI creator ads
        </span>
        <h1 className="t-display mt-6 text-ink">Ads that look real.</h1>
        <p className="mt-5 max-w-[42ch] t-body text-ink-muted">
          Paste a product link. Get three ready-to-post creator videos in minutes.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Btn as={Link} to="/create" size="lg">
            Start free
          </Btn>
          <Btn as={Link} to="/pricing" variant="secondary" size="lg">
            See pricing
          </Btn>
        </div>
        <p className="mt-4 t-body-sm text-ink-muted">30 free credits. 10 credits per video.</p>
      </div>
      <div className="animate-fade-in lg:pl-4">
        <BentoWall />
      </div>
    </section>
  );
}