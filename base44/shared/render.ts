import { MODELS } from './models.ts';
import { falRun, falPoll, storeFile } from './fal.ts';
import { generateUgcFrame } from './imagery.ts';
import { checkStill, inspectClip } from './qa.ts';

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

// Words a spoken line can carry without being rushed inside one clip.
const LINE_WORDS = 26;

// Keeps whole sentences so the clip never ends mid-thought.
export function fitLine(text) {
  const sentences = String(text || '').match(/[^.!?]+[.!?]*/g) || [];
  const kept = [];
  let words = 0;
  for (const sentence of sentences) {
    const size = sentence.trim().split(/\s+/).filter(Boolean).length;
    if (kept.length > 0 && words + size > LINE_WORDS) break;
    kept.push(sentence.trim());
    words += size;
    if (words >= LINE_WORDS) break;
  }
  return kept.join(' ').trim();
}

const MAX_AD_SECONDS = 30;
const SHORT_CLIP_SECONDS = 5;

export function targetSeconds(project) {
  const value = Math.round(Number(project?.target_seconds) || 10);
  const clamped = Math.min(MAX_AD_SECONDS, Math.max(SHORT_CLIP_SECONDS, value));
  return Math.round(clamped / 5) * 5;
}

// The performance model returns 10s takes, so a longer ad is several takes of
// the same performance merged into one file, with a 5s tail when the length
// ends in five.
function clipLengths(total) {
  const lengths = [];
  let left = total;
  while (left > 0) {
    if (left >= MODELS.performance.seconds) {
      lengths.push(MODELS.performance.seconds);
      left -= MODELS.performance.seconds;
    } else {
      lengths.push(SHORT_CLIP_SECONDS);
      left = 0;
    }
  }
  return lengths;
}

// Spreads the spoken copy across the takes so each one carries its share.
export function splitLine(text, lengths) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return lengths.map(() => '');
  const total = lengths.reduce((sum, value) => sum + value, 0) || 1;
  const parts = [];
  let cursor = 0;
  lengths.forEach((length, index) => {
    const share =
      index === lengths.length - 1
        ? words.length - cursor
        : Math.round((words.length * length) / total);
    const safe = Math.max(0, share);
    parts.push(words.slice(cursor, cursor + safe).join(' '));
    cursor += safe;
  });
  return parts;
}

// The prompt is the whole direction: what the creator says and how they say
// it. The model does the voice, the lip sync and the acting in one pass.
const DELIVERY = {
  calm: 'Their delivery is calm and unhurried, with an even pace. ',
  hype: 'Their delivery is high energy and upbeat, with a quick pace and big expression. ',
};

const VOICE_REGISTER = {
  woman: 'female',
  man: 'male',
  nonbinary: 'gender-neutral',
};

const VOICE_AGE = {
  '20s': 'in their early twenties',
  '30s': 'in their thirties',
  '40s': 'in their forties',
  '50s': 'in their fifties',
  '60s': 'in their sixties',
};

// The creator's own voice, spelled out for the video model. The take carries
// the performance, so the voice is directed here rather than generated apart.
export function voiceDirection(creator) {
  const register = VOICE_REGISTER[creator?.gender] || '';
  const age = VOICE_AGE[creator?.age_range] || '';
  const timbre = creator?.voice_style || 'warm and conversational';

  const who = register
    ? `a ${register} voice${age ? ` ${age}` : ''}`
    : age
      ? `an adult voice ${age}`
      : 'an adult voice';

  return `Voice: ${who}, ${timbre} delivery, general American accent. That voice is the only voice in the ad and it stays identical from the first word to the last: no narrator, no separate voice-over, no change of pitch, timbre or accent mid-clip.`;
}

export function performancePrompt({ creator, product, line, casting, fixes, part }) {
  const energy = [
    creator?.gender,
    creator?.age_range ? `in their ${creator.age_range}` : '',
    creator?.vibe,
  ]
    .filter(Boolean)
    .join(' ');

  // The opening frame already carries the face and the product, so the model
  // only has to keep them: no second person and no reference elements.
  const identity =
    'The only person in shot is the one from the opening frame: same face, same hair, same skin tone, same build.';

  // A guided prompt from the user: what they want the creator to do on camera.
  const direction = String(casting?.direction || '').trim();

  return [
    `Selfie-style phone video: the person in the image makes a quick ad for ${product?.title || 'the product'} and talks straight into the camera, holding the product up at chest height.`,
    `${identity} No second person, nobody else from the reference photos, no phone, no phone case in frame, no mirror.`,
    `${energy ? `${energy} energy. ` : ''}${DELIVERY[casting?.energy] || ''}${voiceDirection(creator)} They speak naturally and unscripted, glancing at the product, subtle head movement, real blinks, small hand gestures, steady handheld framing, warm daylight.`,
    part && part.total > 1
      ? `This is part ${part.index} of ${part.total} of one continuous take: it carries on the same performance, same framing, same voice and energy as the part before it.`
      : '',
    direction ? `Stage direction to follow: ${direction}.` : '',
    'One continuous shot, no cuts, no camera moves, no on-screen text.',
    fixes?.length
      ? `An earlier take was rejected: ${fixes.join('; ')}. This take has to be free of all of that.`
      : '',
    line
      ? `They say: "${line}"`
      : 'They say nothing in this part: they hold the product up to the camera and react to it, no speech, no voice-over.',
  ]
    .filter(Boolean)
    .join(' ');
}

