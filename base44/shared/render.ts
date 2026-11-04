import { MODELS } from './models.ts';
import { falRun, falPoll, storeFile } from './fal.ts';
import { generateUgcFrame } from './imagery.ts';

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

export function voiceCost(chars) {
  return round((chars / 1000) * MODELS.voice.usd_per_1k_chars);
}

export function performanceCost(seconds = MODELS.performance.seconds, modelId = MODELS.performance.id) {
  const rate =
    modelId === MODELS.performance.fallback.id
      ? MODELS.performance.fallback.usd_per_sec
      : MODELS.performance.usd_per_sec;
  return round(seconds * rate);
}

export function brollCost(seconds = MODELS.broll.seconds) {
  return round(seconds * MODELS.broll.turbo.usd_per_sec);
}

// Rough spoken length of a line of script, used to price and size the clip.
export function spokenSeconds(text) {
  return Math.min(40, Math.max(4, Math.round(String(text || '').length / 14)));
}

export async function generatePortrait(client, prompt, name, waitMs = 25000) {
  const out = await falRun(
    MODELS.portrait.id,
    { prompt, image_size: MODELS.portrait.image_size, num_images: 1 },
    waitMs
  );
  if (out.pending) return { pending: out.pending };
  return {
    url: await storeFile(client, out.url, name),
    cost_usd: MODELS.portrait.usd_per_image,
  };
}

export function scriptText(script) {
  const scenes = Array.isArray(script?.scenes) ? script.scenes : [];
  const spoken = scenes
    .filter((scene) => scene.type === 'talking_head')
    .map((scene) => String(scene.text || '').trim())
    .filter(Boolean)
    .join(' ');
  return spoken;
}

export function brollScenes(script) {
  const scenes = Array.isArray(script?.scenes) ? script.scenes : [];
  return scenes.filter((scene) => scene.type === 'broll' && String(scene.text || '').trim()).slice(0, 2);
}

const PHASE = {
  still: { status: 'rendering_still', progress: 10, label: 'Building the ad photo', next: 'voice' },
  voice: { status: 'voicing', progress: 26, label: 'Voicing the script', next: 'creator' },
  creator: { status: 'rendering_creator', progress: 50, label: 'Rendering the AI creator', next: 'broll' },
  broll: { status: 'rendering_broll', progress: 74, label: 'Rendering b-roll', next: 'assemble' },
  assemble: { status: 'assembling', progress: 90, label: 'Assembling the cut', next: 'done' },
};

