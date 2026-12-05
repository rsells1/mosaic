import { cn } from '@/lib/utils';

// The studio always plays in the dark: a cinema stage inside the app, whatever
// theme the rest of Mosaic is in.
export default function StudioStage({ className = '', children = null }) {
  return (
    <div
      data-theme="dark"
      className={cn(
        'studio-stage overflow-hidden rounded-panel border border-white/10 text-ink shadow-overlay',
        className
      )}
    >
      {children}
    </div>
  );
}
