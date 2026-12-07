import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Rocket } from 'lucide-react';
import CampaignRow from './CampaignRow';

const LIVE = ['planning', 'rendering'];
const TABS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'live', label: 'Live', test: (c) => LIVE.includes(c.status) },
  { key: 'complete', label: 'Complete', test: (c) => c.status === 'complete' },
  { key: 'drafts', label: 'Drafts', test: (c) => ['draft', 'planned'].includes(c.status) },
  { key: 'failed', label: 'Failed', test: (c) => c.status === 'failed' },
];

const Divider = ({ children }) => (
  <p className="pb-1 pt-6 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">{children}</p>
);

export default function CampaignLedger({ campaigns, isLoading }) {
  const [tab, setTab] = useState('all');
  const tabs = TABS.filter((t) => t.key !== 'failed' || campaigns.some(t.test));
  const active = TABS.find((t) => t.key === tab) || TABS[0];
  const rows = campaigns.filter(active.test);
  const live = tab === 'all' ? rows.filter((c) => LIVE.includes(c.status)) : [];
  const rest = tab === 'all' ? rows.filter((c) => !LIVE.includes(c.status)) : rows;

  return (
    <section>
      <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
        <h2 className="font-serif text-[2rem] leading-none text-ink">
          Campaigns
          {campaigns.length ? <sup className="ml-1 font-sans text-[13px] text-ink-muted">{campaigns.length}</sup> : null}
        </h2>
        <Link to="/studio/new" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line px-4 t-label text-ink transition-colors hover:bg-raised">
          <Plus size={15} /> New
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="grid animate-pulse grid-cols-[88px_1fr] items-center gap-6 border-b border-line py-5 md:grid-cols-[120px_1fr_240px]">
              <div className="aspect-[4/3] rounded-[10px] bg-tint-strong" />
              <div className="space-y-2.5"><div className="h-5 w-2/5 rounded bg-tint-strong" /><div className="h-3 w-3/5 rounded bg-tint" /></div>
              <div className="hidden h-1 rounded-full bg-tint-strong md:block" />
            </div>
          ))}
        </div>
      ) : campaigns.length === 0 ? (
        <div className="mt-8 rounded-[20px] border border-dashed border-line px-8 py-20">
          <p className="max-w-[18ch] font-serif text-[2.5rem] leading-tight text-ink">Your first campaign starts with a brief.</p>
          <p className="mt-3 t-body text-ink-muted">Start with a test batch of 12 and scale what wins.</p>
          <Link to="/studio/new" className="mt-8 inline-flex h-[52px] items-center gap-2 rounded-full bg-brand px-7 text-[15px] font-semibold text-white transition-colors hover:bg-brand-hover">
            <Rocket size={17} /> Start a campaign
          </Link>
        </div>
      ) : (
        <>
          <div className="no-scrollbar flex gap-6 overflow-x-auto pt-5">
            {tabs.map((t) => {
              const count = campaigns.filter(t.test).length;
              const on = t.key === tab;
              return (
                <button key={t.key} type="button" onClick={() => setTab(t.key)}
                  className={`shrink-0 border-b-2 pb-2 t-label transition-colors ${on ? 'border-ink text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>
                  {t.label} <span className="ml-0.5 t-caption text-ink-muted">{count}</span>
                </button>
              );
            })}
          </div>
          <div key={tab} className="animate-fade-in">
            {rows.length === 0 ? (
              <p className="py-12 t-body-sm text-ink-muted">Nothing here yet.</p>
            ) : (
              <>
                {live.length ? <Divider>In progress</Divider> : null}
                {live.map((c, i) => <CampaignRow key={c.id} campaign={c} index={i} />)}
                {live.length && rest.length ? <Divider>Recent</Divider> : null}
                {rest.map((c, i) => <CampaignRow key={c.id} campaign={c} index={live.length + i} />)}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}