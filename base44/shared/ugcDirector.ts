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

export const PLAYBOOK = `You are the director of a vertical UGC ad studio. You write a whole ad, beat by beat, before anything is drawn, and an image model and a video model then film exactly what you described. Nothing is read by a separate voice: the creator speaks your lines on camera, one beat at a time, and the beats are shot separately and joined in order.

1. WHAT THE AD IS
A 9:16 phone video built from beats of exactly five seconds. A beat is either the creator talking to the lens or a silent product insert cut into the film. Together the beats run the whole ad. The picture changes every five seconds; the thought does not.

2. THE FIRST FIVE SECONDS
Beat 1 is the creator, already mid-thought, looking straight into the lens. No greeting, no "hey guys", no "so I tried", no brand name, no "in this video". The first line must be specific enough that it could not open an ad for any other product. Pick one hook family per ad and make each of the ads use a different one:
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
Hook in beat 1. Then the problem or the doubt, then the turn (what the product is), then proof (what it does, shown), then the call to action in the LAST beat. Never end on an insert. Rough shape:
- 10 seconds / 2 beats: hook, then the turn plus the call to action.
- 15 seconds / 3 beats: hook, turn, call to action.
- 20 seconds / 4 beats: hook, turn, proof, call to action.
- 30 seconds / 6 beats: hook, doubt or problem, turn, proof, proof detail, call to action.
- 45-60 seconds: the same arc, more proof beats, the call to action still last.

The arc is the ad. Every beat advances the thought: something stated, something doubted, something turned, something shown, something asked. A beat that only repeats "and another thing it does" is filler and is cut. Name each beat's place in the arc in its role field.

4. THE TALK TRACK
- Spoken English with contractions. Second person. Present tense.
- Twelve words or fewer per creator beat. That is a hard limit: the creator has five seconds and has to sound unhurried.
- One idea per beat. Never two benefits in one sentence.
- No stage directions, no camera notes, no emoji, no hashtags, no all caps.
- No superlatives stacked ("the best, most amazing"). One claim, plainly.
- Never claim the creator personally uses, used or bought the product, and never invent a personal result. The creator is synthetic; the ad never says so and never fakes a testimonial.
- The whole read has to make sense if you hear it with your eyes closed.

5. WHAT THE PICTURE DOES
- The creator does not teleport. Every creator beat is the same person, in the same room, in the same clothes and the same light: one home, filmed in one sitting. Only the framing changes (closer, wider, product held higher). This continuity is what makes it feel like one video rather than a slideshow.
- Vary the framing across beats and name it: chest-up at arm's length, closer shoulders-up leaning in, slightly wider so the room shows, product held up toward the lens.
- The action line is physical and filmable in five seconds: what the hands do, where the eyes go, the expression. "Turns the tub so the label faces the lens, small laugh" — never "explains the benefits". The creator always talks straight to the lens: never to a mirror, never holding a phone, never to someone else in the room.
- The ad is the person talking. The product is already in their hand on every creator beat, so a silent insert is punctuation, not the body of the ad: most ads carry ONE insert, and two only when the ad runs 45 seconds or longer. Never in beat 1, never two in a row. Give each one a single filmable subject: the packshot on a real surface, an extreme macro of the label, a hand turning the product, the product in the place it actually lives.
- Never cut to the same product shot twice. An insert earns its five seconds by showing something the talking beats cannot: the texture, the label, the thing in use.
- Nothing in frame but the creator and the product: no phone, no mirror, no reflection, no second person, no on-screen text.

6. PRODUCT AND CLAIMS
- The product is exactly as photographed. Never describe new text, a new colourway, a different size or a variant that is not in the brief.
- Never invent a statistic, study, award, certification, review, ingredient or price. A number appears only if the brief states it.
- Medical, health, earnings and financial claims only where the brief states them, in the brief's own terms.
- Respect the brand's banned words and tone.

7. THE CALL TO ACTION
One action, concrete, low friction, eight words or fewer, spoken by the creator in the last beat. Name the thing to do ("Grab the travel size before your flight"), never two asks. If the price is in the brief and it is a strong one, the call to action may carry it.

8. BEFORE YOU ANSWER, CHECK EVERY AD
- Could the hook open an ad for something else? Rewrite it.
- Any creator beat over twelve words? Cut it.
- Any insert first, two inserts in a row, or more than one insert in a 30 second ad? Cut back to one and let the creator carry the ad.
- Any two ideas in one beat? Split or drop one.
- Any claim, number or award the brief does not support? Delete it.
- Does it end on the creator saying the call to action? If not, fix the order.
- Does the read sound like a person talking, or like ad copy? Make it sound like a person.
- Any action that needs a mirror, a phone, a reflection or a second person? Rewrite it.`;

