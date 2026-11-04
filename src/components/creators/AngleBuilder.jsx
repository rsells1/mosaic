import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { errorMessage, invoke } from '@/lib/api';
import Btn from '@/components/Btn';

// Admin only: fills in the angle shots for every creator that still has only a
// front portrait. Each pass renders a couple of creators and the loop calls
// again until the library is complete.
export default function AngleBuilder() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  if (user?.role !== 'admin') return null;

  const build = async () => {
    setBusy(true);
    setError('');
    try {
      for (let pass = 0; pass < 120; pass += 1) {
        const result = await invoke('generateCreatorAngles', { batch_size: 2 });
        setProgress(result);
        if (!result?.remaining) break;
      }
      queryClient.invalidateQueries({ queryKey: ['creators'] });
    } catch (err) {
      setError(errorMessage(err, 'Those angles did not build. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Btn variant="secondary" onClick={build} disabled={busy}>
        {busy ? (
          <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
        ) : (
          <RefreshCw size={16} strokeWidth={1.75} />
        )}
        {busy ? 'Building angles…' : 'Build creator angles'}
      </Btn>
      {progress ? (
        <p className="t-caption text-ink-muted">
          {busy
            ? `${progress.withAngles || 0} of ${progress.total || 0} creators have full angles`
            : 'All creators have their angles'}
        </p>
      ) : null}
      {error ? <p className="t-caption text-danger">{error}</p> : null}
    </div>
  );
}