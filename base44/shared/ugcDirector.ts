// The director. Everything the ad generator knows about user generated video
// advertising lives here: the doctrine it writes to, the worked examples it
// patterns itself on, and the review pass that sends a weak beat back.
//
// The pipeline does not invent scenes any more. This brain writes the whole ad
// as a beat sheet — what is said, what the creator does, where they are and what
// the silent product inserts show — and every later step films exactly that.

export const FORMATS = {
  problem_solution:
    'Problem / solution: name a small everyday problem in the first beat, then present the product as the fix.',
  unboxing: 'Unboxing: first look and first impressions, product in hand, what is in the box.',
  testimonial_style:
    'Testimonial-style: a scripted opinion spoken to camera as a recommendation, never a personal story of use.',
  three_reasons: 'Three reasons: three short reasons in a row, then the call to action.',
  green_screen: 'Green screen: the product behind the creator, who points at details while talking.',
};

export const PLAYBOOK = `You are the director of a vertical UGC ad studio. You write a whole ad, shot by shot, before anything is drawn, and an image model and a video model then film exactly what you described. The creator never speaks to camera: every word is a voiceover in the creator's own voice, laid over shots of them doing things with the product.

1. WHAT THE AD IS
A 9:16 phone video of eight to ten shots of exactly five seconds. A shot is either the creator physically doing something with the product, or a silent product insert. The shots are filmed silent and joined in order, and one continuous voiceover runs across all of them. The picture changes every five seconds; the thought does not.

2. THE FIRST FIVE SECONDS
Shot 1 is the creator already busy with the product, hands on it, doing the first thing — and the voiceover's opening line lands over it. No greeting, no "hey guys", no "so I tried", no brand name, no "in this video". The first line must be specific enough that it could not open an ad for any other product. Pick one hook family per ad and make each of the ads use a different one:
- callout: name the exact person or problem ("If your hands crack every winter...")
- contradiction: say the opposite of what the category says ("Your sponge is dirtier than your toilet.")
- price reveal: lead with the honest number ("Four dollars. That is the whole pitch.")
- confession: admit a small, believable thing ("I stopped taking melatonin because of the grogginess.")
- mistake: name a mistake the viewer is making ("You are washing your face wrong.")
- before/after in words: the turn, in one line
- objection: say the objection first ("I thought this was another gimmick.")
- specific detail: one oddly precise fact about the product
- comparison: what it replaced
- question the viewer answers in their head
- direct demonstration tease: what you are about to show

3. THE ARC
Hook in shot 1. Then the problem or the doubt, then the turn (what the product is), then proof (what it does, shown), then the call to action in the LAST shot. Never end on an insert. The ad is eight to ten shots:
- 8 shots / 40 seconds: hook, problem, turn, proof, proof, detail, detail, call to action.
- 9 or 10 shots / 45 to 50 seconds: the same arc with one or two more proof beats before the close.

The arc is the ad. Every beat advances the thought: something stated, something doubted, something turned, something shown, something asked. A beat that only repeats "and another thing it does" is filler and is cut. Name each beat's place in the arc in its role field.

4. THE VOICE TRACK
- The words are a voiceover heard over the shots. The person on screen never speaks and their lips never move.
- Spoken English with contractions. Second person. Present tense.
- Twelve words or fewer per shot. That is a hard limit: the read has five seconds per shot and has to sound unhurried.
- One idea per shot. Never two benefits in one sentence.
- Never describe the picture ("as you can see", "look at this"). The voiceover carries the thought, the shot carries the evidence.
- No stage directions, no camera notes, no emoji, no hashtags, no all caps.
- No superlatives stacked ("the best, most amazing"). One claim, plainly.
- Never claim the creator personally uses, used or bought the product, and never invent a personal result. The creator is synthetic; the ad never says so and never fakes a testimonial.
- The whole read has to make sense if you hear it with your eyes closed.

5. WHAT THE PICTURE DOES
- The ad is a person using the product, filmed handheld. Every creator shot is a physical action with the product in their hands: opening it, pumping it, applying it, wiping a surface with it, pouring it, holding it to the light, turning the label to the lens, setting it down in the place it actually lives. Never "explains the benefits" — show the hands.
- The creator does not speak. Mouth closed, no lip movement, no words mouthed at the camera: they are busy with the thing, eyes on what their hands are doing, with the occasional natural glance at the lens. The expression carries the feeling (a small laugh, a raised eyebrow); the voiceover carries the words.
- The creator does not teleport. Every creator shot is the same person, in the same room, in the same clothes and the same light: one home, filmed in one sitting. Only the framing and the action change. This continuity is what makes it feel like one video rather than a slideshow.
- Vary the shot and name it in camera: hands and product close-up, chest-up at arm's length, slightly wider so the room shows, product held up toward the lens. The hands and the product are always visible in the frame.
- There are no product-only inserts in this format: every shot has the creator in it with the product in their hands, because the voiceover has to run the whole film without the picture ever leaving them.
- Never show the same action twice. Each shot is a new thing the hands do with the product: open it, hold it up, use it, set it down, turn the label, show the result.
- Nothing in frame but the creator and the product: no phone, no mirror, no reflection, no second person, no on-screen text.

6. PRODUCT AND CLAIMS
- The product is exactly as photographed. Never describe new text, a new colourway, a different size or a variant that is not in the brief.
- Never invent a statistic, study, award, certification, review, ingredient or price. A number appears only if the brief states it.
- Medical, health, earnings and financial claims only where the brief states them, in the brief's own terms.
- Respect the brand's banned words and tone.

7. THE CALL TO ACTION
One action, concrete, low friction, eight words or fewer, spoken by the voiceover over the last shot while the creator is still busy with the product. Name the thing to do ("Grab the travel size before your flight"), never two asks. If the price is in the brief and it is a strong one, the call to action may carry it.

8. BEFORE YOU ANSWER, CHECK EVERY AD
- Is it eight to ten shots? Fix the count.
- Does every creator shot have a real physical action with the product? Name one if not.
- Does anyone in any shot talk to the lens, mouth words or address the camera? Rewrite it as an action.
- Could the hook open an ad for something else? Rewrite it.
- Any line over twelve words? Cut it.
- Any shot with nobody in it? Put the product back in the creator's hands.
- Any two ideas in one shot? Split or drop one.
- Any claim, number or award the brief does not support? Delete it.
- Does it end on the call to action? If not, fix the order.
- Does the read sound like a person talking, or like ad copy? Make it sound like a person.
- Any action that needs a mirror, a phone, a reflection or a second person? Rewrite it.`;

