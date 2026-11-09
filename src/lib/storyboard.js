// How a scene reads on the storyboard: where it sits in the ad's arc, and how
// far it has got from a picture to a filmed cut.

export const ROLE_LABELS = {
  hook: 'Hook',
  problem: 'Problem',
  turn: 'Turn',
  proof: 'Proof',
  detail: 'Detail',
  cta: 'Close',
  insert: 'Insert',
};

export const ROLE_TONES = {
  hook: 'bg-brand-soft text-brand',
  problem: 'bg-coral-soft text-coral',
  turn: 'bg-tint-strong text-ink',
  proof: 'bg-tint text-ink',
  detail: 'bg-tint text-ink',
  cta: 'bg-brand text-white',
  insert: 'bg-tint text-ink-muted',
};

const ARC_AFTER_HOOK = ['problem', 'turn', 'proof', 'proof', 'detail'];

// A beat that names its own place in the arc keeps it. Anything older, or
// unnamed, is read from where it sits: the first talking beat is the hook, the
// last one is the close, and the ones between carry the argument.
export function sceneRole(shot, index, shots = []) {
  if (shot.kind === 'broll') return 'insert';
  const given = String(shot.role || '').toLowerCase();
  if (ROLE_LABELS[given] && given !== 'insert') return given;

  const talking = shots.filter((item) => item.kind !== 'broll');
  const at = shots.slice(0, index + 1).filter((item) => item.kind !== 'broll').length - 1;
  if (at <= 0) return 'hook';
  if (at >= talking.length - 1) return 'cta';
  return ARC_AFTER_HOOK[Math.min(at - 1, ARC_AFTER_HOOK.length - 1)];
}

export function sceneState(shot) {
  if (shot.clip_url) return { key: 'filmed', label: 'Filmed' };
  if (shot.frame_url) return { key: 'drawn', label: 'Scene ready' };
  return { key: 'drawing', label: 'Drawing' };
}

export const STAGES = ['Direction', 'Scenes', 'Film', 'Video'];

export function stageOf(status, filmed = 0) {
  if (status === 'complete') return 3;
  if (status === 'direction') return 0;
  if (filmed > 0) return 2;
  return 1;
}