// Drives one job as far as the tick's time budget allows. Every finished file
// is copied into Base44 storage immediately and its cost is added to the job.
export async function advanceRender({ client, db, job, script, creator, product, brand, deadline }) {
  const render = job.render && typeof job.render === 'object' ? { ...job.render } : {};
  if (!render.step) render.step = job.image_url ? 'voice' : 'still';
  render.cost_usd = Number(render.cost_usd) || 0;

  const save = (phase) => {
    const state = PHASE[phase] || PHASE.assemble;
    return db.VideoJob.update(job.id, {
      render,
      cost_usd: round(render.cost_usd),
      status: state.status,
      progress: state.progress,
      current_step_label: state.label,
    });
  };

  const talkPrompt =
    'The creator talks straight into the camera, holding the product up: natural speech rhythm, subtle head movement, real blinks, small hand gestures, steady handheld selfie framing. No camera moves, no cuts, no scene change.';

  const budget = () => Math.max(2000, deadline - Date.now());
  const spend = (amount) => {
    render.cost_usd = round(render.cost_usd + (amount || 0));
  };

  if (render.step === 'done') return null;

  // Imagery layer first: the still is ready in seconds and carries the ad
  // while the video renders underneath it.
  // Photo first: one vertical frame of the creator holding the product. It
  // becomes the picture layer of the ad and the first frame the video model
  // animates, so the clip grows out of that photo instead of out of text.
  if (render.step === 'still') {
    if (job.image_url) {
      render.frame_url = render.frame_url || job.image_url;
      render.step = 'voice';
      return save('voice');
    }

    const name = `${job.id}-ad`;
    let portrait = creator?.avatar_image || render.frame_portrait || '';

    if (!portrait) {
      const look =
        creator?.look ||
        `A friendly content creator who talks about ${product?.title || 'everyday products'}`;

      let made;
      if (render.pending?.kind === 'portrait') {
        const polled = await falPoll(render.pending.request, budget());
        if (polled.pending) {
          render.pending = { kind: 'portrait', request: polled.pending };
          return save('still');
        }
        made = {
          url: await storeFile(client, polled.url, `${job.id}-portrait`),
          cost_usd: MODELS.portrait.usd_per_image,
        };
      } else {
        made = await generatePortrait(client, look, `${job.id}-portrait`, budget());
      }

      if (made.pending) {
        render.pending = { kind: 'portrait', request: made.pending };
        return save('still');
      }

      portrait = made.url;
      render.frame_portrait = portrait;
      render.pending = null;
      spend(made.cost_usd);
      if (creator?.id) {
        await db.Creator.update(creator.id, { avatar_image: portrait }).catch(() => {});
      }
      return save('still');
    }

    let frame;
    if (render.pending?.kind === 'still') {
      const polled = await falPoll(render.pending.request, budget());
      if (polled.pending) {
        render.pending = { kind: 'still', request: polled.pending };
        return save('still');
      }
      frame = {
        url: await storeFile(client, polled.url, name),
        cost_usd: MODELS.still.usd_per_image,
      };
    } else {
      frame = await generateUgcFrame({
        client,
        creator,
        portrait,
        product,
        script,
        brand,
        name,
        waitMs: budget(),
      });
      if (frame.pending) {
        render.pending = { kind: 'still', request: frame.pending };
        return save('still');
      }
    }

    const frameUrl = frame.url || '';
    render.pending = null;
    spend(frame.cost_usd);
    render.frame_url = frameUrl;
    render.image_url = frameUrl;
    await db.VideoJob.update(job.id, { image_url: frameUrl }).catch(() => {});
    render.step = 'voice';
    return save('voice');
  }

  if (render.step === 'voice') {
    const text = scriptText(script);
    if (!text) {
      render.step = 'broll';
      return save('broll');
    }
    if (render.voice_url) {
      render.step = 'creator';
      return save('creator');
    }

    const out =
      render.pending?.kind === 'voice'
        ? await falPoll(render.pending.request, budget())
        : await falRun(
            MODELS.voice.id,
            {
              text: text.slice(0, 1200),
              voice: creator?.voice_id || 'Rachel',
              stability: 0.45,
              similarity_boost: 0.8,
              output_format: 'mp3_44100_128',
            },
            budget()
          );

    if (out.pending) {
      render.pending = { kind: 'voice', request: out.pending };
      return save('voice');
    }

    render.voice_url = await storeFile(client, out.url, `${job.id}-voice`);
    render.voice_seconds = spokenSeconds(text);
    render.pending = null;
    spend(voiceCost(text.length));
    render.step = 'creator';
    return save('creator');
  }

  if (render.step === 'creator') {
    if (render.creator_clip_url) {
      render.step = 'broll';
      return save('broll');
    }

    const frame = render.frame_url || job.image_url || creator?.avatar_image || '';
    if (!frame) throw new Error('That ad has no photo to animate.');

    const quality = job.quality === 'high' ? 'high' : DEFAULT_TALK_QUALITY;
    const tier = quality === 'high' ? MODELS.talking.high : MODELS.talking.standard;

    let clip;
    try {
      clip =
        render.pending?.kind === 'creator'
          ? await falPoll(render.pending.request, budget())
          : await falRun(
              tier.id,
              { image_url: frame, audio_url: render.voice_url, prompt: talkPrompt },
              budget()
            );
    } catch (error) {
      clip = await falRun(
        MODELS.talking.fallback.id,
        { image_url: frame, audio_url: render.voice_url, prompt: talkPrompt },
        budget()
      );
      render.talking_model = MODELS.talking.fallback.id;
    }

    if (clip.pending) {
      render.pending = { kind: 'creator', request: clip.pending };
      return save('creator');
    }

    render.creator_clip_url = await storeFile(client, clip.url, `${job.id}-creator`);
    render.talking_model = render.talking_model || tier.id;
    render.pending = null;
    spend(talkCost(render.voice_seconds || 10, quality));
    render.step = 'broll';
    return save('broll');
  }

  if (render.step === 'broll') {
    const scenes = brollScenes(script);
    const photos = (Array.isArray(product?.images) ? product.images : []).filter(Boolean);
    const clips = Array.isArray(render.broll_urls) ? [...render.broll_urls] : [];

    if (scenes.length === 0 || photos.length === 0) {
      render.broll_urls = clips;
      render.step = 'assemble';
      return save('assemble');
    }

    const wanted = Math.min(scenes.length, photos.length, 1);
    if (clips.length >= wanted) {
      render.step = 'assemble';
      return save('assemble');
    }

    const index = clips.length;
    const scene = scenes[index];
    const photo = photos[index % photos.length];
    const prompt = `${product?.title || 'The product'}: ${scene.text}. Vertical 9:16 product b-roll, one slow smooth push in on the product, natural handheld phone camera, warm window daylight, shallow depth of field, photorealistic, packaging and label unchanged, no cuts, no on-screen text, no logos.`;

    let clip;
    try {
      clip =
        render.pending?.kind === `broll-${index}`
          ? await falPoll(render.pending.request, budget())
          : await falRun(MODELS.broll.turbo.id, { image_url: photo, prompt }, budget());
    } catch (error) {
      clip = await falRun(MODELS.broll.fallback.id, { image_url: photo, prompt }, budget());
    }

    if (clip.pending) {
      render.pending = { kind: `broll-${index}`, request: clip.pending };
      return save('broll');
    }

    clips.push(await storeFile(client, clip.url, `${job.id}-broll-${index}`));
    render.broll_urls = clips;
    render.pending = null;
    spend(brollCost());
    if (clips.length < wanted) return save('broll');
    render.step = 'assemble';
    return save('assemble');
  }

  // assemble
  const broll = Array.isArray(render.broll_urls) ? render.broll_urls : [];
  const creatorClip = render.creator_clip_url || '';
  const firstScene = (Array.isArray(script?.scenes) ? script.scenes : [])[0];
  const order =
    firstScene?.type === 'broll' && broll.length > 0
      ? [broll[0], creatorClip, ...broll.slice(1)]
      : [creatorClip, ...broll];
  const clips = order.filter(Boolean);

  if (clips.length === 0) throw new Error('That script has no scenes to render.');

  let final = clips[0];
  if (clips.length > 1) {
    try {
      const merged =
        render.pending?.kind === 'merge'
          ? await falPoll(render.pending.request, budget())
          : await falRun(
              MODELS.merge.id,
              { video_urls: clips, resolution: 'portrait_16_9' },
              budget()
            );

      if (merged.pending) {
        render.pending = { kind: 'merge', request: merged.pending };
        return save('assemble');
      }
      final = await storeFile(client, merged.url, `${job.id}-final`);
      render.pending = null;
    } catch (error) {
      final = clips[0];
      render.merge_skipped = true;
    }
  }

  render.step = 'done';
  render.video_url = final;

  const duration = (render.voice_seconds || 0) + broll.length * MODELS.broll.seconds;

  const thumbnail = render.image_url || creator?.avatar_image || product?.images?.[0] || '';

  return db.VideoJob.update(job.id, {
    render,
    cost_usd: round(render.cost_usd),
    status: 'complete',
    progress: 100,
    current_step_label: 'Ready',
    video_url: final,
    thumbnail_url: thumbnail,
    duration_s: duration || 0,
  });
}