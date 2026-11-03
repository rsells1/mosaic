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
  // Voice over for the talking-head clip.
  voice: {
    id: 'fal-ai/elevenlabs/tts/eleven-v4-turbo',
    usd_per_1k_chars: 0.04,
  },
  // Image + audio driven creator clip.
  talking: {
    standard: { id: 'fal-ai/kling-video/ai-avatar/v2/standard', usd_per_sec: 0.056 },
    high: { id: 'fal-ai/kling-video/ai-avatar/v2/pro', usd_per_sec: 0.115 },
    fallback: { id: 'veed/fabric-1.0', usd_per_sec: 0.08 },
  },
  // Product b-roll from the product photo.
  broll: {
    turbo: { id: 'minimax/h3-max-turbo/image-to-video', usd_per_sec: 0.04 },
    fallback: { id: 'minimax/h3-max/image-to-video', usd_per_sec: 0.04 },
    seconds: 5,
  },
  merge: { id: 'fal-ai/ffmpeg-api/merge-videos' },
};

// 'standard' is the default creative tier; 'high' is the paid upgrade path.
export const DEFAULT_TALK_QUALITY = 'standard';
export const ASPECT = 'portrait_16_9';