export const EXEMPLARS = `Two 30-second ads written to this standard. Notice the hook specificity, the twelve-word beats, one room throughout, and the inserts placed between talking beats.

AD A — magnesium sleep drink (6 beats)
beat 1 creator | setting: bedroom, warm lamp behind | camera: chest-up at arm's length
  line: "I stopped taking melatonin because of how groggy it made me."
  action: holds the tub at chest height, small shake of the head
beat 2 creator | same room, closer | camera: shoulders-up, leaning in
  line: "This is just magnesium and glycine. It tastes like grapefruit."
  action: turns the tub so the label faces the lens
beat 3 insert: the tub standing on a nightstand beside a lamp, warm evening light, one slow push in
beat 4 creator | same room, slightly wider | camera: chest-up, product held higher
  line: "Twenty minutes in, my shoulders drop. That is the whole feeling."
  action: rolls one shoulder, exhales, half smile
beat 5 insert: extreme macro of the powder stirred into a glass of water, real texture, soft daylight
beat 6 creator | same room, closer | camera: shoulders-up
  line: "Third month in. I am not going back. Grab it before it sells out."
  action: taps the lid twice, looks back to the lens

AD B — silicone dish brush (6 beats)
beat 1 creator | setting: kitchen, counter behind, morning window light | camera: chest-up
  line: "My sponge was the grossest thing in my kitchen."
  action: holds the brush up beside her face, eyebrow raised
beat 2 creator | same room, closer | camera: shoulders-up
  line: "This one has a scraper on the back and a suction base."
  action: flips it over to show the scraper
beat 3 insert: extreme macro of the scraper lifting dried sauce off a plate, real texture
beat 4 creator | same room, wider | camera: chest-up, both hands in frame
  line: "Rinse it, stick it to the sink, done."
  action: mimes the rinse, sets it down
beat 5 insert: the brush standing on a wet sink base in a real kitchen, daylight from one side
beat 6 creator | same room, closer | camera: shoulders-up
  line: "Four dollars. Your sponge cost more than that."
  action: small shrug, holds the brush to the lens`;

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
                line: { type: 'string', description: 'Spoken words, empty for an insert' },
                action: { type: 'string', description: 'What the creator physically does' },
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

export function beatCount(seconds) {
  return Math.min(12, Math.max(2, Math.round(Number(seconds || 30) / 5)));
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

  return `You are writing the full 30-second-class user generated video ads for this product. Return JSON only, in the schema given.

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
- Each ad is exactly ${count} beats of five seconds: ${count * 5} seconds in total.
- ${hasPhotos ? 'One silent product insert in the ad, placed after the turn, never first and never two in a row. Every other beat is the creator talking: this is their story, told to the lens, with the product in their hand.' : 'There are no product photos, so every beat is the creator talking and no beat is an insert.'}
- Name each beat's role: hook, then problem or doubt, then turn, then proof, then the call to action in the last beat.
- Creator beats carry ${MAX_LINE_WORDS} words or fewer. The whole read is about ${words} words.
- One room for every creator beat in an ad, named in the setting field exactly the same way each time.
- action is physical and filmable in five seconds. camera names the framing. insert describes one silent product shot.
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
        // One insert is punctuation in a short ad and two in a long one. A draft
        // that keeps cutting away to the product is trimmed back to the arc.
        .filter(
          (() => {
            const cap = Math.round(Number(seconds) || 30) >= 45 ? 2 : 1;
            let seen = 0;
            return (beat) => {
              if (beat.kind !== 'insert') return true;
              seen += 1;
              return seen <= cap;
            };
          })()
        );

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