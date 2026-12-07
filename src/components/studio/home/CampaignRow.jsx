import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { formatDate } from '@/lib/format';
import StatusChip from './StatusChip';

const LIVE = ['planning', 'rendering'];

function Progress({ campaign }) {
  const target = Number(campaign.target_count) || 0;
  const ready = Number(campaign.ready_count) || 0;
  const fill = LIVE.includes(campaign.status) ? 'bg-brand' : campaign.status === 'complete' ? 'bg-ink' : 'bg-transparent';
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        {target > 0 ? <span className="t-label tabular-nums text-ink">{ready} / {target}</span> : <span />}
        <StatusChip status={campaign.status} />
      </div>
      {target > 0 ? (
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-line">
          <motion.div
            className={`h-full rounded-full ${fill}`}
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, (ready / target) * 100)}%` }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
          />
        </div>
      ) : null}
    </div>
  );
}

export default function CampaignRow({ campaign, index = 0 }) {
  const idea = campaign.strategy?.big_idea;
  const platforms = campaign.platforms || [];
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.05 }}>
      <Link
        to={`/studio/${campaign.id}`}
        className="group relative -mx-3 grid grid-cols-[88px_1fr] items-center gap-4 rounded-[14px] border-b border-line px-3 py-5 transition-colors hover:bg-raised md:grid-cols-[120px_1fr_240px_90px] md:gap-6 xl:grid-cols-[120px_1fr_160px_240px_90px]"
      >
        <div className="aspect-square overflow-hidden rounded-[10px] bg-tint-strong md:aspect-[4/3]">
          {campaign.cover_url ? (
            <img src={campaign.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center font-serif text-[2.5rem] text-ink-muted">
              {(campaign.name || '?').charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="truncate font-serif text-[1.4rem] leading-tight text-ink md:text-[1.75rem]">{campaign.name || 'Untitled campaign'}</p>
          {idea ? (
            <p className="mt-1 line-clamp-1 t-body-sm text-ink-muted md:line-clamp-2">{idea}</p>
          ) : platforms.length ? (
            <p className="mt-1.5 truncate text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">{platforms.join(' · ')}</p>
          ) : null}
          <p className="mt-1 t-caption text-ink-muted xl:hidden">
            {campaign.image_count || 0} images · {campaign.video_count || 0} videos
          </p>
          <div className="mt-3 md:hidden">
            <Progress campaign={campaign} />
          </div>
        </div>

        <div className="hidden t-body-sm xl:block">
          <p><span className="font-medium text-ink">{campaign.image_count || 0}</span> <span className="text-ink-muted">images</span></p>
          <p><span className="font-medium text-ink">{campaign.video_count || 0}</span> <span className="text-ink-muted">videos</span></p>
        </div>

        <div className="hidden md:block">
          <Progress campaign={campaign} />
        </div>

        <div className="hidden items-center justify-end gap-2 t-caption text-ink-muted md:flex">
          {formatDate(campaign.created_date)}
          <ArrowUpRight size={14} className="text-ink opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
      </Link>
    </motion.div>
  );
}