import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Rocket } from 'lucide-react';
import Btn from '@/components/Btn';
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
  <p className="border-b border-line bg-canvas px-4 py-2 t-caption text-ink-muted">{children}</p>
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
      <div className="flex items-end justify-between gap-4">
        <h2 className="t-h2 text-ink">
          Campaigns {campaigns.length ? <span className="t-body text-ink-muted">{campaigns.length}</span> : null}
        </h2>
        <Btn as={Link} to="/studio/new" variant="secondary" size="sm">
          <Plus size={15} /> New
        </Btn>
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
        <div className="mt-6 rounded-panel border border-line bg-raised px-6 py-16 text-center">
          <Rocket size={22} className="mx-auto text-ink-muted" />
          <h3 className="mt-4 t-h3 text-ink">Your first campaign is one brief away</h3>
          <p className="mt-1 t-body-sm text-ink-muted">Start with a test batch of 12 and scale what wins.</p>
          <Btn as={Link} to="/studio/new" className="mt-6">
            <Rocket size={16} /> Start a campaign
          </Btn>
        </div>
      ) : (
        <>
          <div className="no-scrollbar mt-4 flex gap-6 overflow-x-auto border-b border-line">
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
          <div key={tab} className="mt-4 overflow-hidden rounded-card border border-line bg-raised animate-fade-in [&>*:last-child_a]:border-b-0">
            {rows.length === 0 ? (
              <p className="px-4 py-12 text-center t-body-sm text-ink-muted">Nothing here yet.</p>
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