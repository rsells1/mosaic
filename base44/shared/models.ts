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
  // Library voice samples only. Ads never use this: the performance model
  // speaks the line itself.
  voice: {
    id: 'fal-ai/elevenlabs/tts/eleven-v4-turbo',
    usd_per_1k_chars: 0.04,
  },
  // The performance: Kling O3 animates the approved scene photo, speaks the line
  // in the same pass and lip-syncs it. It is a fifth of the price of the model it
  // replaces and comes back far quicker, which is what keeps an ad to minutes
  // rather than an hour.
  performance: {
    id: 'fal-ai/kling-video/o3/standard/image-to-video',
    usd_per_sec: 0.112,
    seconds: 5,
    // Image-to-video always keeps the start frame's own shape.
    aspect_ratio: 'auto',
  },
  // Reads a finished clip back: real duration, frame size, whether it carries
  // sound at all, and its first and last frame for the review.
  inspect: { id: 'fal-ai/ffmpeg-api/metadata' },
  // Product b-roll from the product photo.
  broll: {
    turbo: { id: 'minimax/h3-max-turbo/image-to-video', usd_per_sec: 0.04 },
    fallback: { id: 'minimax/h3-max/image-to-video', usd_per_sec: 0.04 },
    seconds: 5,
  },
  merge: { id: 'fal-ai/ffmpeg-api/merge-videos' },
};

export const ASPECT = 'portrait_16_9';