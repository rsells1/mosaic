import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { listOf } from '@/lib/api';
import { useAccount } from '@/hooks/useAccount';
import Btn from '@/components/Btn';

const REASONS = {
  purchase: { label: 'Purchase', className: 'bg-brand-soft text-ink' },
  reserve: { label: 'Reserved', className: 'bg-tint text-ink-muted' },
  charge: { label: 'Charged', className: 'bg-tint text-ink-muted' },
  refund: { label: 'Refunded', className: 'bg-[color:var(--brand-soft)] text-ink' },
  grant: { label: 'Free credits', className: 'bg-tint text-ink' },
};

export default function Billing() {
  const { data: account } = useAccount();
  const { data: ledger = [], isLoading } = useQuery({
    queryKey: ['ledger'],
    queryFn: async () =>
      listOf(
        await base44.entities.CreditLedger.filter({}, { sort: '-created_date', limit: 60 })
      ),
  });

  const balance = account?.balance ?? 0;
  const spent = ledger
    .filter((row) => Number(row.delta) < 0)
    .reduce((sum, row) => sum + Math.abs(Number(row.delta) || 0), 0);

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-h1 text-ink">Billing</h1>
          <p className="mt-2 t-body-sm text-ink-muted">
            Credits in and out. One video costs 10 credits.
          </p>
        </div>
        <Btn as={Link} to="/pricing">
          Buy credits
        </Btn>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Balance', account?.unlimited ? 'Unlimited' : `${balance} credits`],
          ['Used', `${spent} credits`],
          ['Entries', String(ledger.length)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-card border border-line bg-raised p-4">
            <p className="t-caption text-ink-muted">{label}</p>
            <p className="mt-1 t-h3 text-ink">{value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-card border border-line bg-raised">
        <div className="hidden grid-cols-[130px_1fr_90px] gap-3 border-b border-line px-4 py-2.5 t-caption text-ink-muted sm:grid">
          <span>Date</span>
          <span>What happened</span>
          <span className="text-right">Change</span>
        </div>

        {isLoading ? (
          <p className="px-4 py-6 t-body-sm text-ink-muted">Loading your history…</p>
        ) : null}

        {!isLoading && ledger.length === 0 ? (
          <p className="px-4 py-8 text-center t-body-sm text-ink-muted">
            Nothing here yet. Your first grant and each render show up as a line.
          </p>
        ) : null}

        <ul className="divide-y divide-line">
          {ledger.map((row) => {
            const reason = REASONS[row.reason] || { label: row.reason || 'Entry', className: 'bg-tint text-ink' };
            const delta = Number(row.delta) || 0;
            return (
              <li
                key={row.id}
                className="grid grid-cols-1 items-center gap-1 px-4 py-3 sm:grid-cols-[130px_1fr_90px] sm:gap-3"
              >
                <span className="t-caption text-ink-muted">
                  {new Date(row.created_date).toLocaleDateString()}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-chip px-1.5 py-0.5 t-caption ${reason.className}`}>
                    {reason.label}
                  </span>
                  <span className="t-body-sm text-ink">{row.note || '—'}</span>
                </span>
                <span
                  className={`t-label sm:text-right ${delta < 0 ? 'text-ink-muted' : 'text-ink'}`}
                >
                  {delta > 0 ? '+' : ''}
                  {delta}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}