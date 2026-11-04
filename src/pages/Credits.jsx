import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { listOf } from '@/lib/api';
import { useAccount } from '@/hooks/useAccount';
import PackCards from '@/components/PackCards';
import LedgerTable from '@/components/LedgerTable';

export default function Credits() {
  const { data: account } = useAccount();
  const [note, setNote] = useState('');

  const { data: ledger = [] } = useQuery({
    queryKey: ['ledger'],
    queryFn: async () =>
      listOf(await base44.entities.CreditLedger.filter({}, { sort: '-created_date', limit: 100 })),
  });

  const balance = account?.balance ?? 0;
  const unlimited = Boolean(account?.unlimited);

  return (
    <div className="space-y-10">
      <div>
        <h1 className="t-h1 text-ink">Credits & billing</h1>
        <p className="mt-2 t-body-sm text-ink-muted">10 credits makes 1 video.</p>
      </div>

      <section className="flex flex-wrap items-end justify-between gap-4 rounded-panel border border-line bg-raised p-6">
        <div>
          <p className="t-caption text-ink-muted">Balance</p>
          <p className="mt-2 t-h1 text-ink">{unlimited ? 'Unlimited' : `${balance} credits`}</p>
        </div>
        <p className="t-body-sm text-ink-muted">
          {unlimited
            ? 'Your account never runs out of credits.'
            : `That is about ${Math.floor(balance / 10)} ${
                Math.floor(balance / 10) === 1 ? 'video' : 'videos'
              }.`}
        </p>
      </section>

      <section>
        <h2 className="t-h2 text-ink">Buy credits</h2>
        <div className="mt-5">
          <PackCards onBuy={(pack) => setNote(`${pack.name} checkout isn't connected yet. Payments come next.`)} />
        </div>
        {note ? <p className="mt-5 rounded-card bg-brand-soft p-4 t-body-sm text-ink">{note}</p> : null}
      </section>

      <section>
        <h2 className="t-h2 text-ink">History</h2>
        <div className="mt-4 rounded-panel border border-line bg-raised p-5">
          <LedgerTable rows={ledger} />
        </div>
      </section>
    </div>
  );
}