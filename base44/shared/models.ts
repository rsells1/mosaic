// Every fal.ai endpoint Mosaic uses. Swap an id or price here and every
// backend path follows — nothing else hardcodes a model.
export const MODELS = {
  // Creator portraits and generated image work.
  portrait: {
    id: 'fal-ai/bytedance/seedream/v4.5/text-to-image',
    usd_per_image: 0.04,
    image_size: 'portrait_16_9',
  },
  // Imagery layer: a 9:16 picture ad built from the product photo.
  still: {
    id: 'fal-ai/bytedance/seedream/v4/edit',
    fallback: { id: 'fal-ai/flux/dev/image-to-image' },
    usd_per_image: 0.04,
    image_size: 'portrait_16_9',
  },
  // Image ads: Gemini Flash Image ("nano banana"). The cheapest model here and
  // the strongest at setting real words into a photo while keeping a product
  // exactly as it was photographed, so the ad uses the real pack shot.
  imageAd: {
    id: 'fal-ai/nano-banana/edit',
    usd_per_image: 0.039,
    aspect_ratio: '9:16',
  },
  // The shop's own pack shot, cleaned once before the storyboard is drawn.
  // nano banana is the strongest of these at taking a promo sticker off a pack
  // without touching the printing underneath, and it keeps the photo's own shape.
  pack: {
    id: 'fal-ai/nano-banana/edit',
    usd_per_image: 0.039,
    aspect_ratio: 'auto',
  },
  // Creator angle shots and image-first UGC. Seedream 4.5 edits the reference
  // photo instead of inventing a scene, and it is the strongest of the image
  // models Mosaic uses at rendering real words inside the frame.
  edit: {
    id: 'fal-ai/bytedance/seedream/v4.5/edit',
    usd_per_image: 0.04,
    image_size: 'portrait_16_9',
  },
  // The voiceover: the whole read, spoken once in the creator's own voice and
  // laid over the finished film. Also used for the library voice samples.
  voice: {
    id: 'fal-ai/elevenlabs/tts/eleven-v4-turbo',
    usd_per_1k_chars: 0.04,
  },
  // A face beat: the approved keyframe and that line's own recording go in, and
  // the creator comes back speaking the line, lip-synced. Only the hook, a
  // punchline, the payoff reaction and the sign-off are ever on camera.
  avatar: {
    id: 'fal-ai/kling-video/ai-avatar/v2/standard',
    usd_per_sec: 0.06,
    seconds: 5,
  },
  // Word-timed captions burned into the finished film: one word at a time, the
  // spoken word lit, phone-readable with the sound off.
  captions: {
    id: 'fal-ai/workflow-utilities/auto-subtitle',
    usd_per_sec: 0.002,
    font: 'Inter',
    size: 76,
    // The service takes a named colour, not a hex, and a y offset up to 200.
    highlight: 'yellow',
    stroke: 8,
    y_offset: 120,
  },
  // Lays every shot and every recorded line at its own timestamp, so the picture
  // shows exactly the words being said and the two cannot drift apart.
  compose: { id: 'fal-ai/ffmpeg-api/compose' },
  // Every shot, creator or product, is filmed silently from its own drawn frame:
  // nothing is spoken on camera, so no model is paid to speak or lip-sync.
  // Reads a finished clip back: real duration, frame size, whether it carries
  // sound at all, and its first and last frame for the review.
  inspect: { id: 'fal-ai/ffmpeg-api/metadata' },
  // Product b-roll from the product photo.
  broll: {
    turbo: { id: 'minimax/h3-max-turbo/image-to-video', usd_per_sec: 0.04 },
    fallback: { id: 'minimax/h3-max/image-to-video', usd_per_sec: 0.04 },
    seconds: 5,
  },
  // Reference-cut ads: a real UGC clip the model follows for camera, pacing and
  // hand actions, restaged with our AI creator and our product. The only model
  // here that reads a video as direction instead of a start frame.
  template: {
    id: 'kling/v4/reference-to-video',
    // 720p, billed on the reference length plus the length it writes.
    usd_per_sec: 0.094,
    max_seconds: 30,
    min_seconds: 3,
  },
  merge: { id: 'fal-ai/ffmpeg-api/merge-videos' },
  // Lays the finished voiceover over the finished cut.
  audioMerge: { id: 'fal-ai/ffmpeg-api/merge-audio-video' },
};

export const ASPECT = 'portrait_16_9';