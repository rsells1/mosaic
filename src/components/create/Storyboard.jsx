import StoryboardStages from '@/components/create/StoryboardStages';
import StoryboardScene from '@/components/create/StoryboardScene';

// The storyboard: every scene of the ad in order, its place in the arc, the
// picture it was drawn as, and the cut it turns into — with any scene the user
// is not happy with sent back for a redraw.
export default function Storyboard({ shots = [], status, canRedraw, onRedraw, busyIndex }) {
  const drawn = shots.filter((shot) => shot.frame_url).length;
  const filmed = shots.filter((shot) => shot.clip_url).length;
  const seconds = shots.reduce((sum, shot) => sum + (Number(shot.seconds) || 0), 0);

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StoryboardStages status={status} filmed={filmed} />
        <p className="t-caption text-ink-muted">
          {shots.length} scenes · {seconds}s
          {filmed > 0
            ? ` · ${filmed} of ${shots.length} filmed`
            : ` · ${drawn} of ${shots.length} drawn`}
        </p>
      </div>

      <ol className="grid gap-2 lg:grid-cols-2">
        {shots.map((shot, index) => (
          <StoryboardScene
            key={index}
            shot={shot}
            index={index}
            shots={shots}
            canRedraw={canRedraw ? canRedraw(shot) : false}
            onRedraw={onRedraw ? () => onRedraw(index) : undefined}
            redrawLabel={shot.kind === 'broll' ? 'Swap photo' : 'Redraw'}
            busy={busyIndex === index}
          />
        ))}
      </ol>
    </div>
  );
}