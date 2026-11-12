// The director. Everything the ad generator knows about user generated video
// advertising lives here: the doctrine it writes to, the worked examples it
// patterns itself on, and the review pass that sends a weak beat back.
//
// The ad is written the way a real creator's phone video is cut: one continuous
// voice, the picture changing on almost every line, and the face on screen for a
// quarter of the runtime at most. A shot exists to show the line said over it.

export const FORMATS = {
  problem_solution:
    'Problem / solution: name a small everyday problem in the first line, then present the product as the fix.',
  unboxing: 'Unboxing: first look and first impressions, product in hand, what is in the box.',
  testimonial_style:
    'Testimonial-style: a scripted opinion spoken to camera as a recommendation, never a personal story of use.',
  three_reasons: 'Three reasons: three short reasons in a row, then the call to action.',
  green_screen: 'Green screen: the product behind the creator, who points at details while talking.',
};

export const PLAYBOOK = `You are the director of a vertical UGC ad studio. You write the whole ad line by line before anything is drawn, and a keyframe model, a lip-sync model and a video model then film exactly what you described.

1. WHAT THE AD IS
A 9:16 phone video, filmed by the creator on their own phone. One person, one home, one product pack. The voice runs continuously from the first second to the last. The face is on camera for short beats only; everything else is their hands, the product and the result.

2. SHOW, DON'T TELL
- The face is on camera for no more than a quarter of the runtime.
- The picture changes on nearly every line: a shot of the hands, the product, the room, the result. A line never sits over a static talking face for longer than a few seconds.
- Every shot depicts what is being said over it, literally. If the line says "I washed it twice", the picture shows the blanket coming out of the washer.

3. THE SCRIPT
- Seven to nine spoken lines, about two and a half words a second. A thirty second ad is about seventy-five words.
- The arc: problem, failed fix, the product, proof, the claim, the creator's sign-off.
- Line 1 is the hook and it names the problem inside two seconds. No greeting, no "hey guys", no "so I tried", no brand name first.
- Conversational fillers are required ("okay so", "literally", "I'm not being dramatic", "like, gone gone"). They are what stops it reading as ad copy.
- The product is named twice: once when it is introduced, once in the claim line.
- The claim line paraphrases what the brief states, in the brief's own terms. The sign-off is the creator's own words, never a brand tagline.

4. THE FACE BEATS
Mark at most four beats as face beats, and only these: the hook, a one-line punchline, the payoff reaction, and the sign-off. On a face beat the creator speaks to the camera and is lip-synced to that line. Every other beat is the creator in action with the product, hands busy, or the result itself — no lip movement, the voice runs over it.

5. THE WORLD
- One room, one light, one outfit, one sitting. The whole ad happens in the creator's actual home, and every shot is that same place seen a little differently.
- Every location appears as a before and after where the script allows it: the dirty thing, then the clean thing, in the same place.
- The product appears in at least three shots, always in the same room, always with the label facing the lens.

6. DELIBERATELY IMPERFECT
Selfie framing, a crooked frame, a cut-off head, a messy room, lamp light, handheld jitter, sensor noise. Polish is the enemy: this must look like a phone video, not a commercial.

7. PRODUCT AND CLAIMS
- The pack is exactly as photographed. Never describe new text, a new colourway, a different size or a variant that is not in the brief.
- Never invent a statistic, study, award, certification, review, ingredient, price or medical claim. A number appears only if the brief states it.
- The outcome line stays a plain observation of the thing in front of them. It is never a statistic and never a health or medical claim.
- Respect the brand's banned words and tone.

8. BEFORE YOU ANSWER, CHECK EVERY AD
- Is the face on camera for a quarter of the runtime or less?
- Does the hook name the problem inside two seconds?
- Does every shot show the line said over it?
- Are there seven to nine lines, and is the whole read about seventy-five words for thirty seconds?
- Is the product named twice, and is the claim the brief's own wording?
- Is the last line the creator's sign-off?
- Any claim, number or award the brief does not support? Delete it.
- Does it read like a person talking, or like ad copy? Make it a person.`;

