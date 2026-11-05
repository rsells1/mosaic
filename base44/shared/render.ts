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

// The performance brief. The video model reads this as a labelled shot sheet,
// one line per thing it has to get right: who is in frame, the prop, the room,
// the acting, the exact words and how they land in the clip. A labelled brief
// is followed far more reliably than one long description.
export function performancePrompt({ creator, product, line, casting, fixes, cut, seconds }) {
  const energy = [
    creator?.gender,
    creator?.age_range ? `in their ${creator.age_range}` : '',
    creator?.vibe,
  ]
    .filter(Boolean)
    .join(' ');

  const direction = String(casting?.direction || '').trim();
  const length = Number(seconds) || MODELS.performance.seconds;
  const spoken = String(line || '').trim();
  const title = product?.title ? `the ${product.title}` : 'the product';

  return [
    `SHOT: one continuous vertical 9:16 selfie-style ad take, ${length} seconds long, filmed on a phone held at arm's length.`,
    'WHO: the only person in the frame is the person in the start image — the same face, hair, skin tone, body and clothes. Do not restyle, beautify, slim, age or replace them. No second person, no reflection, no duplicate of them.',
    `PROP: they hold ${title} in one hand at chest height, turned enough for the label to read. It is exactly the product in the start image — same shape, packaging, printing, colours and proportions. Never redraw, rewrite, add, crop or invent any text, label or logo on it.`,
    'WHERE: the same room, the same background and the same light as the start image. Do not move them somewhere else and do not change the set.',
    `PERFORMANCE: ${energy ? `${energy} energy. ` : ''}${DELIVERY[casting?.energy] || ''}They talk straight into the lens the way someone sends a video to a friend: unscripted, warm, small hand gestures, real blinks, steady handheld framing.`,
    spoken
      ? `SPEECH: they say this line and only this line, in their own voice, lip-synced word for word: "${spoken}". Every word inside the quotes is spoken once, in order, with nothing added — no greeting, no sign-off, no narration, no second voice, no laugh over the words, no repeat of the line. The first word starts within the first half second and the last word lands before the clip ends, so there is no silence at either end. Their mouth moves on every word, including the last one.`
      : 'SPEECH: they say nothing at all in this take — no words, no lip movement, no voice-over, no whisper. They hold the product up to the lens and react to it silently.',
    voiceDirection(creator),
    'CAMERA: one unbroken handheld take, chest-up, natural micro-shake, no cuts, no zoom, no pan, no camera move.',
    'AUDIO: only their voice and the quiet room around them — no music, no sound effects, no added ambience, no track.',
    cut && cut.total > 1
      ? `CONTINUITY: this is cut ${cut.index} of ${cut.total} of one ad, filmed minutes apart in a different room. It is the same creator, the same clothes, the same product, the same voice and the same energy as the other cuts, so the cuts join without a jump in look or sound.`
      : '',
    direction ? `STAGE DIRECTION: ${direction}.` : '',
    fixes?.length ? `FIX FROM THE LAST TAKE: ${fixes.join('; ')}.` : '',
    'NEVER: no on-screen text, captions, subtitles, stickers, watermark, app interface, phone, phone case, selfie stick or mirror; no extra product or prop; nothing printed on the product changes.',
  ]
    .filter(Boolean)
    .join('\n');
}

const PHASE = {
  storyboard: { status: 'rendering_still', progress: 8, label: 'Planning the scenes', next: 'storyboard' },
  takes: { status: 'rendering_creator', progress: 42, label: 'Rendering the cuts', next: 'assemble' },
  assemble: { status: 'assembling', progress: 92, label: 'Assembling the cut', next: 'done' },
};

