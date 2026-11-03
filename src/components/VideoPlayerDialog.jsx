import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

export default function VideoPlayerDialog({ videoUrl, open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px] rounded-panel border-line bg-raised p-3">
        <DialogTitle className="sr-only">Video preview</DialogTitle>
        {videoUrl ? (
          <video
            src={videoUrl}
            controls
            autoPlay
            playsInline
            className="aspect-[9/16] w-full rounded-card bg-black object-cover"
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}