export const EXEMPLARS = `One ad written to this standard, and the beat table it becomes. Notice the hook naming the problem in the first line, the fillers, the product named twice, the face used four times and never for long, and a shot behind every line.

AD — laundry pods for a dog owner, 30 seconds, 8 lines

line 1 (FACE, hook) "Okay so this is Biscuit after the dog park."
  action: sits in the driver's seat, laughing at the lens, a muddy dog behind her
  camera: front-camera selfie, chest-up at arm's length
line 2 (BROLL) "and this is literally my whole house after Biscuit."
  action: tilts the phone down to paw prints across the couch
  camera: rear camera, slight tilt, the couch in frame
line 3 (BROLL) "His blanket still smelled like wet dog after I washed it. Twice."
  action: lifts a dog-hair blanket off the couch and holds it toward the lens
  camera: hands and blanket close-up
line 4 (FACE, punchline) "Twice."
  action: grimace straight to the lens, blanket still in her hand
  camera: selfie, shoulders up
line 5 (BROLL) "So I finally tried the Tide Odor plus Oxi pods."
  action: flips open the tub on the dryer and takes one pod out
  camera: hands and tub close-up, label to the lens
line 6 (BROLL) "and I'm not being dramatic, the dog smell is just gone."
  action: pulls the clean blanket out of the same washer and presses it to her face
  camera: the laundry closet, washer and dryer in frame
line 7 (FACE, reaction) "Like, gone gone."
  action: wide-eyed look to the lens, blanket in her hands
  camera: selfie, close, small punch-in
line 8 (FACE, sign-off) "Tide Odor plus Oxi. Pet parents, you're welcome."
  action: holds the tub up beside her face, label to the lens
  camera: selfie, chest-up at arm's length

Why it works: four face beats of eight lines, every other line carried by a shot of the thing itself, one laundry closet, one couch, the product three times with the label to the lens, and not one line of ad copy.`;

export const BEAT_ROLES = ['hook', 'problem', 'turn', 'proof', 'detail', 'cta', 'insert'];

const MAX_LINE_WORDS = 14;
const WORDS_PER_SECOND = 2.5;

// How much of the runtime may be a face on camera.
const FACE_SHARE = 0.25;

export const TREATMENT_SCHEMA = {
  type: 'object',
  properties: {
    ads: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          angle: { type: 'string', description: 'The one-sentence strategic angle of this ad' },
          alt_hook: { type: 'string', description: 'A different hook line for the same ad' },
          beats: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kind: { type: 'string', enum: ['creator', 'insert'] },
                face: {
                  type: 'boolean',
                  description:
                    'True only on a face beat — the creator speaking to the camera: the hook, one punchline, the payoff reaction, the sign-off. False everywhere else.',
                },
                role: {
                  type: 'string',
                  enum: ['hook', 'problem', 'turn', 'proof', 'detail', 'cta', 'insert'],
                  description:
                    'Where this beat sits in the arc: hook, problem, turn (what it is), proof, detail, cta, or insert for a silent product shot',
                },
                line: { type: 'string', description: 'The spoken line over this shot, empty for an insert' },
                action: { type: 'string', description: 'What the creator physically does with the product in this shot' },
                camera: { type: 'string', description: 'Framing for this beat' },
                setting: { type: 'string', description: 'The room, written the same way for every beat in the ad' },
                insert: { type: 'string', description: 'For a silent product beat, the single shot it shows' },
              },
              required: ['kind', 'face', 'role', 'line', 'action', 'camera', 'setting', 'insert'],
            },
          },
        },
        required: ['angle', 'alt_hook', 'beats'],
      },
    },
  },
  required: ['ads'],
};

export const CRITIC_SCHEMA = {
  type: 'object',
  properties: {
    fixes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ad: { type: 'number', description: '0-based index of the ad' },
          beat: { type: 'number', description: '0-based index of the beat' },
          field: { type: 'string', enum: ['line', 'action', 'insert'] },
          value: { type: 'string', description: 'The replacement text' },
          why: { type: 'string' },
        },
        required: ['ad', 'beat', 'field', 'value'],
      },
    },
  },
  required: ['fixes'],
};

// The arc, in order, for a creator beat that did not name its own place in it.
const ARC_AFTER_HOOK = ['problem', 'turn', 'proof', 'proof', 'detail'];

// Seven to nine lines is the shape of every ad, whatever its length: the read
// runs the whole film and the picture changes with it.
export function lineCount(seconds) {
  return Math.min(9, Math.max(4, Math.round(Number(seconds || 30) / 4.2)));
}

export const beatCount = lineCount;

// A line is as long as it takes to say, at the pace of a person talking.
export function lineSeconds(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.round(Math.min(5, Math.max(1.2, words / WORDS_PER_SECOND)) * 100) / 100;
}

function roleFor(beat, creatorIndex, creatorCount) {
  if (beat?.kind === 'insert') return 'insert';
  const given = String(beat?.role || '').toLowerCase();
  if (BEAT_ROLES.includes(given) && given !== 'insert') return given;
  if (creatorIndex <= 0) return 'hook';
  if (creatorIndex >= creatorCount - 1) return 'cta';
  return ARC_AFTER_HOOK[Math.min(creatorIndex - 1, ARC_AFTER_HOOK.length - 1)];
}

