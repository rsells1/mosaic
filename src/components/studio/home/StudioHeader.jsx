import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

export default function StudioHeader({ latest }) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="grid gap-8 lg:grid-cols-12 lg:items-end"
    >
      <div className="lg:col-span-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">Ad Studio</p>
        <h1 className="mt-4 font-serif text-[clamp(2.75rem,5.5vw,5rem)] leading-none text-ink">
          A creative agency, in one prompt.
        </h1>
        <p className="mt-5 max-w-[34rem] text-[17px] leading-[1.55] text-ink-muted">
          Claude Opus directs. The best image and video models on fal shoot. You get image and video ads by the
          hundred, from UGC creators to product films and typographic offers.
        </p>
      </div>
      <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
        <Link
          to="/studio/new"
          className="inline-flex h-[52px] items-center rounded-full bg-brand px-7 text-[15px] font-semibold text-white transition-colors hover:bg-brand-hover"
        >
          Start a campaign
        </Link>
        {latest ? (
          <Link
            to={`/studio/${latest.id}`}
            className="inline-flex h-[52px] items-center gap-2 rounded-full border border-ink px-7 text-[15px] font-semibold text-ink transition-colors hover:bg-raised"
          >
            Open latest <ArrowRight size={16} />
          </Link>
        ) : null}
      </div>
    </motion.header>
  );
}