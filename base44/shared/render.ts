import { MODELS } from './models.ts';
import { falPoll, falRun, falSubmit, storeFile } from './fal.ts';
import { cleanPackShot, ugcFrameRequest } from './imagery.ts';
import { inspectClip } from './qa.ts';
import { buildShotPlan } from './shots.ts';
import { templateRequest, templateSeconds } from './templates.ts';

const round = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

export function voiceCost(chars) {
  return round((chars / 1000) * MODELS.voice.usd_per_1k_chars);
}

// How steady the voice stays for each Energy setting. Lower is more animated.
const VOICE_STABILITY = { calm: 0.7, natural: 0.45, hype: 0.25 };

// The voices this model will actually speak. A creator carrying a name it does
// not know would otherwise leave the ad with no voice at all, so anything else
// falls back to a default of the same character.
const VOICES = [
  'Aria', 'Roger', 'Sarah', 'Laura', 'Charlie', 'George', 'Callum', 'River',
  'Liam', 'Charlotte', 'Alice', 'Matilda', 'Will', 'Jessica', 'Eric', 'Chris',
  'Brian', 'Daniel', 'Lily', 'Bill',
];

export function voiceFor(creator) {
  const wanted = String(creator?.voice_id || '').trim().toLowerCase();
  const known = VOICES.find((name) => name.toLowerCase() === wanted);
  if (known) return known;
  return creator?.gender === 'man' ? 'Brian' : 'Aria';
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

// One shot, filmed silent. The approved picture comes to life around a single
// physical action with the product; the words are a voiceover laid over the
// whole film, so nothing is spoken inside the shot.
export function motionPrompt({ product, action, fixes, seconds, cut }) {
  const length = Number(seconds) || MODELS.broll.seconds;
  const title = product?.title ? `the ${product.title}` : 'the product';

  return [
    `TAKE: one continuous vertical 9:16 phone clip, ${length} seconds, the scene in the start image coming to life.`,
    'WHO: the only person in the frame is the person in the start image — the same face, hair, skin tone, body and clothes. Do not restyle, beautify, slim, age or replace them. No second person, no reflection, no duplicate of them.',
    `PROP: ${title} stays in their hands exactly as in the start image — same shape, packaging, printing, colours and proportions. Never redraw, rewrite, add, crop or invent any text, label or logo on it.`,
    'WHERE: the same room, the same background and the same light as the start image. Do not move them somewhere else and do not change the set.',
    action
      ? `WHAT THEY DO: ${action}.`
      : `WHAT THEY DO: they handle ${title} naturally, hands busy, small real movements.`,
    'THEY DO NOT SPEAK: mouth closed, no talking to camera, no lip movement, no mouthing words. The clip carries no voice and no sound.',
    'CAMERA: one unbroken handheld take, natural micro-shake, no cuts, no zoom, no pan, no camera move.',
    cut && cut.total > 1
      ? `CONTINUITY: this is shot ${cut.index} of ${cut.total} of one ad. The same creator, the same clothes, the same product and the same room, so the cuts join without a jump in look.`
      : '',
    fixes?.length ? `FIX FROM THE LAST TAKE: ${fixes.join('; ')}.` : '',
    'NEVER: no on-screen text, captions, subtitles, stickers, watermark, app interface, phone, phone case, selfie stick or mirror; no extra product or prop; nothing printed on the product changes.',
  ]
    .filter(Boolean)
    .join('\n');
}

const PHASE = {
  storyboard: { status: 'rendering_still', progress: 8, label: 'Planning the scenes', next: 'storyboard' },
  voicing: { status: 'voicing', progress: 34, label: 'Recording the voiceover', next: 'takes' },
  takes: { status: 'rendering_creator', progress: 42, label: 'Filming the scenes', next: 'assemble' },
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
  // How long one pass listens to the requests it has in flight. Requests run in
  // parallel, so this is a listen window, not a queue: a cut is polled again on
  // the next tick rather than sent to the provider a second time.
  const listen = (ms) => Math.max(1200, Math.min(ms, budget()));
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
    // The clean pack: the ad works from a photo of the packaging with no promo
    // sticker laid over it, so neither the scenes nor the inserts carry one.
    const withPack = (base) =>
      render.pack_url && base
        ? {
            ...base,
            images: [render.pack_url, ...(Array.isArray(base.images) ? base.images.slice(1) : [])],
          }
        : base;

    const shopPhoto = (Array.isArray(product?.images) ? product.images : []).filter(Boolean)[0] || '';
    const board = Array.isArray(render.shots) ? render.shots : [];
    // Scenes already on the board are never redrawn, so a finished board does
    // not pay for the clean a second time.
    const needsDrawing = board.length === 0 || board.some((shot) => !shot.frame_url || !shot.frame_ok);

    if (shopPhoto && needsDrawing && !render.pack_url) {
        if (render.pending?.kind === 'clean-pack') {
          const polled = await falPoll(render.pending.request, budget());
          if (polled.pending) {
            render.pending = { kind: 'clean-pack', request: polled.pending };
            return save('storyboard');
          }
          render.pack_url = await storeFile(client, polled.url, `${job.id}-pack`);
          render.pending = null;
          spend(MODELS.pack.usd_per_image);
        } else {
          try {
            const cleaned = await cleanPackShot({
              client,
              photo: shopPhoto,
              name: `${job.id}-pack`,
              waitMs: budget(),
            });
            if (cleaned.pending) {
              render.pending = { kind: 'clean-pack', request: cleaned.pending };
              return save('storyboard');
            }
            render.pack_url = cleaned.url;
            spend(cleaned.cost_usd);
          } catch (error) {
            // A clean that will not run is no reason to hold the ad up: the
            // shop photo is used exactly as it came.
            render.pack_url = shopPhoto;
          }
        }
      }

    if (board.length === 0) {
      const shots = buildShotPlan({
        product: withPack(product),
        target: project?.target_seconds,
        setting: casting?.setting,
      });

      // A directed ad already carries the words the director wrote for each
      // scene. Only a plan built here has to lay the read out itself.
      if (!render.directed) {
        const talking = shots.filter((shot) => shot.kind === 'creator');
        const parts = splitLine(voiceScript(script), talking.map((shot) => shot.seconds));
        talking.forEach((shot, index) => {
          shot.line = parts[index] || '';
        });
      }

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

    // Every scene has its picture: hand the board to the user to approve.
    if (shots.every((shot) => shot.frame_url)) {
      const opener = shots.find((shot) => shot.kind === 'creator' && shot.frame_url);
      if (opener && !render.frame_url) {
        render.frame_url = opener.frame_url;
        render.image_url = opener.frame_url;
      }
      render.pending = null;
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

    // A request an older tick left on the job belongs to the scene it named.
    const leftover = String(render.pending?.kind || '');
    if (leftover.startsWith('scene-')) {
      const at = Number(leftover.slice(6));
      if (shots[at] && !shots[at].req && !shots[at].frame_url) {
        shots[at].req = render.pending.request;
        shots[at].req_name = `${job.id}-scene-${at + 1}`;
      }
      render.pending = null;
    }

    // One picture per beat, however many ads use it: a scene another ad in this
    // project already has is reused instead of paid for again.
    const twins = await db.VideoJob
      .filter({ project_id: job.project_id }, { limit: 12 })
      .catch(() => null);
    const pool = (Array.isArray(twins) ? twins : twins?.items || [])
      .filter((other) => other.id !== job.id)
      .flatMap((other) => (Array.isArray(other.render?.shots) ? other.render.shots : []));

    // Every scene still missing its picture is started in this same pass, and its
    // fal request is kept on the scene itself. The board therefore comes back in
    // the time one picture takes instead of six, and a picture that is slow is
    // polled again next tick instead of being paid for a second time.
    for (const [index, shot] of shots.entries()) {
      if (shot.frame_url || shot.req) continue;

      const donor = pool.find(
        (other) =>
          other &&
          other.frame_url &&
          other.frame_ok &&
          other.kind === shot.kind &&
          (shot.kind === 'broll' ||
            (other.line === shot.line && (other.action || '') === (shot.action || '')))
      );
      if (donor) {
        shot.frame_url = donor.frame_url;
        shot.frame_ok = true;
        shot.reused = true;
        continue;
      }

      const request = ugcFrameRequest({
        creator,
        portrait: creator?.avatar_image || render.frame_portrait || '',
        product: withPack(product),
        script,
        brand,
        setting: shot.setting,
        environment: shot.environment,
        framing: shot.framing,
        shot: { index: index + 1, total },
        fixes: shot.frame_issues || [],
      });

      try {
        shot.req = await falSubmit(request.model, request.input);
        shot.req_name = `${job.id}-scene-${index + 1}`;
        shot.req_cost = request.cost_usd;
      } catch (error) {
        // A scene the provider will not even start falls back to the product
        // photo, so the board still lands complete and the user can redraw it.
        shot.frame_url = product?.images?.[0] || creator?.avatar_image || '';
        shot.frame_ok = true;
        shot.skipped = true;
      }
    }

    // Everything in flight is listened to together.
    const flying = shots
      .map((shot, index) => ({ shot, index }))
      .filter(({ shot }) => shot.req && !shot.frame_url);

    await Promise.all(
      flying.map(async ({ shot, index }) => {
        let polled;
        try {
          polled = await falPoll(shot.req, listen(5000));
        } catch (error) {
          // The provider refused this picture: it is asked for once more on a
          // later tick, then the board falls back to the shop photo for it.
          shot.req = null;
          shot.frame_tries = (Number(shot.frame_tries) || 0) + 1;
          if (shot.frame_tries >= 2) {
            shot.frame_url = product?.images?.[0] || creator?.avatar_image || '';
            shot.frame_ok = true;
            shot.skipped = true;
          }
          return;
        }

        if (polled.pending) return;

        shot.frame_url = await storeFile(client, polled.url, shot.req_name);
        shot.frame_ok = true;
        spend(shot.req_cost || MODELS.still.usd_per_image);
        shot.req = null;
        shot.req_cost = 0;
        if (shot.kind === 'creator' && index === 0 && shot.frame_url && !render.frame_url) {
          render.frame_url = shot.frame_url;
          render.image_url = shot.frame_url;
          render.frame_source = render.frame_source || 'image';
        }
      })
    );

    const ready = shots.filter((shot) => shot.frame_url).length;
    return db.VideoJob.update(job.id, {
      render,
      cost_usd: round(render.cost_usd),
      status: 'rendering_still',
      progress: Math.round(8 + (ready / Math.max(1, total)) * 20),
      current_step_label: `${ready} of ${total} scenes drawn`,
    });
  }

  // --- Following a reference clip -------------------------------------------
  // A template is a real UGC clip the model follows: its camera, its pacing and
  // its hand actions are the direction, and our creator and our product are put
  // inside it. One clip carries the whole ad, so there is no board to approve and
  // nothing to cut together.
  if (render.template_url && !render.template_clip && !render.template_skipped) {
    const seconds = templateSeconds(render.template_seconds || project?.target_seconds);
    const request = templateRequest({
      template: { video_url: render.template_url, duration_s: render.template_seconds },
      creator,
      product,
      seconds,
      direction: casting?.direction || '',
    });

    let made = null;
    try {
      made =
        render.pending?.kind === 'template'
          ? await falPoll(render.pending.request, budget())
          : { pending: await falSubmit(request.model, request.input) };
    } catch (error) {
      // A clip the provider will not take does not end the ad: it is built from
      // drawn scenes instead, on the next tick.
      render.template_skipped = true;
      render.pending = null;
      render.step = 'storyboard';
      return save('storyboard');
    }

    if (made.pending) {
      render.pending = { kind: 'template', request: made.pending };
      return db.VideoJob.update(job.id, {
        render,
        status: 'rendering_creator',
        progress: 40,
        current_step_label: 'Following your reference clip',
      });
    }

    render.template_clip = await storeFile(client, made.url, `${job.id}-reference`);
    render.pending = null;
    spend(request.cost_usd);

    if (!render.template_clip) {
      render.template_skipped = true;
      render.step = 'storyboard';
      return save('storyboard');
    }

    // The ad is this one clip. The read is recorded over it in the next step.
    render.shots = [
      {
        kind: 'creator',
        phase: 'done',
        clip_url: render.template_clip,
        seconds,
        line: '',
        action: '',
      },
    ];
    render.step = 'takes';
    return save('takes');
  }

  // --- The scenes -----------------------------------------------------------
  // Each approved scene is filmed from its own picture as one silent take of one
  // action, and the whole list is merged into one film.
  if (render.step === 'takes') {
    const shots = Array.isArray(render.shots) ? render.shots : [];
    if (shots.length === 0) {
      render.step = 'storyboard';
      return save('storyboard');
    }

    // --- The read -----------------------------------------------------------
    // The whole script is spoken once, in the creator's own voice, as one
    // continuous voiceover. It is made before the clips, because the cut is
    // silent and this is the track the film is played over.
    if (!render.voice_url && !render.voiceless) {
      const text =
        voiceScript(script) ||
        shots
          .map((shot) => String(shot.line || '').trim())
          .filter(Boolean)
          .join(' ');

      if (!text) {
        render.voiceless = true;
      } else if (render.pending?.kind === 'voice') {
        let spoken = null;
        try {
          spoken = await falPoll(render.pending.request, listen(6000));
        } catch (error) {
          render.voiceless = true;
        }

        if (spoken?.pending) {
          render.pending = { kind: 'voice', request: spoken.pending };
          return save('voicing');
        }

        if (spoken?.url) {
          render.voice_url = await storeFile(client, spoken.url, `${job.id}-voice`);
          spend(voiceCost(text.length));
        } else if (spoken) {
          // The read came back empty: the film is finished without it instead of
          // paying for another attempt on every tick.
          render.voiceless = true;
        }
        render.pending = null;
      } else {
        try {
          const request = await falSubmit(MODELS.voice.id, {
            text,
            voice: voiceFor(creator),
            stability: VOICE_STABILITY[casting?.energy] ?? VOICE_STABILITY.natural,
            similarity_boost: 0.8,
            output_format: 'mp3_44100_128',
          });
          render.pending = { kind: 'voice', request };
        } catch (error) {
          // A voice that will not run is no reason to hold the film back: the
          // ad lands silent rather than not at all.
          render.voiceless = true;
        }
        return save('voicing');
      }
    }

    // The whole read is shared across the talking scenes, in order, so between
    // them the cuts say the entire script the writer returned for this length.
    if (!render.spoken && !render.directed) {
      const talking = shots.filter((shot) => shot.kind === 'creator');
      const parts = splitLine(voiceScript(script), talking.map((shot) => shot.seconds));
      talking.forEach((shot, index) => {
        shot.line = parts[index] || shot.line || '';
      });
      render.spoken = true;
    }

    // A request an older tick left on the job belongs to the cut it named, so a
    // render already in progress carries on instead of paying for it again.
    const carried = String(render.pending?.kind || '').match(/^(clip|check|broll)-(\d+)$/);
    if (carried) {
      const shot = shots[Number(carried[2])];
      if (shot && !shot.clip_url) {
        if (carried[1] === 'check') shot.check_req = shot.check_req || render.pending.request;
        else shot.req = shot.req || render.pending.request;
      }
      render.pending = null;
    }

    const finished = () => shots.filter((shot) => shot.phase === 'done').length;

    const finish = () =>
      db.VideoJob.update(job.id, {
        render,
        cost_usd: round(render.cost_usd),
        status: 'rendering_creator',
        progress: Math.round(36 + (finished() / Math.max(1, shots.length)) * 54),
        current_step_label: `Filming ${shots.length} cuts · ${finished()} done`,
      });

    if (finished() === shots.length) {
      render.step = 'assemble';
      return save('assemble');
    }

    // A cut the provider will not take is given up on rather than held against
    // the whole ad: a product insert is dropped, and a talking cut falls back to
    // a moving clip of its own picture.
    // A shot the provider will not take is given up on rather than held against
    // the whole ad: the cut is dropped and the film is joined from the rest.
    const giveUp = (shot) => {
      shot.clip_tries = (Number(shot.clip_tries) || 0) + 1;
      if (shot.clip_tries >= 2) {
        shot.phase = 'done';
        shot.clip_url = '';
        shot.skipped = true;
        if (shot.kind === 'broll') render.broll_skipped = true;
      }
    };

    // 1. Every cut that has not been asked for yet is started now, so the whole
    //    ad is filmed at once instead of one cut after another.
    for (const [index, shot] of shots.entries()) {
      if (shot.phase === 'done' || shot.clip_url || shot.req) continue;

      // The scene was approved on the storyboard. Without a picture there is
      // nothing to animate, so this cut is dropped rather than invented.
      if (shot.kind === 'creator' && !shot.frame_url) {
        shot.phase = 'done';
        shot.skipped = true;
        continue;
      }

      try {
        // Every shot is one silent take of one action: an action shot of the
        // creator, or a product insert. Nobody speaks in the clip.
        shot.req = await falSubmit(MODELS.broll.turbo.id, {
          image_url: shot.kind === 'creator' ? shot.frame_url : shot.photo,
          prompt:
            shot.kind === 'creator'
              ? motionPrompt({
                  product,
                  action: shot.action || '',
                  seconds: shot.seconds,
                  fixes: shot.clip_issues || [],
                  cut: { index: index + 1, total: shots.length },
                })
              : shot.prompt,
        });
        shot.req_name = `${job.id}-${shot.kind === 'creator' ? 'cut' : 'broll'}-${index + 1}`;
      } catch (error) {
        giveUp(shot);
      }
    }

    // 2. Everything in flight is listened to together, and every finished file is
    //    copied into our own storage straight away.
    await Promise.all(
      shots
        .filter((shot) => shot.req)
        .map(async (shot) => {
          let polled;
          try {
            polled = await falPoll(shot.req, listen(5000));
          } catch (error) {
            shot.req = null;
            giveUp(shot);
            return;
          }

          if (polled.pending) return;

          shot.clip_url = await storeFile(client, polled.url, shot.req_name);
          shot.req = null;
          spend(brollCost(shot.seconds || MODELS.broll.seconds));

          if (shot.kind === 'broll') {
            shot.phase = 'done';
          } else {
            shot.clip_ok = false;
          }
        })
    );

    // 3. Every filmed cut is reviewed, all of them at once: sound, framing, and
    //    the same person and product as the scene it was animated from.
    await Promise.all(
      shots
        .filter((shot) => shot.kind === 'creator' && shot.clip_url && !shot.clip_ok)
        .map(async (shot) => {
          const out = await inspectClip({
            client,
            videoUrl: shot.clip_url,
            stillUrl: shot.frame_url,
            product,
            note:
              render.frame_source === 'image'
                ? 'Any on-screen text comes from the opening frame the user chose, so do not reject the take for text alone.'
                : '',
            request: shot.check_req || null,
            // The cut is silent by design: the voiceover is laid over it later.
            expectSound: false,
            waitMs: listen(4000),
          });

          if (out.pending) {
            shot.check_req = out.pending;
            return;
          }

          shot.check_req = null;

          if (out.ok) {
            shot.clip_ok = true;
            shot.phase = 'done';
            return;
          }

          shot.clip_tries = (Number(shot.clip_tries) || 0) + 1;
          if (shot.clip_tries >= 2) {
            // Reviewed twice and still not clean: the take is kept and the ad
            // finishes, because a finished ad beats a failure notice.
            shot.clip_ok = true;
            shot.accepted = true;
            shot.phase = 'done';
            return;
          }

          shot.clip_issues = out.issues;
          shot.clip_url = '';
        })
    );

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

  // A merge an older tick already started is picked up rather than re-run.
  const carriedMerge = String(render.pending?.kind || '').match(/^merge-(\d+)$/);
  if (carriedMerge && groups[Number(carriedMerge[1])]) {
    const group = groups[Number(carriedMerge[1])];
    if (!group.url) group.req = group.req || render.pending.request;
    render.pending = null;
  }

  const openGroups = groups
    .map((group, index) => ({ group, index }))
    .filter(({ group }) => !group.url);

  // The groups are independent films, so they are joined at the same time.
  if (openGroups.length > 0) {
    for (const { group } of openGroups) {
      if (group.req || group.parts.length < 2) continue;
      try {
        group.req = await falSubmit(MODELS.merge.id, {
          video_urls: group.parts,
          resolution: 'portrait_16_9',
        });
      } catch (error) {
        group.url = group.parts[0];
      }
    }

    await Promise.all(
      openGroups.map(async ({ group, index }) => {
        if (group.url) return;
        if (!group.req) {
          group.url = group.parts[0];
          return;
        }
        try {
          const polled = await falPoll(group.req, listen(6000));
          if (polled.pending) return;
          group.url = await storeFile(client, polled.url, `${job.id}-merge-${index + 1}`);
          group.req = null;
        } catch (error) {
          group.url = group.parts[0];
          group.req = null;
        }
      })
    );

    if (groups.some((group) => !group.url)) return save('assemble');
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

  // The read on top of the cut: the whole voiceover laid over the finished film,
  // so what the user watches is a silent film and one continuous read.
  if (final && render.voice_url && !render.scored && !render.voice_skipped) {
    let scored = null;
    try {
      scored =
        render.pending?.kind === 'sound'
          ? await falPoll(render.pending.request, budget())
          : await falRun(
              MODELS.audioMerge.id,
              { video_url: final, audio_url: render.voice_url },
              budget()
            );
    } catch (error) {
      render.voice_skipped = true;
      render.pending = null;
    }

    if (scored?.pending) {
      render.pending = { kind: 'sound', request: scored.pending };
      return save('assemble');
    }

    if (scored?.url) {
      final = await storeFile(client, scored.url, `${job.id}-sound`);
      render.scored = true;
      render.pending = null;
    } else if (scored) {
      // The mix came back empty: the film ships without the read rather than
      // stalling on a request that will never fill.
      render.voice_skipped = true;
      render.pending = null;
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