import { Link } from 'react-router-dom';
import { Coins } from 'lucide-react';
import { useAccount } from '@/hooks/useAccount';

export default function CreditsChip() {
  const { data } = useAccount();
  const balance = data?.balance ?? 0;

  return (
    <Link
      to="/credits"
      className="inline-flex items-center gap-1.5 rounded-chip bg-brand-soft px-2.5 py-1.5 t-caption text-ink transition-opacity hover:opacity-80"
    >
      <Coins size={16} strokeWidth={1.75} />
      {balance} {balance === 1 ? 'credit' : 'credits'}
    </Link>
  );
}