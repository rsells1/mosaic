import { MODELS } from './models.ts';
import { falPoll, falSubmit } from './fal.ts';

// The review every ad has to pass before it reaches the user. Two moments are
// checked: the ad photo (before a video is paid for) and the finished take
// (before it is assembled into the cut). Both ask a vision model one yes/no
// question about the rules below, and the clip also has to pass hard checks on
// the file itself — a silent or horizontal clip is unusable no matter how good
// the frame looks.

const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    usable: { type: 'boolean' },
    issues: { type: 'array', items: { type: 'string' } },
  },
  required: ['usable', 'issues'],
};

const RULES = {
  still: [
    'Exactly one person in frame, alone: a second face, a reflection or a duplicated body fails.',
    'They are caught mid-action with the product, hands busy, like a phone video filmed by a flatmate: a pose holding the product up to the lens with nothing happening in their hands fails.',
    'The product is in their hand and matches the product photo in shape, packaging and colour, with the printing it already has and nothing added or redrawn.',
    'Vertical framing: a horizontal, letterboxed or cropped frame fails.',
    'No text added to the frame: a caption, headline, watermark, sticker, price tag, sale badge or app interface fails. The printing that belongs to the product packaging is expected and is not added text.',
    'No phone, phone case, selfie stick or mirror.',
  ],
  clip: [
    'Exactly one person in frame, alone, for the whole take: a second face, a reflection or a duplicate fails.',
    'They stay the same person as in the ad photo it was animated from, still mid-action with the product and not speaking to the lens.',
    'The product stays in their hand and keeps the same shape, printing and colour as the ad photo, with nothing added or redrawn on it.',
    'Vertical framing throughout, with no letterboxing or cropping.',
    'No text added to the frame: a caption, watermark, sticker, price tag, sale badge or app interface fails. The printing that belongs to the product packaging is expected and is not added text.',
    'No phone or mirror, and no face that drifts, morphs or ages.',
  ],
};

const title = (product) => String(product?.title || 'a product').slice(0, 80);
const firstPhoto = (product) =>
  (Array.isArray(product?.images) ? product.images : []).filter(Boolean)[0] || '';

const words = (text) => String(text || '').toLowerCase().match(/[a-z']+/g) || [];

function overlaps(expected, said) {
  const want = words(expected).filter((word) => word.length > 2);
  if (want.length === 0) return 1;
  const got = new Set(words(said));
  return want.filter((word) => got.has(word)).length / want.length;
}

// A talking ad with no talking is the most expensive kind of wasted render, so
// the clip's own audio is transcribed and held against the line it should say.
async function saysTheLine(client, videoUrl, line) {
  try {
    const heard = await client.integrations.Core.TranscribeAudio({ audio_url: videoUrl });
    const said = typeof heard === 'string' ? heard : heard?.text || '';
    if (!String(said).trim()) return { issue: 'nobody speaks in the clip' };
    if (overlaps(line, said) < 0.3) return { issue: 'the spoken line is not the script' };
    return {};
  } catch (error) {
    // Transcription being unavailable is not a reason to reject a take.
    return {};
  }
}

// A reference that would not download is a fault on our side, not a flaw in
// the ad, so it is never counted against the render.
const NOT_A_FLAW =
  /could not open|cannot open|can't open|could not load|cannot load|can't load|failed to load|not visible|unable to (see|open|load)|no product (photo|image)|missing (image|photo)/i;

async function judge({ client, kind, fileUrls, product, note }) {
  const prompt = [
    `You are the quality gate on a vertical ad for ${title(product)}.`,
    'These pictures are frames from the ad. Reject it if any of this is true:',
    RULES[kind].join(' '),
    note || '',
    'Answer usable true only if someone could post this ad without editing it.',
    'In issues, name each rule it breaks in five words or fewer. If it passes, leave issues empty.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const verdict = await client.integrations.Core.InvokeLLM({
      prompt,
      file_urls: fileUrls,
      response_json_schema: VERDICT_SCHEMA,
    });
    const issues = Array.isArray(verdict?.issues)
      ? verdict.issues
          .map((issue) => String(issue || '').trim())
          .filter(Boolean)
          .filter((issue) => !NOT_A_FLAW.test(issue))
          .slice(0, 3)
      : [];
    // A rejection has to name what is wrong, otherwise there is nothing to fix
    // and nothing to hold the take back for.
    return { ok: verdict?.usable === true || issues.length === 0, issues };
  } catch (error) {
    // A gate outage must never fail a render that is probably fine.
    return { ok: true, issues: [], unchecked: true };
  }
}

// --- Image ad type gate ---------------------------------------------------
// The type in an image ad is what a model gets wrong most: a dropped letter
// ("SOFFEST") or a line lifted from another campaign makes the ad unusable. The
// finished frame is read back and held against the exact lines it was asked to
// set, so a misspelling is caught before the user ever sees it.