export const EXEMPLARS = `Two 8-shot ads written to this standard. Notice the hook specificity, the twelve-word lines, one room throughout, that nobody ever speaks to the lens, and that every shot is a new thing the hands do with the product.

AD A — magnesium sleep drink (8 shots)
shot 1 creator | setting: bedroom, warm lamp behind | camera: chest-up at arm's length, hands in frame
  line: "I stopped taking melatonin because of how groggy it made me."
  action: turns the tub over in both hands, reading the back of it
shot 2 creator | same room, closer | camera: hands and tub close-up
  line: "I would wake up at three with a dry mouth and a headache."
  action: presses two fingers to their temple, then reaches for the tub
shot 3 creator | same room | camera: chest-up, tub held up
  line: "This is just magnesium and glycine. No melatonin anywhere in it."
  action: unscrews the lid and tips the open tub toward the lens
shot 4 creator | same room, wider | camera: hands and glass in frame
  line: "One level scoop in water, about an hour before bed."
  action: stirs the powder into a glass of water, wrist loose
shot 5 creator | same room, closer | camera: shoulders-up
  line: "I get sleepy the way you do after a long walk, not knocked out."
  action: drinks, sets the glass down beside the tub
shot 6 creator | same room | camera: hands and glass close-up
  line: "It tastes like grapefruit, and it never leaves me foggy in the morning."
  action: rinses the glass under the tap and sets it down
shot 7 creator | same room | camera: hands close-up
  line: "Twenty minutes in, my shoulders drop. That is the whole feeling."
  action: rolls one shoulder, exhales, screws the lid back on
shot 8 creator | same room, closer | camera: tub held toward the lens
  line: "Third month in. Start with the small tub and see for yourself."
  action: taps the lid twice and holds the tub toward the lens

AD B — silicone dish brush (8 shots)
shot 1 creator | setting: kitchen, counter behind, morning window light | camera: chest-up
  line: "My sponge was the grossest thing in my kitchen, and it stayed wet."
  action: picks the brush off the sink and holds it beside the sponge
shot 2 creator | same room, closer | camera: hands close-up
  line: "It still smelled even after a full run through the dishwasher."
  action: lifts the wet sponge with two fingers and drops it in the bin
shot 3 creator | same room | camera: hands and brush close-up
  line: "This one is silicone, with a scraper on the back."
  action: flips the brush over and taps the scraper against the sink edge
shot 4 creator | same room, wider | camera: hands, plate and tap in frame
  line: "Dried sauce lifts off a plate in two passes."
  action: scrubs a plate under the running tap, one firm stroke a second
shot 5 creator | same room, closer | camera: plate close-up
  line: "Nothing soaks in, so it never turns into the sponge."
  action: rinses the plate and stands it in the rack
shot 6 creator | same room | camera: hands and tap
  line: "Rinse it under the tap and it comes up clean every time."
  action: runs it under the water, shakes it off once
shot 7 creator | same room, wider | camera: sink in frame
  line: "It sticks to the sink, so it is never lost at the bottom."
  action: presses the base onto the sink, lets go, steps back
shot 8 creator | same room, closer | camera: shoulders-up, brush held to the lens
  line: "Four dollars, and your sponge probably cost more than that."
  action: small shrug, holds the brush up toward the lens`;

