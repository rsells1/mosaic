import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { ROLE_LABELS, ROLE_TONES, sceneRole } from '@/lib/storyboard';

// The shot list the video model is told to film: what the creator does with the
// product, the words the voiceover says over it, and the silent product inserts
// in between. Everything here is editable, because this is the script.
export default function DirectionSheet({ shots = [], edits = [], onChange }) {
  return (
    <ol className="mt-4 space-y-2">
      {shots.map((shot, index) => {
        const edit = edits[index] || {};
        const insert = shot.kind === 'broll';
        const role = sceneRole(shot, index, shots);
        const setting = [shot.setting, shot.framing || shot.camera].filter(Boolean).join(' · ');

        return (
          <li key={`${shot.kind}-${index}`} className="rounded-card border border-line bg-canvas p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2 t-caption text-ink-muted">
                <span className={cn('rounded-chip px-1.5 py-0.5', ROLE_TONES[role])}>
                  {ROLE_LABELS[role]}
                </span>
                Shot {index + 1} ·{' '}
                {insert ? 'product insert' : shot.face ? 'on camera, speaking' : 'b-roll, talking over'}
              </span>
              <span className="t-caption text-ink-muted">
                {Math.round((Number(shot.seconds) || 0) * 10) / 10}s
              </span>
            </div>

            <Textarea
              value={insert ? edit.insert ?? shot.insert ?? '' : edit.line ?? shot.line ?? ''}
              onChange={(event) =>
                onChange(index, insert ? { insert: event.target.value } : { line: event.target.value })
              }
              rows={2}
              placeholder={insert ? 'What the shot shows' : 'What the voiceover says'}
              className="mt-2 min-h-[52px] resize-none"
            />

            {insert ? null : (
              <Input
                value={edit.action ?? shot.action ?? ''}
                onChange={(event) => onChange(index, { action: event.target.value })}
                placeholder="What they do on camera"
                className="mt-2"
              />
            )}

            {setting ? <p className="mt-1.5 t-caption text-ink-muted">{setting}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}