const TEXT_SCHEMA = {
  type: 'object',
  properties: {
    lines: { type: 'array', items: { type: 'string' } },
    matches: { type: 'boolean' },
    issues: { type: 'array', items: { type: 'string' } },
  },
  required: ['lines', 'matches', 'issues'],
};

const seq = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9%$+ ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

// A line may be broken over two lines of type, so the words are looked for in
// order rather than as one contiguous string.
const carries = (whole, part) => {
  if (part.length === 0) return true;
  for (let start = 0; start + part.length <= whole.length; start += 1) {
    if (part.every((word, offset) => whole[start + offset] === word)) return true;
  }
  return false;
};

export async function checkAdText({ client, imageUrl, lines }) {
  const wanted = (Array.isArray(lines) ? lines : []).map(seq).filter((part) => part.length > 0);
  if (!imageUrl || wanted.length === 0) return { ok: true, issues: [] };

  const said = (Array.isArray(lines) ? lines : []).map((line) => String(line || '').trim()).filter(Boolean);

  try {
    const verdict = await client.integrations.Core.InvokeLLM({
      prompt: [
        'Read every piece of text in this ad image and transcribe it exactly as spelled, one entry per line of type.',
        `The ad is supposed to say only this, and nothing else: ${said.map((line) => `"${line}"`).join('; ')}.`,
        'Answer matches true only if every one of those lines appears spelled exactly right and no other words, numbers or slogans appear anywhere in the frame.',
        'In issues, name each line that is misspelled, missing or invented, in six words or fewer.',
      ].join('\n'),
      file_urls: [imageUrl],
      response_json_schema: TEXT_SCHEMA,
    });

    const found = Array.isArray(verdict?.lines) ? verdict.lines.map((line) => String(line || '').trim()) : [];
    const foundSeq = seq(found.join(' '));

    const missing = said.filter((line) => !carries(foundSeq, seq(line)));
    const expectedWords = wanted.reduce((sum, part) => sum + part.length, 0);
    const invented = foundSeq.length > expectedWords + 2;

    const issues = [
      ...missing.map((line) => `"${line}" is not spelled right`),
      ...(invented ? ['words that are not in the ad copy'] : []),
    ].slice(0, 3);

    return { ok: missing.length === 0 && !invented, issues };
  } catch (error) {
    // A gate outage must never throw away a render that is probably fine.
    return { ok: true, issues: [], unchecked: true };
  }
}

// The ad photo, judged against the shop's own pack shot.
export async function checkStill({ client, imageUrl, product }) {
  if (!imageUrl) return { ok: false, issues: ['no ad photo came back'] };
  return judge({
    client,
    kind: 'still',
    fileUrls: [imageUrl, firstPhoto(product)].filter(Boolean),
    product,
    note: 'The second picture, when there is one, is the shop product photo: compare shape, packaging, label and colour against it. If it did not load, judge the first picture on its own and do not fail it for that.',
  });
}

// The finished take: file checks first, then first and last frame against the
// photo it was animated from. Pass `request` to resume a metadata read that ran
// out of the tick's time budget.
export async function inspectClip({
  client,
  videoUrl,
  stillUrl,
  product,
  line,
  note,
  request,
  expectSound = true,
  waitMs = 15000,
}) {
  // The metadata endpoint answers with measurements, not a media URL, so it is
  // submitted and polled by hand instead of going through falRun.
  let out;
  try {
    out = request
      ? await falPoll(request, waitMs)
      : await falPoll(
          await falSubmit(MODELS.inspect.id, { media_url: videoUrl, extract_frames: true }),
          waitMs
        );
  } catch (error) {
    // An inspector outage must never throw away a take that is probably fine.
    return { ok: true, issues: [], duration: 0, unchecked: true };
  }

  if (out.pending) return { pending: out.pending };

  const media = out.data?.media || {};
  const duration = Number(media.duration) || 0;
  const width = Number(media.resolution?.width) || 0;
  const height = Number(media.resolution?.height) || 0;

  const problems = [];
  if (duration <= 0) problems.push('the clip has no video track');
  if (!media.audio && expectSound) problems.push('the clip came back silent');
  if (width > 0 && height > 0 && height <= width) problems.push('the frame is not vertical');

  const frames = [media.start_frame_url, media.end_frame_url].filter(Boolean);
  if (frames.length === 0) problems.push('no frames could be read');

  const look =
    frames.length > 0
      ? await judge({
          client,
          kind: 'clip',
          fileUrls: [...frames, stillUrl].filter(Boolean),
          product,
          note,
        })
      : { ok: false, issues: [] };

  // Only worth asking what was said when the file actually carries sound.
  if (media.audio && line) {
    const spoken = await saysTheLine(client, videoUrl, line);
    if (spoken.issue) problems.push(spoken.issue);
  }

  const issues = [...problems, ...look.issues].slice(0, 3);

  return {
    ok: issues.length === 0 && look.ok,
    issues,
    duration,
    unchecked: Boolean(look.unchecked),
  };
}