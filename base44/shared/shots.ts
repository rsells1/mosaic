// The cut list for one ad. Real UGC is not one take: it is a few silent action
// cuts in different rooms, interleaved with product shots, joined into one file
// under a single voiceover. This module only decides what the cuts are — the
// render drives them.

// Rooms a creator actually films in. Kept candid and imperfect, never a studio,
// and never with a second person or a mirror in the frame.
export const ENVIRONMENTS = [
  'a bright home kitchen with a white counter, a kettle and mugs behind them, soft morning window light',
  'a bedroom with a made-up bed, a plant and a warm lamp behind them, evening light',
  'a bathroom vanity with folded towels and a tiled wall behind them, cool daylight, no mirror',
  'a living room sofa with cushions and a coffee table behind them, low afternoon sun',
  'a small home gym corner with a yoga mat and dumbbells behind them',
  'a narrow balcony with a railing and soft greenery behind them, golden hour light',
  'the front seat of a parked car, daylight through the windscreen, still and quiet',
  'a home desk with a laptop and a plant behind them, warm desk lamp light',
];

// Each cut is framed a little differently, the way a real edit is. None of them
// is a talking head: the creator is always in the middle of doing something.
const FRAMING = [
  'Close framing on their hands and the product, their face out of the frame.',
  'Slightly wider framing, the room and their body in the shot as they work.',
  'Closer framing, leaning in toward what their hands are doing.',
  'Three-quarter framing, the product held up higher toward the camera.',
];

// Product shots, one per b-roll cut: packshot, macro on the label, and the
// product sitting in a real room so the ad keeps moving.
const BROLL = [
  (title) =>
    `${title} standing on a clean surface, one slow smooth push in, morning window light, shallow depth of field`,
  (title) =>
    `extreme close-up of the ${title} label, the camera drifting slowly across the print, real texture, soft daylight`,
  (title) =>
    `a hand picking the ${title} up and turning it slowly toward the camera, real skin, natural daylight`,
  (title) =>
    `the ${title} resting where it actually lives, soft daylight from one side, the camera drifting slowly past it`,
];

// What the creator is doing with the product while the voiceover talks. Every
// shot is a physical action: nobody speaks to the lens.
const ACTIONS = [
  'turns the product in both hands so the label reads to the lens',
  'opens it and shows what is inside to the camera',
  'uses it in the place it actually lives, then holds it up',
  'works it between their hands, eyes on what their hands are doing',
  'sets it down in front of them and taps it once',
  'picks it up, uses it, and holds it toward the lens',
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function cutSeconds(project) {
  const value = Math.round(Number(project?.target_seconds) || 30);
  return clamp(Math.round(clamp(value, 10, 60) / 5) * 5, 10, 60);
}

// Every scene is a short five second cut, the length a phone ad actually
// moves at. A 30 second ad is therefore six scenes that together run the whole
// 30 seconds, not two long takes standing in for the ad.
const SCENE_SECONDS = 5;

export function buildShotPlan({ product, target, setting }) {
  const total = cutSeconds({ target_seconds: target });
  const photos = (Array.isArray(product?.images) ? product.images : []).filter(Boolean);
  const title = product?.title || 'the product';

  // Eight to ten shots is the shape of the ad, whatever its target length: the
  // voiceover runs the whole film and the picture keeps changing under it.
  const count = clamp(Math.round(total / SCENE_SECONDS), 8, 10);
  // The ad is the creator acting the ad out with the product already in their
  // hand, so a product-only insert is punctuation: one in the middle, a second only
  // in a long ad, and never the opening or the closing beat.
  const productShots = photos.length && count >= 3 ? (total >= 45 ? 2 : 1) : 0;

  const kinds = new Array(count).fill('creator');
  const slots = productShots > 0 ? [count >= 4 ? 2 : 1] : [];
  if (productShots > 1) slots.push(count - 2);
  slots.forEach((at) => {
    kinds[clamp(at, 1, count - 2)] = 'broll';
  });

  const creatorCount = kinds.filter((kind) => kind === 'creator').length;

  let take = 0;
  let productShot = 0;

  return kinds.map((kind) => {
    if (kind === 'broll') {
      const photo = photos[productShot % photos.length];
      const shot = {
        kind: 'broll',
        seconds: SCENE_SECONDS,
        photo,
        prompt: `${BROLL[productShot % BROLL.length](title)}. Vertical 9:16 product b-roll, photorealistic, packaging and label unchanged, no people, no hands except where described, no cuts, no on-screen text, no logos. Promotional stickers, badges, price tags and sale flashes that are not printed on the packaging are not in the shot.`,
        phase: 'clip',
      };
      productShot += 1;
      return shot;
    }

    const shot = {
      kind: 'creator',
      role:
        take === 0
          ? 'hook'
          : take >= creatorCount - 1
            ? 'cta'
            : ['problem', 'turn', 'proof', 'proof', 'detail'][Math.min(take - 1, 4)],
      take,
      // The first cut keeps the setting the user picked; the others move room.
      setting: take === 0 ? setting || '' : '',
      environment:
        take === 0 ? '' : ENVIRONMENTS[(take + ENVIRONMENTS.length - 1) % ENVIRONMENTS.length],
      framing: FRAMING[take % FRAMING.length],
      seconds: SCENE_SECONDS,
      action: ACTIONS[take % ACTIONS.length],
      line: '',
      phase: 'clip',
    };
    take += 1;
    return shot;
  });
}

export const brollPromptFor = BROLL;