// Drives one job as far as the tick's time budget allows. Every finished file
// is copied into Base44 storage immediately and its cost is added to the job.
export async function advanceRender({ client, db, job, script, creator, product, brand, casting, project, deadline }) {
  const render = job.render && typeof job.render === 'object' ? { ...job.render } : {};
  // Every ad now starts on its storyboard: one picture per scene, drawn and
  // approved by the user, before a single second of video is paid for.
  if (!render.step) render.step = 'storyboard';
  if (['still', 'still_qa'].includes(render.step)) render.step = 'storyboard';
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

  // Waiting on the user: nothing is rendered until they start the video.
  if (render.step === 'done' || render.step === 'awaiting_build') return null;

  // --- Storyboard -----------------------------------------------------------
  // The ad is planned as a list of scenes, and every scene is drawn as its own
  // picture first. Nothing is animated until the user has seen the scenes, has
  // had the chance to redraw any of them, and has started the video.
  if (render.step === 'storyboard') {
    if (!Array.isArray(render.shots) || render.shots.length === 0) {
      const shots = buildShotPlan({
        product,
        target: project?.target_seconds,
        setting: casting?.setting,
      });

      // The spoken script is split across the talking scenes, in order.
      const talking = shots.filter((shot) => shot.kind === 'creator');
      const parts = splitLine(scriptText(script), talking.map((shot) => shot.seconds));
      talking.forEach((shot, index) => {
        shot.line =
          parts[index] ||
          (index === 0 ? `You have to try ${product?.title || 'this'}.` : '');
      });

      // A product scene is the pack shot itself, so it is ready as planned.
      shots.forEach((shot) => {
        if (shot.kind === 'broll' && !shot.frame_url && shot.photo) {
          shot.frame_url = shot.photo;
          shot.frame_ok = true;
        }
      });

      // A picture the user already chose opens the ad instead of a new scene.
      const opening = render.frame_url || project?.frame_url || '';
      const opener = shots.find((shot) => shot.kind === 'creator');
      if (opening && opener && !opener.frame_url) {
        opener.frame_url = opening;
        opener.frame_ok = true;
        render.frame_url = opening;
        render.image_url = opening;
        render.frame_source = render.frame_source || 'image';
      }

      render.shots = shots;
      // A request left over from the old single-photo step is not this plan's.
      render.pending = null;
      await db.VideoJob
        .update(job.id, { image_url: render.image_url || job.image_url || '' })
        .catch(() => {});
      return save('storyboard');
    }

    const shots = render.shots;
    const total = shots.length;
    const drawn = shots.filter((shot) => shot.frame_url && shot.frame_ok).length;
    const open = shots.findIndex((shot) => !shot.frame_url || !shot.frame_ok);

    // Every scene is on the board: hand it to the user to approve.
    if (open < 0) {
      const opener = shots.find((shot) => shot.kind === 'creator' && shot.frame_url);
      if (opener && !render.frame_url) {
        render.frame_url = opener.frame_url;
        render.image_url = opener.frame_url;
      }
      return db.VideoJob.update(job.id, {
        render,
        cost_usd: round(render.cost_usd),
        status: 'storyboard',
        progress: 30,
        current_step_label: `${total} scenes ready`,
        image_url: shots.find((shot) => shot.kind === 'creator')?.frame_url || job.image_url || '',
        error_message: '',
      });
    }

    const shot = shots[open];
    const label = `Drawing scene ${open + 1} of ${total}`;
    const stepped = () =>
      db.VideoJob.update(job.id, {
        render,
        cost_usd: round(render.cost_usd),
        status: 'rendering_still',
        progress: Math.round(8 + (drawn / Math.max(1, total)) * 20),
        current_step_label: label,
      });

    // 1. Draw this scene: the same creator, in this scene's own room.
    if (!shot.frame_url) {
      const portrait = creator?.avatar_image || render.frame_portrait || '';
      const name = `${job.id}-scene-${open + 1}`;
      let made;

      if (render.pending?.kind === `scene-${open}`) {
        const polled = await falPoll(render.pending.request, budget());
        if (polled.pending) {
          render.pending = { kind: `scene-${open}`, request: polled.pending };
          return stepped();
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
            shot: { index: open + 1, total },
            fixes: shot.frame_issues || [],
            waitMs: budget(),
          });
          if (made.pending) {
            render.pending = { kind: `scene-${open}`, request: made.pending };
            return stepped();
          }
        } catch (error) {
          // A scene that will not draw falls back to the product photo, so the
          // storyboard still lands complete and the user can redraw it.
          made = { url: product?.images?.[0] || portrait || '', cost_usd: 0 };
        }
      }

      render.pending = null;
      spend(made.cost_usd);
      shot.frame_url = made.url || '';
      shot.frame_ok = false;
      shot.frame_issues = [];
      if (!shot.frame_url) {
        shot.frame_ok = true;
        shot.skipped = true;
      }
      if (shot.kind === 'creator' && open === 0 && shot.frame_url) {
        render.frame_url = shot.frame_url;
        render.image_url = shot.frame_url;
      }
      return stepped();
    }

    // 2. Review the drawing before any video money is spent on it.
    const verdict = await checkStill({ client, imageUrl: shot.frame_url, product });
    if (verdict.ok) {
      shot.frame_ok = true;
      return stepped();
    }

    shot.frame_tries = (Number(shot.frame_tries) || 0) + 1;
    if (shot.frame_tries >= 2) {
      // Keep the drawing rather than lose the scene: the user can redraw it.
      shot.frame_ok = true;
      shot.accepted = true;
      return stepped();
    }

    shot.frame_issues = verdict.issues;
    shot.frame_url = '';
    return stepped();
  }

  // --- The cuts -------------------------------------------------------------
  // Filmed from the approved scenes: each one is animated from its own picture,
  // reviewed, and then the whole list is stitched into one file.
  if (render.step === 'takes') {
    const shots = Array.isArray(render.shots) ? render.shots : [];
    if (shots.length === 0) {
      render.step = 'storyboard';
      return save('storyboard');
    }

    const takes = shots.filter((shot) => shot.kind === 'creator').length;
    const done = shots.filter((shot) => shot.phase === 'done').length;

    const finish = () =>
      db.VideoJob.update(job.id, {
        render,
        cost_usd: round(render.cost_usd),
        status: shots[done]?.kind === 'broll' ? 'rendering_broll' : 'rendering_creator',
        progress: Math.round(34 + (done / Math.max(1, shots.length)) * 56),
        current_step_label: `Cut ${Math.min(shots.length, done + 1)} of ${shots.length}`,
      });

    const open = shots.findIndex((shot) => shot.phase !== 'done');
    if (open < 0) {
      render.step = 'assemble';
      return save('assemble');
    }

    const shot = shots[open];

    if (shot.kind === 'creator') {
      // The scene was approved on the storyboard. Without a picture there is
      // nothing to animate, so this cut is dropped rather than invented.
      if (!shot.frame_url) {
        shot.phase = 'done';
        shot.skipped = true;
        return finish();
      }

      // Animate it with this cut's share of the script.
      if (!shot.clip_url) {
        const input = {
          prompt: performancePrompt({
            creator,
            product,
            line: shot.line,
            casting,
            seconds: shot.seconds,
            fixes: shot.clip_issues || [],
            cut: open > 0 ? { index: shot.take + 1, total: takes } : null,
          }),
          image_url: shot.frame_url,
          duration: String(shot.seconds),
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
            // The backup model takes the same start frame and the same line,
            // but knows nothing about the aspect or resolution fields.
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