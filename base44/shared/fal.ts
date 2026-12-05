import { secrets } from 'base44:runtime';

const QUEUE = 'https://queue.fal.run';

function falKey() {
  try {
    return secrets.get('FAL_KEY') || '';
  } catch (error) {
    return '';
  }
}

async function call(url, init = {}) {
  const key = falKey();
  if (!key) throw new Error('Image and video rendering is not connected yet.');

  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Key ${key}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    signal: AbortSignal.timeout(25000),
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const detail = Array.isArray(data?.detail)
      ? data.detail[0]?.msg
      : data?.detail || data?.error;
    const error = new Error(detail || `That render did not start (${res.status}).`);
    error.status = res.status;
    throw error;
  }

  return data;
}

// A quick job run inline instead of through the queue (frame grabs and the
// like). Returns {url, data}.
export async function falNow(model, input) {
  const data = await call(`https://fal.run/${model}`, { method: 'POST', body: JSON.stringify(input) });
  return { data, url: fileUrl(data) };
}

export async function falSubmit(model, input) {
  return call(`${QUEUE}/${model}`, { method: 'POST', body: JSON.stringify(input) });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fileUrl(data) {
  return (
    data?.video?.url ||
    data?.video_url ||
    data?.audio?.url ||
    data?.images?.[0]?.url ||
    data?.image?.url ||
    data?.output?.url ||
    data?.url ||
    ''
  );
}

// Polls one queued fal request. Returns {done:false} when the tick's time
// budget runs out — the request id is kept on the job and polled next tick.
export async function falPoll(request, waitMs = 20000) {
  const until = Date.now() + waitMs;

  while (Date.now() < until) {
    let status = null;

    try {
      status = await call(request.status_url);
    } catch (error) {
      // A dropped status check is not a failed render. The window simply runs
      // out and the same request is polled next tick, so a slow network never
      // costs the work twice. Only a status the provider itself rejects (404 on
      // the request, and so on) ends the wait.
      const rejected =
        error.status && error.status >= 400 && error.status < 500 && error.status !== 429;
      if (rejected) throw error;
    }

    if (status?.status === 'COMPLETED') {
      const data = await call(request.response_url || status.response_url);
      return { done: true, data, url: fileUrl(data) };
    }

    if (status?.status === 'FAILED') {
      throw new Error(status?.error || 'That render failed. Try again.');
    }

    await sleep(2500);
  }

  // Out of time, not out of luck: the caller keeps the request and polls again.
  return { pending: request };
}

// One status check, no waiting: {done, data, url} when finished, {pending}
// while queued or running. Used when many requests are listened to at once,
// so no single slow render holds up the rest. A dropped check is not a failure.
export async function falStatus(request) {
  let status = null;
  try {
    status = await call(request.status_url);
  } catch (error) {
    const rejected =
      error.status && error.status >= 400 && error.status < 500 && error.status !== 429;
    if (rejected) throw error;
    return { pending: request };
  }

  if (status?.status === 'COMPLETED') {
    const data = await call(request.response_url || status.response_url);
    return { done: true, data, url: fileUrl(data) };
  }
  if (status?.status === 'FAILED') {
    throw new Error(status?.error || 'That render failed. Try again.');
  }
  return { pending: request, queue_position: status?.queue_position };
}

// Submit + poll. Either {url} when finished, or {pending} with the fal request
// to resume on the next tick. Falls back to the secondary model when the first
// one refuses the job.
export async function falRun(model, input, waitMs = 20000, fallbackModel = '') {
  const request = await falSubmit(model, input);
  const polled = await falPoll(request, waitMs);
  if (!polled.done) return { pending: request };
  if (polled.url) return { url: polled.url, data: polled.data };

  if (!fallbackModel) throw new Error('That render came back empty. Try again.');
  const retry = await falSubmit(fallbackModel, input);
  const second = await falPoll(retry, waitMs);
  if (!second.done) return { pending: retry };
  if (!second.url) throw new Error('That render came back empty. Try again.');
  return { url: second.url, data: second.data };
}

// Copies a rendered file into Base44 storage so the output outlives the
// provider URL. Falls back to the provider URL if the copy fails.
const KNOWN_EXT = ['mp4', 'mp3', 'png', 'webp', 'jpg', 'jpeg'];

export async function storeFile(client, url, name, hint = '') {
  if (!url) return '';
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) return url;

    const blob = await res.blob();
    const type = blob.type || 'application/octet-stream';
    // What a file is called decides how it is served back, so the name is taken
    // from the source URL or the hint first: a rendered video the provider sends
    // as a generic octet-stream would otherwise be stored as an image and never
    // play in the app.
    const fromUrl = String(url.split('?')[0].match(/\.([a-z0-9]{2,4})$/i)?.[1] || '').toLowerCase();
    const wanted = hint.toLowerCase();
    const ext = KNOWN_EXT.includes(fromUrl)
      ? fromUrl
      : type.includes('mp4')
        ? 'mp4'
        : type.includes('mpeg') || type.includes('mp3')
          ? 'mp3'
          : type.includes('png')
            ? 'png'
            : type.includes('webp')
              ? 'webp'
              : type.includes('jpeg')
                ? 'jpg'
                : KNOWN_EXT.includes(wanted)
                  ? wanted
                  : 'jpg';

    return (await storeBlob(client, blob, name, ext)) || url;
  } catch (error) {
    return url;
  }
}

// Keeps a file the app already holds (a finished ad brought back from the
// director's sandbox). Returns '' when the upload did not take.
export async function storeBlob(client, blob, name, ext) {
  const type = blob.type && blob.type !== 'application/octet-stream'
    ? blob.type
    : ext === 'mp4' ? 'video/mp4' : ext === 'png' ? 'image/png' : ext === 'mp3' ? 'audio/mpeg' : 'image/jpeg';
  const file = new File([blob], `${name}-${Date.now()}.${ext}`, { type });
  const stored = await client.integrations.Core.UploadPublicFile({ file });
  return stored?.file_url || '';
}