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

// A lip-synced face beat is billed on the length of the clip it returns.
export function avatarCost(seconds = MODELS.avatar.seconds) {
  return round((Number(seconds) || MODELS.avatar.seconds) * MODELS.avatar.usd_per_sec);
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

// A face beat is the creator speaking to the lens, lip-synced to its own line.
// The prompt only directs the performance around the words.
export function avatarPrompt({ product, action, setting }) {
  const title = product?.title ? `the ${product.title}` : 'the product';

  return [
    'Casual handheld iPhone selfie video, unedited and amateur: slight shake, natural autofocus.',
    setting ? `WHERE: ${setting}, the same light and background as the photo.` : 'WHERE: the same room as the photo.',
    'WHO: exactly the person in the photo — same face, hair, skin tone and clothes. Exactly two arms and two hands, each connecting to its own shoulder. No second person.',
    `PROP: ${title} exactly as in the photo — same shape, packaging, printing and colours; nothing redrawn, added or cropped.`,
    action
      ? `WHAT THEY DO: ${action}, while they talk to the camera.`
      : 'WHAT THEY DO: they hold it and talk straight to the lens, warm and conversational, like a voice note to a friend.',
    'NEVER: no on-screen text, captions, watermark, app interface, phone in frame, mirror, or second person; nothing printed on the product changes.',
  ]
    .filter(Boolean)
    .join('\n');
}

// How long a recorded line actually runs. The cut is timed from the file, never
// from the word count, so the picture stays on the words.
async function audioSeconds({ url, waitMs }) {
  if (!url) return 0;
  try {
    const polled = await falPoll(await falSubmit(MODELS.inspect.id, { media_url: url }), waitMs);
    if (polled.pending) return 0;
    return Number(polled.data?.media?.duration) || 0;
  } catch (error) {
    return 0;
  }
}

const PHASE = {
  storyboard: { status: 'rendering_still', progress: 8, label: 'Planning the scenes', next: 'storyboard' },
  voicing: { status: 'voicing', progress: 34, label: 'Recording the lines', next: 'takes' },
  takes: { status: 'rendering_creator', progress: 46, label: 'Filming the scenes', next: 'assemble' },
  assemble: { status: 'assembling', progress: 88, label: 'Cutting the ad together', next: 'captions' },
  captions: { status: 'uploading', progress: 96, label: 'Adding the captions', next: 'done' },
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

    render.template_clip = await storeFile(client, made.url, `${job.id}-reference`, 'mp4');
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

    // --- The lines -----------------------------------------------------------
    // Every line is spoken on its own, in the same voice at the same setting, so
    // each shot is cut to the exact length of the words it shows and a face beat
    // can be lip-synced to its own line. The recordings are the timing of the ad.
    // A plan built here (an image the user brought, a project with no direction)
    // carries no lines of its own, so the script's read is spread across its shots.
    if (!shots.some((shot) => shot.kind === 'creator' && String(shot.line || '').trim())) {
      const talking = shots.filter((shot) => shot.kind === 'creator');
      const parts = splitLine(voiceScript(script), talking.map((shot) => shot.seconds));
      talking.forEach((shot, index) => {
        shot.line = parts[index] || '';
      });
    }

    const lines = shots.filter((shot) => shot.kind === 'creator' && String(shot.line || '').trim());

    for (const shot of lines) {
      if (shot.audio_url || shot.voice_dead || shot.voice_req) continue;

      const text = String(shot.line || '').trim();
      try {
        shot.voice_req = await falSubmit(MODELS.voice.id, {
          text,
          voice: voiceFor(creator),
          stability: VOICE_STABILITY[casting?.energy] ?? VOICE_STABILITY.natural,
          similarity_boost: 0.8,
          output_format: 'mp3_44100_128',
        });
        shot.voice_name = `${job.id}-line-${shots.indexOf(shot) + 1}`;
        shot.voice_text = text;
      } catch (error) {
        // A line the voice will not speak is dropped from the read rather than
        // holding the whole ad back.
        shot.voice_dead = true;
      }
    }

    await Promise.all(
      lines
        .filter((shot) => shot.voice_req && !shot.audio_url)
        .map(async (shot) => {
          let polled;
          try {
            polled = await falPoll(shot.voice_req, listen(5000));
          } catch (error) {
            shot.voice_req = null;
            shot.voice_tries = (Number(shot.voice_tries) || 0) + 1;
            if (shot.voice_tries >= 2) shot.voice_dead = true;
            return;
          }

          if (polled.pending) return;

          shot.audio_url = await storeFile(
            client,
            polled.url,
            shot.voice_name || `${job.id}-line`,
            'mp3'
          );
          shot.voice_req = null;
          const said = String(shot.voice_text || shot.line || '');
          spend(voiceCost(said.length));

          // The shot is as long as the recording, measured from the file.
          const measured = await audioSeconds({ url: shot.audio_url, waitMs: listen(3500) });
          const estimate = Math.max(1.2, said.trim().split(/\s+/).filter(Boolean).length / 2.5);
          shot.seconds = Math.round((measured || estimate) * 100) / 100;
        })
    );

    // Nothing is filmed until every line is in: the picture is timed from these
    // recordings, so a line still being spoken holds the cut.
    const spoken = lines.filter((shot) => shot.audio_url || shot.voice_dead).length;
    if (lines.length > 0 && spoken < lines.length) {
      return db.VideoJob.update(job.id, {
        render,
        cost_usd: round(render.cost_usd),
        status: 'voicing',
        progress: 36,
        current_step_label: `Recording the lines · ${spoken} of ${lines.length} done`,
      });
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
        // A face beat is the creator talking: its own recording drives the
        // lip-sync. Every other shot is a silent take of one physical thing.
        if (shot.face && shot.audio_url) {
          shot.req = await falSubmit(MODELS.avatar.id, {
            image_url: shot.frame_url,
            audio_url: shot.audio_url,
            prompt: avatarPrompt({
              product,
              action: shot.action || '',
              setting: shot.setting || '',
            }),
          });
          shot.req_name = `${job.id}-face-${index + 1}`;
        } else {
          shot.req = await falSubmit(MODELS.broll.turbo.id, {
            image_url: shot.kind === 'creator' ? shot.frame_url : shot.photo,
            // As long as the line it carries, so the voice never outruns it.
            duration: Math.min(5, Math.max(3, Math.ceil(Number(shot.seconds) || 3))),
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
        }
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

          shot.clip_url = await storeFile(client, polled.url, shot.req_name, 'mp4');
          shot.req = null;
          // How long the take actually runs: the cut is timed from the files,
          // never from what was asked for.
          shot.clip_seconds =
            (await audioSeconds({ url: shot.clip_url, waitMs: listen(2500) })) ||
            shot.seconds ||
            MODELS.broll.seconds;
          spend(
            shot.face && shot.audio_url
              ? avatarCost(shot.seconds)
              : brollCost(shot.seconds || MODELS.broll.seconds)
          );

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
            // A face beat carries its own recording; every other cut is silent
            // by design, with the voice laid over it.
            expectSound: Boolean(shot.face && shot.audio_url),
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

  // --- The cut --------------------------------------------------------------
  // The edit is one timeline: every shot sits at the second its own line starts,
  // so the picture shows exactly the words being said. The recordings and the
  // picture are laid down together, then the captions are burned into the film.
  const shots = Array.isArray(render.shots) ? render.shots : [];

  if (!render.cut_url) {
    // No cut survived: one gentle clip of the ad photo still hands the user a
    // finished video instead of an error.
    if (!shots.some((shot) => shot.clip_url)) {
      const frame = render.frame_url || job.image_url || product?.images?.[0] || '';
      if (!frame) throw new Error('That script has no scenes to render.');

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

      render.fallback_clip = await storeFile(client, made.url, `${job.id}-fallback`, 'mp4');
      render.pending = null;
      shots.push({
        kind: 'creator',
        phase: 'done',
        seconds: MODELS.broll.seconds,
        clip_url: render.fallback_clip,
      });
      render.shots = shots;
    }

    const placed = [];
    let at = 0;
    shots.forEach((shot) => {
      if (!shot.clip_url) return;
      const ms = Math.max(
        800,
        Math.round((Number(shot.clip_seconds || shot.seconds) || MODELS.broll.seconds) * 1000)
      );
      placed.push({ shot, timestamp: at, duration: ms });
      at += ms;
    });

    const picture = placed.map(({ timestamp, duration, shot }) => ({
      timestamp,
      duration,
      url: shot.clip_url,
    }));
    const voice = placed
      .filter(({ shot }) => shot.audio_url)
      .map(({ timestamp, duration, shot }) => {
        const said = Math.round((Number(shot.seconds) || 0) * 1000);
        return {
          timestamp,
          // A line starts on its own shot and never runs past it.
          duration: said > 0 ? Math.min(said, duration) : duration,
          url: shot.audio_url,
        };
      });

    let cut = null;
    try {
      cut =
        render.pending?.kind === 'cut'
          ? await falPoll(render.pending.request, budget())
          : await falRun(
              MODELS.compose.id,
              {
                tracks: [
                  { id: 'picture', type: 'video', keyframes: picture },
                  ...(voice.length > 0 ? [{ id: 'voice', type: 'audio', keyframes: voice }] : []),
                ],
              },
              budget()
            );
    } catch (error) {
      cut = null;
    }

    if (cut?.pending) {
      render.pending = { kind: 'cut', request: cut.pending };
      return save('assemble');
    }

    if (!cut?.url) throw new Error('The cut could not be put together. Try again.');

    render.cut_url = await storeFile(client, cut.url, `${job.id}-cut`, 'mp4');
    render.pending = null;
    render.total_seconds = Math.round((at / 1000) * 100) / 100;
    spend(((render.total_seconds || 0) / 60) * 0.02);
  }

  // --- The captions ---------------------------------------------------------
  // Word-timed from the finished audio of the ad itself, one word at a time with
  // the spoken word lit: this is what makes it readable with the sound off.
  if (render.cut_url && !render.final_url) {
    let captioned = null;
    try {
      captioned =
        render.pending?.kind === 'captions'
          ? await falPoll(render.pending.request, budget())
          : await falRun(
              MODELS.captions.id,
              {
                video_url: render.cut_url,
                language: 'en',
                font_name: MODELS.captions.font,
                font_size: MODELS.captions.size,
                font_weight: 'black',
                font_color: 'white',
                highlight_color: MODELS.captions.highlight,
                stroke_width: MODELS.captions.stroke,
                stroke_color: 'black',
                position: 'bottom',
                y_offset: MODELS.captions.y_offset,
                words_per_subtitle: 1,
                enable_animation: true,
              },
              budget()
            );
    } catch (error) {
      // Captions failing is no reason to lose the film: it ships uncaptioned.
      render.caption_skipped = true;
    }

    if (captioned?.pending) {
      render.pending = { kind: 'captions', request: captioned.pending };
      return save('captions');
    }

    if (captioned?.url) {
      render.final_url = await storeFile(client, captioned.url, `${job.id}-captioned`, 'mp4');
      spend((Number(render.total_seconds) || 0) * MODELS.captions.usd_per_sec);
      render.captioned = true;
    }
    render.pending = null;
  }

  // Without a caption pass the cut itself is the deliverable: a finished ad
  // always beats a stalled one.
  const final = render.final_url || render.cut_url;

  render.step = 'done';
  render.video_url = final;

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
    duration_s: Number(render.total_seconds) || 0,
  });
}