const PHASE = {
  still: { status: 'rendering_still', progress: 10, label: 'Building the ad photo', next: 'still_qa' },
  still_qa: { status: 'rendering_still', progress: 22, label: 'Reviewing the ad photo', next: 'creator' },
  creator: { status: 'rendering_creator', progress: 55, label: 'Performing the script', next: 'clip_qa' },
  clip_qa: { status: 'rendering_creator', progress: 68, label: 'Reviewing the take', next: 'broll' },
  broll: { status: 'rendering_broll', progress: 78, label: 'Rendering b-roll', next: 'assemble' },
  assemble: { status: 'assembling', progress: 92, label: 'Assembling the cut', next: 'done' },
};

// Drives one job as far as the tick's time budget allows. Every finished file
// is copied into Base44 storage immediately and its cost is added to the job.
export async function advanceRender({ client, db, job, script, creator, product, brand, casting, project, deadline }) {
  const render = job.render && typeof job.render === 'object' ? { ...job.render } : {};
  if (!render.step) render.step = job.image_url ? 'still_qa' : 'still';
  // Jobs started before the single-model pipeline may still sit on the old
  // voice step; they go straight to the performance.
  if (render.step === 'voice') render.step = 'creator';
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
      render.image_url = job.image_url;
      render.step = 'still_qa';
      return save('still_qa');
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
        setting: casting?.setting,
        fixes: render.qa?.still?.ok === false ? render.qa.still.issues || [] : [],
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
    render.step = 'still_qa';
    return save('still_qa');
  }

  // Review the photo before any video money is spent on it. A photo that fails
  // is rolled once more with the notes, then the job stops instead of animating
  // something unusable.
  if (render.step === 'still_qa') {
    const imageUrl = render.image_url || job.image_url || '';
    if (!imageUrl) {
      render.step = 'still';
      return save('still');
    }

    const state = render.qa?.still || {};
    if (state.ok && state.for === imageUrl) {
      render.step = 'creator';
      return save('creator');
    }

    const verdict = await checkStill({ client, imageUrl, product });

    if (verdict.ok) {
      render.qa = { ...(render.qa || {}), still: { ok: true, for: imageUrl, issues: [] } };
      render.step = 'creator';
      return save('creator');
    }

    const attempts = (Number(state.attempts) || 0) + 1;
    if (attempts >= 2) {
      throw new Error(`The ad photo failed review: ${verdict.issues.join('; ')}.`);
    }

    render.qa = {
      ...(render.qa || {}),
      still: { ok: false, attempts, issues: verdict.issues, for: imageUrl },
    };
    render.image_url = '';
    render.frame_url = '';
    job.image_url = '';
    await db.VideoJob.update(job.id, { image_url: '' }).catch(() => {});
    render.step = 'still';
    return save('still');
  }

  if (render.step === 'creator') {
    // A long ad is several 10s takes of the same performance, merged later.
    const lengths = clipLengths(targetSeconds(project));
    const clips = Array.isArray(render.creator_clips) ? [...render.creator_clips] : [];

    if (clips.length >= lengths.length) {
      render.creator_clip_url = clips[0];
      render.creator_seconds = lengths.reduce((sum, value) => sum + value, 0);
      render.step = 'clip_qa';
      return save('clip_qa');
    }

    const frame = render.frame_url || job.image_url || creator?.avatar_image || '';
    if (!frame) throw new Error('That ad has no photo to animate.');

    // One take for a short ad; the copy is split across takes for a long one.
    const index = clips.length;
    const seconds = lengths[index];
    const spoken = lengths.length > 1 ? scriptText(script) : fitLine(scriptText(script));
    const parts = splitLine(spoken, lengths);
    const line = parts[index] || (index === 0 ? `You have to try ${product?.title || 'this'}.` : '');

    // FLUX 3 Max animates the ad photo itself, so the face and the product come
    // out of the frame that already passed review, not out of reference images.
    const fixes = render.qa?.clip?.ok === false ? render.qa.clip.issues || [] : [];

    const input = {
      prompt: performancePrompt({
        creator,
        product,
        line,
        casting,
        fixes,
        part: { index: index + 1, total: lengths.length },
      }),
      image_url: frame,
      duration: seconds,
      aspect_ratio: MODELS.performance.aspect_ratio,
      resolution: MODELS.performance.resolution,
      generate_audio: true,
    };

    let clip;
    try {
      if (render.pending?.kind === `creator-${index}`) {
        clip = await falPoll(render.pending.request, budget());
      } else {
        render.performance_model = MODELS.performance.id;
        clip = await falRun(MODELS.performance.id, input, budget());
      }
    } catch (error) {
      // The backup model takes the same start frame, but wants the duration as
      // a string and knows nothing about aspect or resolution fields.
      render.performance_model = MODELS.performance.fallback.id;
      clip = await falRun(
        MODELS.performance.fallback.id,
        {
          prompt: input.prompt,
          image_url: input.image_url,
          duration: String(seconds),
          generate_audio: true,
        },
        budget()
      );
    }

    if (clip.pending) {
      render.pending = { kind: `creator-${index}`, request: clip.pending };
      return save('creator');
    }

    clips.push(await storeFile(client, clip.url, `${job.id}-creator-${index + 1}`));
    render.creator_clips = clips;
    render.creator_seconds = lengths.slice(0, clips.length).reduce((sum, value) => sum + value, 0);
    render.pending = null;
    spend(performanceCost(seconds, render.performance_model));
    if (clips.length < lengths.length) return save('creator');
    render.creator_clip_url = clips[0];
    render.step = 'clip_qa';
    return save('clip_qa');
  }

  // Review the finished take before it is assembled: the file has to carry
  // sound and stay vertical, and the first and last frame have to show the same
  // person with the same product as the photo we started from. One more take is
  // allowed, then the job stops rather than deliver a broken ad.
  if (render.step === 'clip_qa') {
    const clipUrl = render.creator_clip_url || '';
    if (!clipUrl) {
      render.step = 'creator';
      return save('creator');
    }

    const state = render.qa?.clip || {};
    if (state.ok && state.for === clipUrl) {
      render.step = 'broll';
      return save('broll');
    }

    const out = await inspectClip({
      client,
      videoUrl: clipUrl,
      stillUrl: render.frame_url || render.image_url || job.image_url || '',
      product,
      // A frame the user picked can carry its own headline, so text in the take
      // is deliberate rather than a defect to lose the render over.
      note:
        render.frame_source === 'image'
          ? 'Any on-screen text comes from the opening frame the user chose, so do not reject the take for text alone.'
          : '',
      request: render.pending?.kind === 'clip-check' ? render.pending.request : null,
      waitMs: budget(),
    });

    if (out.pending) {
      render.pending = { kind: 'clip-check', request: out.pending };
      return save('clip_qa');
    }

    render.pending = null;
    // The review reads the real length, so the finished ad reports it.
    if (out.duration > 0 && (render.creator_clips || []).length <= 1) {
      render.creator_seconds = Math.round(out.duration);
    }

    if (out.ok) {
      render.qa = { ...(render.qa || {}), clip: { ok: true, for: clipUrl, issues: [] } };
      render.step = 'broll';
      return save('broll');
    }

    const attempts = (Number(state.attempts) || 0) + 1;
    if (attempts >= 2) {
      throw new Error(`The take failed review: ${out.issues.join('; ')}.`);
    }

    render.qa = {
      ...(render.qa || {}),
      clip: { ok: false, attempts, issues: out.issues, for: clipUrl },
    };
    render.creator_clip_url = '';
    render.creator_clips = [];
    render.step = 'creator';
    return save('creator');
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
      try {
        clip =
          render.pending?.kind === `broll-${index}`
            ? await falPoll(render.pending.request, budget())
            : await falRun(MODELS.broll.turbo.id, { image_url: photo, prompt }, budget());
      } catch (error) {
        clip = await falRun(MODELS.broll.fallback.id, { image_url: photo, prompt }, budget());
      }
    } catch (error) {
      // B-roll is a bonus layer: the creator clip already carries the ad, so a
      // b-roll failure finishes the cut instead of failing the whole render.
      render.broll_urls = clips;
      render.broll_skipped = true;
      render.pending = null;
      render.step = 'assemble';
      return save('assemble');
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
  const creatorClips =
    Array.isArray(render.creator_clips) && render.creator_clips.length > 0
      ? render.creator_clips
      : [render.creator_clip_url].filter(Boolean);
  const firstScene = (Array.isArray(script?.scenes) ? script.scenes : [])[0];
  const order =
    firstScene?.type === 'broll' && broll.length > 0
      ? [broll[0], ...creatorClips, ...broll.slice(1)]
      : [...creatorClips, ...broll];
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

  const duration = (render.creator_seconds || MODELS.performance.seconds) + broll.length * MODELS.broll.seconds;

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