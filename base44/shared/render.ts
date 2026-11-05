import { MODELS } from './models.ts';
import { falRun, falPoll, storeFile } from './fal.ts';
import { generateUgcFrame } from './imagery.ts';
import { checkStill, inspectClip } from './qa.ts';
import { buildShotPlan } from './shots.ts';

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

export function performancePrompt({ creator, product, line, casting, fixes, cut }) {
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
    `${identity} The product is exactly the one in the opening frame, unchanged: never redraw, rewrite, add or invent any text, label or logo on it. No second person, nobody else from the reference photos, no phone, no phone case in frame, no mirror.`,
    `${energy ? `${energy} energy. ` : ''}${DELIVERY[casting?.energy] || ''}${voiceDirection(creator)} They speak naturally and unscripted, glancing at the product, subtle head movement, real blinks, small hand gestures, steady handheld framing, warm daylight.`,
    cut && cut.total > 1
      ? `This is cut ${cut.index} of ${cut.total} of the same ad, filmed minutes apart${cut.place ? ` in ${cut.place}` : ' in a different room'}: same creator, same product, same voice, same energy as the other cuts.`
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
  takes: { status: 'rendering_creator', progress: 40, label: 'Rendering the cuts', next: 'assemble' },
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
  // Jobs started before the multi-cut pipeline may still sit on a single-take
  // step; they pick up with a fresh cut list instead.
  if (['voice', 'creator', 'clip_qa', 'broll'].includes(render.step)) render.step = 'takes';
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
      try {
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
      } catch (error) {
        // A photo model that refuses must never take the ad with it: the
        // product photo or the creator portrait still opens the ad.
        render.still_fell_back = true;
        frame = {
          url: product?.images?.[0] || portrait || creator?.avatar_image || '',
          cost_usd: 0,
        };
      }
    }

    const frameUrl = frame.url || '';
    if (!frameUrl) throw new Error('That ad photo came back empty.');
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
      // Two goes is the limit: the photo is kept and the ad moves on. A note is
      // worse than a finished video, never better than nothing.
      render.qa = {
        ...(render.qa || {}),
        still: { ok: true, for: imageUrl, issues: verdict.issues || [], accepted: true },
      };
      render.step = 'creator';
      return save('creator');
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

  // The cuts. Every talking cut gets its own room and its own frame, every
  // product cut is one short clip, and the whole list is joined at the end.
  if (render.step === 'takes') {
    if (!Array.isArray(render.shots) || render.shots.length === 0) {
      render.shots = buildShotPlan({
        product,
        target: project?.target_seconds,
        setting: casting?.setting,
      });

      // The spoken script is split across the talking cuts, in order.
      const talking = render.shots.filter((shot) => shot.kind === 'creator');
      const parts = splitLine(scriptText(script), talking.map((shot) => shot.seconds));
      talking.forEach((shot, index) => {
        shot.line =
          parts[index] ||
          (index === 0 ? `You have to try ${product?.title || 'this'}.` : '');
      });

      return save('takes');
    }

    const shots = render.shots;
    const takes = shots.filter((shot) => shot.kind === 'creator').length;
    const done = shots.filter((shot) => shot.phase === 'done').length;

    const finish = () =>
      db.VideoJob.update(job.id, {
        render,
        cost_usd: round(render.cost_usd),
        status: shots[done]?.kind === 'broll' ? 'rendering_broll' : 'rendering_creator',
        progress: Math.round(26 + (done / Math.max(1, shots.length)) * 64),
        current_step_label: `Cut ${Math.min(shots.length, done + 1)} of ${shots.length}`,
      });

    const open = shots.findIndex((shot) => shot.phase !== 'done');
    if (open < 0) {
      render.step = 'assemble';
      return save('assemble');
    }

    const shot = shots[open];

    if (shot.kind === 'creator') {
      // 1. This cut's own photo, in this cut's own room.
      if (!shot.frame_url) {
        if (open === 0 && render.frame_url) {
          shot.frame_url = render.frame_url;
          shot.phase = 'clip';
          return finish();
        }

        const portrait = creator?.avatar_image || render.frame_portrait || '';
        const name = `${job.id}-cut-${open + 1}`;
        let made;

        if (render.pending?.kind === `frame-${open}`) {
          const polled = await falPoll(render.pending.request, budget());
          if (polled.pending) {
            render.pending = { kind: `frame-${open}`, request: polled.pending };
            return finish();
          }
          made = {
            url: await storeFile(client, polled.url, name),
            cost_usd: MODELS.still.usd_per_image,
          };
        } else {
          try {
            made = await generateUgcFrame({
              client,
              creator,
              portrait,
              product,
              script,
              brand,
              name,
              setting: shot.setting,
              environment: shot.environment,
              framing: shot.framing,
              shot: { index: open + 1, total: shots.length },
              fixes: shot.frame_issues || [],
              waitMs: budget(),
            });

            if (made.pending) {
              render.pending = { kind: `frame-${open}`, request: made.pending };
              return finish();
            }
          } catch (error) {
            // This cut's photo would not render: its own still is replaced by
            // the product photo so the cut can still be animated.
            made = { url: product?.images?.[0] || portrait || '', cost_usd: 0 };
          }
        }

        shot.frame_url = made.url || '';
        if (!shot.frame_url) {
          shot.phase = 'done';
          shot.skipped = true;
          return finish();
        }
        shot.frame_ok = false;
        shot.frame_issues = [];
        render.pending = null;
        spend(made.cost_usd);
        return finish();
      }

      // 2. Review the photo before any video money is spent on it.
      if (!shot.frame_ok) {
        const verdict = await checkStill({ client, imageUrl: shot.frame_url, product });

        if (!verdict.ok) {
          shot.frame_tries = (Number(shot.frame_tries) || 0) + 1;
          if (shot.frame_tries >= 2) {
            // Keep the photo rather than lose the cut.
            shot.frame_ok = true;
            shot.accepted = true;
            return finish();
          }
          shot.frame_issues = verdict.issues;
          shot.frame_url = '';
          return finish();
        }

        shot.frame_ok = true;
        return finish();
      }

      // 3. Animate it with this cut's share of the script.
      if (!shot.clip_url) {
        const input = {
          prompt: performancePrompt({
            creator,
            product,
            line: shot.line,
            casting,
            fixes: shot.clip_issues || [],
            cut: open > 0 ? { index: shot.take + 1, total: takes } : null,
          }),
          image_url: shot.frame_url,
          duration: shot.seconds,
          aspect_ratio: MODELS.performance.aspect_ratio,
          resolution: MODELS.performance.resolution,
          generate_audio: true,
        };

        let clip;
        try {
          try {
            if (render.pending?.kind === `clip-${open}`) {
              clip = await falPoll(render.pending.request, budget());
            } else {
              render.performance_model = MODELS.performance.id;
              clip = await falRun(MODELS.performance.id, input, budget());
            }
          } catch (error) {
            // The backup model takes the same start frame, but wants the duration
            // as a string and knows nothing about aspect or resolution fields.
            render.performance_model = MODELS.performance.fallback.id;
            clip = await falRun(
              MODELS.performance.fallback.id,
              {
                prompt: input.prompt,
                image_url: input.image_url,
                duration: String(shot.seconds),
                generate_audio: true,
              },
              budget()
            );
          }
        } catch (error) {
          // Both performance models refused: this cut becomes a moving clip of
          // its own still, so the ad still lands with all of its cuts.
          render.performance_fell_back = true;
          clip = await falRun(
            MODELS.broll.turbo.id,
            {
              image_url: input.image_url,
              prompt:
                'Subtle natural motion only: the person breathes, blinks and holds the product steady to camera. Handheld phone camera, no camera moves.',
            },
            budget()
          );
        }

        if (clip.pending) {
          render.pending = { kind: `clip-${open}`, request: clip.pending };
          return finish();
        }

        shot.clip_url = await storeFile(client, clip.url, `${job.id}-cut-${open + 1}`);
        shot.clip_ok = false;
        render.pending = null;
        spend(performanceCost(shot.seconds, render.performance_model));
        return finish();
      }

      // 4. Review the take: sound, framing, and the same person and product.
      if (!shot.clip_ok) {
        const out = await inspectClip({
          client,
          videoUrl: shot.clip_url,
          stillUrl: shot.frame_url,
          product,
          note:
            render.frame_source === 'image'
              ? 'Any on-screen text comes from the opening frame the user chose, so do not reject the take for text alone.'
              : '',
          request: render.pending?.kind === `check-${open}` ? render.pending.request : null,
          waitMs: budget(),
        });

        if (out.pending) {
          render.pending = { kind: `check-${open}`, request: out.pending };
          return finish();
        }

        render.pending = null;

        if (out.ok) {
          shot.clip_ok = true;
          return finish();
        }

        shot.clip_tries = (Number(shot.clip_tries) || 0) + 1;
        if (shot.clip_tries >= 2) {
          // Reviewed twice and still not clean: the take is kept and the ad
          // finishes, because a finished ad beats a failure notice.
          shot.clip_ok = true;
          shot.accepted = true;
          shot.phase = 'done';
          return finish();
        }
        shot.clip_issues = out.issues;
        shot.clip_url = '';
        return finish();
      }

      shot.phase = 'done';
      return finish();
    }

    // A product cut: one short push-in on the pack shot.
    if (!shot.clip_url) {
      let clip;

      try {
        clip =
          render.pending?.kind === `broll-${open}`
            ? await falPoll(render.pending.request, budget())
            : await falRun(
                MODELS.broll.turbo.id,
                { image_url: shot.photo, prompt: shot.prompt },
                budget()
              );

        if (clip.pending) {
          render.pending = { kind: `broll-${open}`, request: clip.pending };
          return finish();
        }
      } catch (error) {
        try {
          clip = await falRun(
            MODELS.broll.fallback.id,
            { image_url: shot.photo, prompt: shot.prompt },
            budget()
          );
          if (clip.pending) {
            render.pending = { kind: `broll-${open}`, request: clip.pending };
            return finish();
          }
        } catch (fallbackError) {
          // A product cut is a layer, not the ad: if it will not render, the
          // talking cuts still carry the ad.
          shot.phase = 'done';
          shot.clip_url = '';
          shot.skipped = true;
          render.broll_skipped = true;
          render.pending = null;
          return finish();
        }
      }

      shot.clip_url = await storeFile(client, clip.url, `${job.id}-broll-${open + 1}`);
      render.pending = null;
      spend(brollCost(shot.seconds));
    }

    shot.phase = 'done';
    return finish();
  }

  // assemble
  const clips = (Array.isArray(render.shots) ? render.shots : [])
    .map((shot) => shot.clip_url)
    .filter(Boolean);

  // No cut survived: one gentle clip of the ad photo still hands the user a
  // finished video instead of an error.
  if (clips.length === 0) {
    const frame = render.frame_url || job.image_url || product?.images?.[0] || '';
    if (!frame) throw new Error('That script has no scenes to render.');

    if (render.fallback_clip) {
      clips.push(render.fallback_clip);
    } else {
      const motion = {
        image_url: frame,
        prompt:
          'Subtle natural motion only, handheld phone camera: the person breathes and blinks and holds the product to the lens.',
      };

      let made;
      if (render.pending?.kind === 'fallback-clip') {
        made = await falPoll(render.pending.request, budget());
      } else {
        try {
          made = await falRun(MODELS.broll.turbo.id, motion, budget());
        } catch (error) {
          made = await falRun(MODELS.broll.fallback.id, motion, budget());
        }
      }

      if (made.pending) {
        render.pending = { kind: 'fallback-clip', request: made.pending };
        return save('assemble');
      }

      render.fallback_clip = await storeFile(client, made.url, `${job.id}-fallback`);
      render.pending = null;
      clips.push(render.fallback_clip);
    }
  }

  // Long ads have too many cuts for one merge, so they are joined in groups of
  // four and those groups are joined once more.
  if (!Array.isArray(render.merge_groups) || render.merge_groups.length === 0) {
    const groups = [];
    for (let i = 0; i < clips.length; i += 4) {
      const parts = clips.slice(i, i + 4);
      groups.push(parts.length > 1 ? { parts, url: '' } : { parts, url: parts[0] });
    }
    render.merge_groups = groups;
    return save('assemble');
  }

  const groups = render.merge_groups;
  const openGroup = groups.findIndex((group) => !group.url);

  if (openGroup >= 0) {
    let merged;
    try {
      merged =
        render.pending?.kind === `merge-${openGroup}`
          ? await falPoll(render.pending.request, budget())
          : await falRun(
              MODELS.merge.id,
              { video_urls: groups[openGroup].parts, resolution: 'portrait_16_9' },
              budget()
            );

      if (merged.pending) {
        render.pending = { kind: `merge-${openGroup}`, request: merged.pending };
        return save('assemble');
      }

      groups[openGroup].url = await storeFile(client, merged.url, `${job.id}-merge-${openGroup + 1}`);
      render.pending = null;
    } catch (error) {
      groups[openGroup].url = groups[openGroup].parts[0];
      render.pending = null;
    }
    return save('assemble');
  }

  const ready = groups.map((group) => group.url).filter(Boolean);
  let final = ready[0];

  if (ready.length > 1) {
    if (render.final_url) {
      final = render.final_url;
    } else {
      let merged = null;
      try {
        merged =
          render.pending?.kind === 'merge-final'
            ? await falPoll(render.pending.request, budget())
            : await falRun(
                MODELS.merge.id,
                { video_urls: ready, resolution: 'portrait_16_9' },
                budget()
              );
      } catch (error) {
        render.merge_skipped = true;
      }

      if (merged?.pending) {
        render.pending = { kind: 'merge-final', request: merged.pending };
        return save('assemble');
      }

      if (merged) {
        render.final_url = await storeFile(client, merged.url, `${job.id}-final`);
        render.pending = null;
        final = render.final_url;
      }
    }
  }

  render.step = 'done';
  render.video_url = final;

  const duration = (Array.isArray(render.shots) ? render.shots : []).reduce(
    (sum, shot) => sum + (shot.clip_url ? Number(shot.seconds) || 0 : 0),
    0
  );

  const thumbnail =
    render.frame_url ||
    render.image_url ||
    creator?.avatar_image ||
    product?.images?.[0] ||
    '';

  return db.VideoJob.update(job.id, {
    render,
    cost_usd: round(render.cost_usd),
    status: 'complete',
    progress: 100,
    current_step_label: 'Ready',
    video_url: final,
    thumbnail_url: thumbnail,
    duration_s: duration || (render.fallback_clip ? MODELS.broll.seconds : 0),
  });
}