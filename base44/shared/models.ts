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
  // The performance: one model animates the ad photo, speaks the line with
  // native audio and acts it out, so nothing has to be stitched from a separate
  // voice pass. Seedance 2.5 starts from the frame we already made, so the face
  // and the product are the ones in the picture instead of a fresh invention,
  // and it lip-syncs the line in the same pass.
  performance: {
    id: 'bytedance/seedance-2.5/image-to-video',
    // List rate at 720p ($0.2205/sec at 480p, $1.164/sec at 1080p).
    usd_per_sec: 0.473,
    fallback: {
      id: 'fal-ai/kling-video/o3/standard/image-to-video',
      usd_per_sec: 0.112,
    },
    seconds: 10,
    resolution: '720p',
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