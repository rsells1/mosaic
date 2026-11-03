import { secrets } from 'base44:runtime';

const IMAGE_MODEL_URL = 'https://fal.run/fal-ai/flux/dev';

function falKey() {
  try {
    return secrets.get('FAL_KEY') || '';
  } catch (error) {
    return '';
  }
}

// One image per call on fal's synchronous endpoint, which returns the hosted URL.
export async function falImage(prompt, imageSize) {
  const key = falKey();
  if (!key) throw new Error('Image generation is not connected yet.');

  const res = await fetch(IMAGE_MODEL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Key ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      image_size: imageSize,
      num_images: 1,
      num_inference_steps: 28,
      enable_safety_checker: true,
      output_format: 'jpeg',
    }),
    signal: AbortSignal.timeout(60000),
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const detail = Array.isArray(data?.detail) ? data.detail[0]?.msg : data?.detail;
    throw new Error(detail || 'That image did not come back. Try again.');
  }

  const url = data?.images?.[0]?.url;
  if (!url) throw new Error('That image did not come back. Try again.');
  return url;
}