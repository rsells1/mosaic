import { Loader2, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import Btn from '@/components/Btn';

// Offered once the videos are under way: four image ads from the same brand
// kit, so the user leaves with something they can post straight away.
export default function ImageAdOffer({ open, onOpenChange, onAccept, busy, error, cost }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-w-[440px] rounded-panel border-line bg-raised">
        <DialogHeader>
          <DialogTitle className="t-h3 text-ink">While that renders</DialogTitle>
          <DialogDescription className="t-body-sm text-ink-muted">
            We can make four image ads from the same product, creator and brand kit — your headline
            font, your colours, 9:16, ready to post today. They land in seconds, well before the
            video does.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-card border border-line bg-canvas px-4 py-3">
          <p className="t-label text-ink">4 image ads · {cost} credits</p>
          <p className="mt-1 t-caption text-ink-muted">
            They are saved in this project, so you can download them any time.
          </p>
        </div>

        {error ? <p className="t-caption text-danger">{error}</p> : null}

        <DialogFooter className="gap-2">
          <Btn variant="quiet" onClick={() => onOpenChange(false)} disabled={busy}>
            Not now
          </Btn>
          <Btn onClick={onAccept} disabled={busy}>
            {busy ? (
              <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
            ) : (
              <Sparkles size={16} strokeWidth={1.75} />
            )}
            {busy ? 'Starting…' : 'Make 4 image ads'}
          </Btn>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}