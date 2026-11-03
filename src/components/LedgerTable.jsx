import { REASON_LABELS } from '@/lib/formats';
import { formatDateTime } from '@/lib/format';

export default function LedgerTable({ rows = [] }) {
  if (rows.length === 0) {
    return <p className="t-body-sm text-ink-muted">No activity yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-left">
        <thead>
          <tr className="border-b border-line">
            <th className="pb-3 pr-4 t-caption font-medium text-ink-muted">Date</th>
            <th className="pb-3 pr-4 t-caption font-medium text-ink-muted">What</th>
            <th className="pb-3 pr-4 t-caption font-medium text-ink-muted">Credits</th>
            <th className="pb-3 t-caption font-medium text-ink-muted">Note</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line last:border-0">
              <td className="whitespace-nowrap py-3 pr-4 t-body-sm text-ink-muted">
                {formatDateTime(row.created_date)}
              </td>
              <td className="py-3 pr-4 t-body-sm text-ink">{REASON_LABELS[row.reason] || row.reason}</td>
              <td
                className={`whitespace-nowrap py-3 pr-4 t-body-sm ${
                  row.delta > 0 ? 'text-success' : 'text-ink'
                }`}
              >
                {row.delta > 0 ? `+${row.delta}` : row.delta}
              </td>
              <td className="py-3 t-body-sm text-ink-muted">{row.note || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}