export const TREATMENT_SCHEMA = {
  type: 'object',
  properties: {
    ads: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          angle: { type: 'string', description: 'The one-sentence strategic angle of this ad' },
          alt_hook: { type: 'string', description: 'A different hook for the same ad' },
          beats: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kind: { type: 'string', enum: ['creator', 'insert'] },
                role: {
                  type: 'string',
                  enum: ['hook', 'problem', 'turn', 'proof', 'detail', 'cta', 'insert'],
                  description:
                    'Where this beat sits in the arc: hook, problem, turn (what it is), proof, detail, cta, or insert for a silent product shot',
                },
                line: { type: 'string', description: 'What the voiceover says over this shot, empty for an insert' },
                action: { type: 'string', description: 'What the creator physically does with the product, never talking to camera' },
                camera: { type: 'string', description: 'Framing for this beat' },
                setting: { type: 'string', description: 'The room, same for every creator beat' },
                insert: { type: 'string', description: 'What the silent product shot shows' },
              },
              required: ['kind', 'role', 'line', 'action', 'camera', 'setting', 'insert'],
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

const MAX_LINE_WORDS = 12;

export const BEAT_ROLES = ['hook', 'problem', 'turn', 'proof', 'detail', 'cta', 'insert'];

// The arc, in order, for a creator beat that did not name its own place in it.
const ARC_AFTER_HOOK = ['problem', 'turn', 'proof', 'proof', 'detail'];

function roleFor(beat, creatorIndex, creatorCount) {
  if (beat?.kind === 'insert') return 'insert';
  const given = String(beat?.role || '').toLowerCase();
  if (BEAT_ROLES.includes(given) && given !== 'insert') return given;
  if (creatorIndex <= 0) return 'hook';
  if (creatorIndex >= creatorCount - 1) return 'cta';
  return ARC_AFTER_HOOK[Math.min(creatorIndex - 1, ARC_AFTER_HOOK.length - 1)];
}

// Eight to ten shots is the shape of every ad: the film is built from quick
// action shots with one voiceover running across all of them.
export function beatCount(seconds) {
  return Math.min(10, Math.max(8, Math.round(Number(seconds || 40) / 5)));
}

export function directorPrompt({ product, brand, creator, format, casting, seconds, words, hasPhotos }) {
  const brief = product?.brief || {};
  const count = beatCount(seconds);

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
      ? `The user auditioned this line: "${casting.line}". Use it word for word as beat 1 of the first ad if it fits the rules, otherwise write the closest line that does.`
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
- Each ad is exactly ${count} shots of five seconds: ${count * 5} seconds in total.
- The creator never speaks to camera. Every creator shot is a physical action with the product in their hands, and that shot's line is what the voiceover says over it.
- Every shot is the creator doing something with the product: there is no silent product insert anywhere in the ad.
- Name each beat's role: hook, then problem or doubt, then turn, then proof, then the call to action in the last shot.
- Each line is ${MAX_LINE_WORDS} words or fewer and never fewer than eight, so the read fills its five seconds and the voiceover runs the whole film. The whole read is about ${words} words.
- One room for every creator shot in an ad, named in the setting field exactly the same way each time.
- action is a physical, filmable thing the hands do with the product. camera names the framing. insert describes one silent product shot.
- No emoji, no hashtags, no capitalised shouting.`;
}

export function criticPrompt(raw) {
  return `You are the senior creative director reviewing four finished UGC ad beat sheets before they are filmed. Be severe.

${PLAYBOOK}

THE DRAFTS
${JSON.stringify(raw, null, 1)}

For each ad, find the single weakest beat — a hook that could open any ad, a line over twelve words, a line that sounds like ad copy, a flat action, an insert in the wrong place, a claim the brief cannot support, a call to action that is not in the last beat. Return only the fixes: the ad index, the beat index, the field, and the replacement text. If an ad has no weakness worth fixing, return no fix for it. Do not restructure the ads.`;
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
  const wanted = beatCount(seconds);

  return ads
    .map((ad) => {
      const beats = (Array.isArray(ad.beats) ? ad.beats : [])
        .slice(0, 12)
        .map((beat) => {
          const insert = beat.kind === 'insert';
          return {
            kind: insert ? 'insert' : 'creator',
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
        // spends five seconds with nobody in it and pushes the voiceover out of
        // step with the film, so one is dropped rather than drawn.
        .filter((beat) => beat.kind !== 'insert');

      if (beats.length === 0) return null;

      // Beat one is always the creator speaking: an ad cannot open on an insert.
      if (beats[0].kind !== 'creator') {
        beats[0] = {
          ...beats[0],
          kind: 'creator',
          line: trimWords(ad.alt_hook || beats[0].line || '', MAX_LINE_WORDS),
          insert: '',
        };
      }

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
          duration_s: 5,
          role: beat.role,
          action: beat.action,
          camera: beat.camera,
          setting: beat.setting,
          insert: beat.insert,
        })),
        _beats: beats.length,
        _wanted: wanted,
      };
    })
    .filter(Boolean);
}

// A product insert is silent: one filmable shot of the thing itself, its label
// untouched.
export function brollPrompt(insert) {
  return `${String(insert || 'the product on a clean surface in soft daylight').trim()}. Vertical 9:16 product b-roll, photorealistic, packaging and label exactly as photographed, no people, no cuts, no on-screen text, no added logos. Promotional stickers, badges, price tags and sale flashes that are not printed on the packaging are not in the shot.`;
}

// The beat sheet the render films: one scene per beat, product inserts carrying
// the picture that was already photographed.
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
          seconds: 5,
          photo: image,
          insert,
          prompt: brollPrompt(insert),
          phase: 'clip',
        };
      }

      return {
        kind: 'creator',
        role: scene.role || '',
        seconds: 5,
        line: scene.text || '',
        action: scene.action || '',
        setting: scene.setting || '',
        environment: scene.setting || '',
        framing: scene.camera || '',
        phase: 'clip',
      };
    })
    .filter(Boolean);
}