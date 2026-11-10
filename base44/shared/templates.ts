import { MODELS } from './models.ts';

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

export function templateSeconds(value) {
  const seconds = Math.round(Number(value) || 8);
  return Math.min(MODELS.template.max_seconds, Math.max(MODELS.template.min_seconds, seconds));
}

// The model is billed on the reference clip as well as the clip it writes.
export function templateCost(seconds, referenceSeconds = seconds) {
  return round((templateSeconds(seconds) + templateSeconds(referenceSeconds)) * MODELS.template.usd_per_sec);
}

// The reference clip is the direction: it carries the camera, the pacing and the
// hand actions, and the prompt only says who is now in the shot and what they
// are holding. Nothing here describes the performance — the film does that.
export function templatePrompt({ creator, product, direction }) {
  const title = product?.title ? `the ${product.title}` : 'the product';
  const name = creator?.name || 'the creator';

  return [
    'Restage @Video1 as a brand new performance of the same shot.',
    'KEEP FROM @VIDEO1, UNCHANGED: the camera and every move it makes, the framing and lens feel, the cut rhythm and pacing, the room and the light, and every hand movement, gesture and body position at the same moment of the take.',
    `WHO: the person in @Video1 is replaced by @Element1 — ${name}, this exact person, with the same face, hair, skin tone and build. Do not restyle, beautify, slim or age them.`,
    `PRODUCT: wherever the person in @Video1 holds, picks up or uses something, they now hold ${title} from @Image1 — same shape, packaging, colours and proportions, and the printing that belongs to its packaging letter for letter. Never redraw, rewrite, add, crop or invent any text, label or logo on it. If they hold nothing in @Video1, they pick it up naturally.`,
    'SILENT: nobody speaks. Mouth stays closed, no talking to camera, no lip movement, no dialogue. The voiceover is laid over this picture later.',
    direction ? `THE PERFORMANCE: ${direction}.` : '',
    'One continuous vertical 9:16 clip, real phone-camera UGC look, natural skin texture, light grain.',
    'NEVER: on-screen text, captions, subtitles, stickers, watermark, app interface, phone, phone case, selfie stick or mirror; no second person, no duplicated face, no extra product or prop; nothing printed on the product changes.',
  ]
    .filter(Boolean)
    .join('\n');
}

// One request: the reference clip, our creator as the character reference and
// the product photo as the object reference.
export function templateRequest({ template, creator, product, seconds, direction }) {
  const duration = templateSeconds(seconds || template?.duration_s);
  const person = [creator?.avatar_image, ...(Array.isArray(creator?.angle_images) ? creator.angle_images : [])]
    .filter(Boolean);
  const productPhoto = (Array.isArray(product?.images) ? product.images : []).filter(Boolean)[0] || '';

  const input = {
    prompt: templatePrompt({ creator, product, direction }),
    video_urls: [template.video_url],
    duration,
    aspect_ratio: '9:16',
    resolution: '720p',
  };

  if (person.length > 0) {
    input.elements = [
      {
        frontal_image_url: person[0],
        reference_image_urls: person.slice(1, 4),
      },
    ];
  }
  if (productPhoto) input.image_urls = [productPhoto];

  return {
    model: MODELS.template.id,
    input,
    cost_usd: templateCost(duration, template?.duration_s),
  };
}