import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import Btn from '@/components/Btn';

export default function StudioHeader({ latest }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="t-h1 text-ink">Ad Studio</h1>
        <p className="mt-2 max-w-[60ch] t-body-sm text-ink-muted">
          Claude Opus directs, the best image and video models on fal shoot. Drop a brief and get image and video ads
          by the hundred.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {latest ? (
          <Btn as={Link} to={`/studio/${latest.id}`} variant="secondary">
            Open latest <ArrowRight size={16} />
          </Btn>
        ) : null}
        <Btn as={Link} to="/studio/new">
          <Plus size={16} /> Start a campaign
        </Btn>
      </div>
    </header>
  );
}