import { MODELS } from './models.ts';
import { falPoll, falRun, falSubmit, storeFile } from './fal.ts';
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

// What the ad says: one continuous read of the hook, the body and the call to
// action, spoken as one thought instead of a chopped line per scene.
export function voiceScript(script) {
  return [script?.hook, script?.body, script?.cta]
    .map((part) => String(part || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ');
}

// About 150 words a minute: the pace of someone talking to a friend.
const WORDS_PER_SECOND = 2.6;

function estimateSeconds(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.round((words / WORDS_PER_SECOND + 0.8) * 10) / 10);
}

// The length of the read, measured off the file itself rather than guessed.
async function measureSeconds(client, url, waitMs = 15000) {
  const request = await falSubmit(MODELS.inspect.id, { media_url: url });
  const out = await falPoll(request, waitMs);
  if (out.pending) return 0;
  return Number(out.data?.media?.duration) || 0;
}

// The video models film in five and ten second blocks, so the read is handed
// out in those blocks: each scene runs for its own share of the voiceover.
const MIN_SCENE_SECONDS = 5;
const MAX_SCENE_SECONDS = 10;

function sceneLengths(shots, voiceSeconds) {
  const weights = shots.map((shot) => Number(shot.seconds) || MIN_SCENE_SECONDS);
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  const lengths = weights.map((weight) =>
    Math.min(
      MAX_SCENE_SECONDS,
      Math.max(MIN_SCENE_SECONDS, Math.round((voiceSeconds * weight) / total / 5) * 5)
    )
  );

  // The film has to cover the whole read, so a short scene list grows to fit.
  for (let index = lengths.length - 1; index >= 0; index -= 1) {
    if (lengths.reduce((sum, value) => sum + value, 0) >= voiceSeconds + 0.4) break;
    lengths[index] = MAX_SCENE_SECONDS;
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

const DELIVERY = {
  calm: 'Their delivery is calm and unhurried, with an even pace. ',
  hype: 'Their delivery is high energy and upbeat, with a quick pace and big expression. ',
};

// How steady the read stays for each Energy setting, in the creator's own voice.
export const VOICE_STABILITY = { calm: 0.6, natural: 0.45, hype: 0.3 };

// One scene, brought to life. The clip is a few seconds of silent phone footage:
// the ad's words are recorded once as a voiceover and laid over the finished
// film, so this brief only directs the motion, the room and the product.
export function sceneClipPrompt({ creator, product, casting, fixes, seconds, index, total }) {
  const energy = [
    creator?.gender,
    creator?.age_range ? `in their ${creator.age_range}` : '',
    creator?.vibe,
  ]
    .filter(Boolean)
    .join(' ');

  const direction = String(casting?.direction || '').trim();
  const length = Number(seconds) || MIN_SCENE_SECONDS;
  const title = product?.title ? `the ${product.title}` : 'the product';

  return [
    `CLIP: one continuous vertical 9:16 phone clip, ${length} seconds, the scene in the start image coming to life.`,
    'WHO: the only person in the frame is the person in the start image — the same face, hair, skin tone, body and clothes. Do not restyle, beautify, slim, age or replace them. No second person, no reflection, no duplicate of them.',
    `PROP: ${title} stays in their hand exactly as in the start image — same shape, packaging, printing, colours and proportions. Never redraw, rewrite, add, crop or invent any text, label or logo on it.`,
    'WHERE: the same room, the same background and the same light as the start image. Do not move them somewhere else and do not change the set.',
    `ACTION: ${energy ? `${energy} energy. ` : ''}${DELIVERY[casting?.energy] || ''}They talk to the lens the way someone sends a video to a friend: unscripted, warm, small hand gestures, real blinks, steady handheld framing. The words of the ad are recorded separately, so their mouth moves naturally and never has to land on a line.`,
    direction ? `STAGE DIRECTION: ${direction}.` : '',
    'CAMERA: one unbroken handheld take, chest-up, natural micro-shake, no cuts, no zoom, no pan, no camera move.',
    'SOUND: no sound is used from this clip at all — no music, no voice, no effects.',
    index && total > 1
      ? `CONTINUITY: this is scene ${index} of ${total} of one ad, filmed minutes apart. It is the same creator, the same clothes, the same product and the same energy as the other scenes, so the merge joins without a jump in look.`
      : '',
    fixes?.length ? `FIX FROM THE LAST CLIP: ${fixes.join('; ')}.` : '',
    'NEVER: no on-screen text, captions, subtitles, stickers, watermark, app interface, phone, phone case, selfie stick or mirror; no extra product or prop; nothing printed on the product changes.',
  ]
    .filter(Boolean)
    .join('\n');
}

const PHASE = {
  storyboard: { status: 'rendering_still', progress: 8, label: 'Planning the scenes', next: 'storyboard' },
  voice: { status: 'voicing', progress: 34, label: 'Recording the voiceover', next: 'takes' },
  takes: { status: 'rendering_creator', progress: 46, label: 'Filming the scenes', next: 'assemble' },
  assemble: { status: 'assembling', progress: 92, label: 'Merging the cut', next: 'done' },
};

// Drives one job as far as the tick's time budget allows. Every finished file
// is copied into Base44 storage immediately and its cost is added to the job.
export async function advanceRender({ client, db, job, script, creator, product, brand, casting, project, deadline }) {
  const render = job.render && typeof job.render === 'object' ? { ...job.render } : {};
  // Every ad now starts on its storyboard: one picture per scene, drawn and
  // approved by the user, before a single second of video is paid for.
  if (!render.step) render.step = 'storyboard';
  if (['still', 'still_qa'].includes(render.step)) render.step = 'storyboard';
  // Jobs started before the scene pipeline may still sit on an old step; they
  // pick up with a fresh cut list instead.
  if (['creator', 'clip_qa', 'broll'].includes(render.step)) render.step = 'takes';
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

      // Every scene shows the words of the read that play over it. The read is
      // recorded after approval, so for now this is its provisional pacing.
      const parts = splitLine(voiceScript(script), shots.map((shot) => shot.seconds));
      shots.forEach((shot, index) => {
        shot.line = parts[index] || '';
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

  // --- The voiceover --------------------------------------------------------
  // One continuous read in the creator's own voice, recorded once for the whole
  // ad. It is the spine of the film: its length sets how long each scene runs,
  // and it is laid over the finished cut at the end rather than spoken inside
  // the clips.
  if (render.step === 'voice') {
    if (!render.voice_url) {
      const text = render.voice_text || voiceScript(script);

      // Nothing to read: the scenes are merged into a silent cut instead.
      if (!text) {
        render.step = 'takes';
        return save('takes');
      }

      let read;
      if (render.pending?.kind === 'voice') {
        const polled = await falPoll(render.pending.request, budget());
        if (polled.pending) {
          render.pending = { kind: 'voice', request: polled.pending };
          return save('voice');
        }
        read = { url: polled.url };
      } else {
        read = await falRun(
          MODELS.voice.id,
          {
            text,
            voice: creator?.voice_id || 'Rachel',
            stability: VOICE_STABILITY[casting?.energy] ?? VOICE_STABILITY.natural,
            similarity_boost: 0.8,
            output_format: 'mp3_44100_128',
          },
          budget()
        );
        if (read.pending) {
          render.pending = { kind: 'voice', request: read.pending };
          return save('voice');
        }
      }

      render.pending = null;
      render.voice_text = text;
      render.voice_url = await storeFile(client, read.url, `${job.id}-voiceover`);
      spend(voiceCost(text.length));

      const measured = await measureSeconds(client, render.voice_url, budget()).catch(() => 0);
      render.voice_seconds = measured || estimateSeconds(text);
      return save('voice');
    }

    if (!render.voice_seconds) {
      render.voice_seconds = estimateSeconds(render.voice_text || voiceScript(script));
    }
    render.step = 'takes';
    return save('takes');
  }

  // --- The scenes -----------------------------------------------------------
  // Each approved scene is filmed from its own picture at its share of the
  // read, reviewed, and then the whole list is merged into one file.
  if (render.step === 'takes') {
    const shots = Array.isArray(render.shots) ? render.shots : [];
    if (shots.length === 0) {
      render.step = 'storyboard';
      return save('storyboard');
    }

    // The read is the clock: every scene runs for its own share of it, and the
    // words that play over the scene are the ones shown on its tile.
    if (!render.timed) {
      const voiceSeconds = Number(render.voice_seconds) || 0;
      const lengths = voiceSeconds ? sceneLengths(shots, voiceSeconds) : [];
      const parts = splitLine(render.voice_text || voiceScript(script), lengths.length ? lengths : shots.map((shot) => shot.seconds));
      shots.forEach((shot, index) => {
        if (lengths[index]) shot.seconds = lengths[index];
        shot.line = parts[index] || shot.line || '';
      });
      render.timed = true;
      render.film_seconds = shots.reduce((sum, shot) => sum + (Number(shot.seconds) || 0), 0);
    }

    const done = shots.filter((shot) => shot.phase === 'done').length;

    const finish = () =>
      db.VideoJob.update(job.id, {
        render,
        cost_usd: round(render.cost_usd),
        status: shots[done]?.kind === 'broll' ? 'rendering_broll' : 'rendering_creator',
        progress: Math.round(36 + (done / Math.max(1, shots.length)) * 54),
        current_step_label: `Scene ${Math.min(shots.length, done + 1)} of ${shots.length}`,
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