// The cut list for one ad. Real UGC is not one take: it is a few talking cuts in
// different rooms, interleaved with product shots, joined into one file. This
// module only decides what the cuts are — the render drives them.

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

// Each cut is framed a little differently, the way a real edit is.
const FRAMING = [
  'Chest-up framing at arm’s length.',
  'Slightly wider framing, more of the room visible behind them.',
  'Closer framing, shoulders up, leaning toward the lens.',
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

  const count = clamp(Math.round(total / SCENE_SECONDS), 2, 12);
  // About a third of the ad is the product, spread through the film; the rest
  // is the creator talking. The hook is always the creator.
  const productShots = photos.length
    ? clamp(Math.floor(count / 3), 1, Math.min(4, photos.length))
    : 0;

  // Slots, then the product cuts dropped into them evenly, never in first place.
  const kinds = new Array(count).fill('creator');
  for (let i = 0; i < productShots; i += 1) {
    const at = clamp(Math.round(((i + 1) * count) / (productShots + 1)), 1, count - 1);
    kinds[at] = 'broll';
  }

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
      take,
      // The first cut keeps the setting the user picked; the others move room.
      setting: take === 0 ? setting || '' : '',
      environment:
        take === 0 ? '' : ENVIRONMENTS[(take + ENVIRONMENTS.length - 1) % ENVIRONMENTS.length],
      framing: FRAMING[take % FRAMING.length],
      seconds: SCENE_SECONDS,
      line: '',
      phase: 'clip',
    };
    take += 1;
    return shot;
  });
}

export const brollPromptFor = BROLL;