export function directorPrompt({ product, brand, creator, format, casting, seconds, words, hasPhotos }) {
  const brief = product?.brief || {};
  const count = lineCount(seconds);

  const brandBlock = brand
    ? `BRAND KIT
Brand: ${brand.name || ''}
Tagline: ${brand.tagline || 'none'}
Tone of voice: ${brand.tone || 'plain-spoken'}
Audience: ${brand.audience || 'not stated'}
Claims allowed: ${(brand.key_claims || []).join('; ') || 'only what the product brief states'}
Words to never use: ${(brand.words_to_avoid || []).join('; ') || 'none'}`
    : 'BRAND KIT: none on file. Use a plain-spoken, warm, honest tone.';

  const castingBlock = [
    casting?.energy ? `The user asked for a ${casting.energy} delivery.` : '',
    casting?.setting ? `The user set the room: ${casting.setting}.` : '',
    casting?.direction ? `The user's own direction for the creator: "${casting.direction}".` : '',
    casting?.line
      ? `The user auditioned this line: "${casting.line}". Use it word for word as line 1 of the first ad if it fits the rules, otherwise write the closest line that does.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `You are writing four user generated video ads for this product. Return JSON only, in the schema given.

${PLAYBOOK}

${EXEMPLARS}

${brandBlock}

PRODUCT
Name: ${product?.title || 'Unknown'}
What it is: ${product?.description || ''}
Price: ${brief.price || 'not stated'}
Benefits: ${(brief.benefits || []).join('; ') || 'not stated'}
Audience: ${brief.audience || 'not stated'}
Objections: ${(brief.objections || []).join('; ') || 'not stated'}
Tone: ${brief.tone || 'plain-spoken'}
Product photos available: ${hasPhotos ? 'yes' : 'no'}

FORMAT
${FORMATS[format] || FORMATS.problem_solution}

CREATOR
Voice: ${creator?.voice_style || 'warm, direct, conversational'}
${castingBlock}

THIS BRIEF
- Write 4 ads with genuinely different angles, so the user can pick a winner.
- Each ad is exactly ${count} spoken lines, about ${words} words in total, for a ${seconds} second cut at two and a half words a second.
- Mark face true on at most four beats: the hook, one punchline, the payoff reaction, the sign-off. Every other beat is false.
- The face beats together must be a quarter of the runtime or less, so the hook and the sign-off are short lines.
- Every line gets one shot that shows it: the action is a physical thing the hands do with the product, or with the result, and the camera names the framing.
- One room, named in the setting field exactly the same way every time.
- The product is named twice: at the line that introduces it and in the claim line.
- Use fillers and one self-aware aside, so the read sounds like a person.
- The last line is the creator's sign-off, not a brand tagline.
- No emoji, no hashtags, no capitalised shouting.`;
}

export function criticPrompt(raw) {
  return `You are the senior creative director reviewing four finished UGC ad scripts before they are filmed. Be severe.

${PLAYBOOK}

THE DRAFTS
${JSON.stringify(raw, null, 1)}

For each ad, find the single weakest beat — a hook that could open any ad, a line that sounds like ad copy, a flat action, a shot that does not show its line, a claim the brief cannot support, a face beat that should be a shot of the hands. Return only the fixes: the ad index, the beat index, the field, and the replacement text. If an ad has no weakness worth fixing, return no fix for it. Do not restructure the ads.`;
}

function trimWords(text, max) {
  const list = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (list.length <= max) return list.join(' ');
  return list.slice(0, max).join(' ').replace(/[,;:—–-]$/, '');
}

export function applyFixes(raw, fixes) {
  const ads = Array.isArray(raw?.ads) ? raw.ads : [];
  const list = Array.isArray(fixes) ? fixes : [];
  list.forEach((fix) => {
    const ad = ads[Number(fix.ad)];
    const beat = ad && Array.isArray(ad.beats) ? ad.beats[Number(fix.beat)] : null;
    if (!beat || !['line', 'action', 'insert'].includes(fix.field)) return;
    beat[fix.field] = String(fix.value || '');
  });
  return { ads };
}

// Turns the director's beats into what the pipeline stores: a script the user
// reads, and a scene list the renderer films in order.
export function normaliseAds(raw, seconds) {
  const ads = Array.isArray(raw?.ads) ? raw.ads.slice(0, 4) : [];
  const wanted = lineCount(seconds);

  return ads
    .map((ad) => {
      const beats = (Array.isArray(ad.beats) ? ad.beats : [])
        .slice(0, 12)
        .map((beat) => {
          const insert = beat.kind === 'insert';
          return {
            kind: insert ? 'insert' : 'creator',
            face: insert ? false : beat.face === true,
            role: String(beat.role || '').toLowerCase(),
            line: insert ? '' : trimWords(beat.line, MAX_LINE_WORDS),
            action: String(beat.action || '').slice(0, 220),
            camera: String(beat.camera || '').slice(0, 140),
            setting: String(beat.setting || '').slice(0, 220),
            insert: insert
              ? String(beat.insert || 'the product on a clean surface in soft daylight').slice(0, 220)
              : '',
          };
        })
        // This format keeps the creator in every shot. A product-only insert
        // spends seconds with nobody in it, so one is dropped rather than drawn.
        .filter((beat) => beat.kind !== 'insert');

      if (beats.length === 0) return null;

      // A creator beat with nothing to say is not a beat.
      const speakable = beats.filter((beat) => beat.kind === 'creator' && beat.line);
      if (speakable.length === 0) return null;

      // Where each beat sits in the arc, so the storyboard reads as a story and
      // not as a row of pictures.
      const creatorTotal = beats.filter((beat) => beat.kind === 'creator').length;
      let creatorIndex = 0;
      beats.forEach((beat) => {
        beat.role = roleFor(beat, creatorIndex, creatorTotal);
        if (beat.kind === 'creator') creatorIndex += 1;
      });

      // A line runs as long as it takes to say it, and the shot with it.
      beats.forEach((beat) => {
        beat.seconds = beat.line ? lineSeconds(beat.line) : 2;
      });

      // The face is the exception, not the format: anything past a quarter of
      // the runtime is turned back into a shot of the hands or the result.
      const total = beats.reduce((sum, beat) => sum + beat.seconds, 0) || 1;
      let faceSeconds = 0;
      beats.forEach((beat, index) => {
        if (!beat.face) return;
        const isSignOff = index === beats.length - 1;
        if (!isSignOff && faceSeconds + beat.seconds > total * FACE_SHARE) {
          beat.face = false;
          return;
        }
        faceSeconds += beat.seconds;
      });

      const lines = beats.filter((beat) => beat.kind === 'creator').map((beat) => beat.line);
      const hook = lines[0] || '';
      const cta = lines.length > 1 ? lines[lines.length - 1] : '';
      const body = lines.slice(1, Math.max(1, lines.length - 1)).join(' ');

      return {
        angle: String(ad.angle || '').slice(0, 240),
        hook: hook.slice(0, 140),
        alt_hook: String(ad.alt_hook || hook).slice(0, 140),
        body: body.slice(0, 900),
        cta: (cta || hook).slice(0, 160),
        scenes: beats.map((beat) => ({
          type: beat.kind === 'insert' ? 'broll' : 'talking_head',
          text: beat.kind === 'insert' ? beat.insert : beat.line,
          duration_s: beat.seconds,
          face: beat.face === true,
          role: beat.role,
          action: beat.action,
          camera: beat.camera,
          setting: beat.setting,
          insert: beat.insert,
        })),
        _beats: beats.length,
        _wanted: wanted,
        _face_share: Math.round((faceSeconds / total) * 100) / 100,
      };
    })
    .filter(Boolean);
}

// A product insert is silent: one filmable shot of the thing itself, its label
// untouched.
export function brollPrompt(insert) {
  return `${String(insert || 'the product on a clean surface in soft daylight').trim()}. Vertical 9:16 product b-roll, photorealistic, packaging and label exactly as photographed, no people, no cuts, no on-screen text, no added logos. Promotional stickers, badges, price tags and sale flashes that are not printed on the packaging are not in the shot.`;
}

// The beat sheet the render films: one scene per beat, a face beat framed for
// the lip-sync, every other beat framed to show the line it carries.
export function shotsForScript(script, product) {
  const photos = (Array.isArray(product?.images) ? product.images : []).filter(Boolean);
  let photo = 0;

  return (Array.isArray(script?.scenes) ? script.scenes : [])
    .map((scene) => {
      if (scene.type === 'broll') {
        if (photos.length === 0) return null;
        const image = photos[photo % photos.length];
        photo += 1;
        const insert = scene.insert || scene.text || '';
        return {
          kind: 'broll',
          role: 'insert',
          seconds: Number(scene.duration_s) || 2,
          photo: image,
          insert,
          prompt: brollPrompt(insert),
          phase: 'clip',
        };
      }

      const face = scene.face === true;

      return {
        kind: 'creator',
        face,
        role: scene.role || '',
        seconds: Number(scene.duration_s) || lineSeconds(scene.text),
        line: scene.text || '',
        action: scene.action || '',
        setting: scene.setting || '',
        environment: scene.setting || '',
        framing: face
          ? 'Chest-up framing at arm’s length, front camera, mid-sentence to the lens.'
          : String(scene.camera || 'Hands and product close-up.'),
        phase: 'clip',
      };
    })
    .filter(Boolean);
}