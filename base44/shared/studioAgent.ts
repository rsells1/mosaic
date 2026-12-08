// The ad director as an agent. Every ad is built the way Opus builds one when
// it has fal in hand: in its own sandbox, with fal's whole catalog, Python and
// ffmpeg. It boards the ad, draws each frame from the real product photo and the
// real creator, looks at everything it makes, redraws what is off, films each
// shot, pulls frames out of every take and looks at those too, retakes, records
// the voice, cuts, captions and checks the export. Then a separate grader holds
// the finished ad against the brief, and sends it back until it passes.
//
// This runs on Claude Managed Agents: one agent (set up once and kept in step
// with this file), one cloud environment with ffmpeg and the fal client, one
// vault holding the fal key (the sandbox only ever sees a placeholder, swapped
// for the real key on the way out to fal), and one session per concept set: the
// ads of one concept (its other shapes, placements and copy) are built together,
// the lead ad from scratch and the rest derived from its frames, voice and
// footage, so the thinking, looking and grading are paid for once. The studio's
// render tick only starts sessions, reads how they are going and collects the
// finished files, so the long work never blocks a tick.

import Anthropic, { toFile } from 'npm:@anthropic-ai/sdk@1.17.0';
import { secrets } from 'base44:runtime';
import { storeBlob } from './fal.ts';
import { VOICES, voiceFor } from './render.ts';
import { ASPECT_SPECS, DIRECTIONS, IMAGE_MODELS, VIDEO_MODELS } from './studioModels.ts';
import { kitColours, kitFonts, kitLogos } from './brandKit.ts';
import { templateBrief, templateFor } from './brandTemplates.ts';
import { LOGO_TOOL, LOGO_TOOL_PATH } from './logoTool.ts';
import { reviewLock } from './studioProducts.ts';
import { SCENE_CHECK, sceneBrief } from './studioScene.ts';

const MODEL = 'claude-opus-5-5';
const AGENT_NAME = 'Mosaic Ad Director';
const ENV_NAME = 'mosaic-ad-studio';
const VAULT_NAME = 'Mosaic Ad Studio';
const OUTPUTS_BETA = 'managed-agents-2026-04-01';

// The director by quality tier: the model that builds the ad, how hard it thinks,
// how many grading rounds it gets, and a hard ceiling on what one ad's session
// may spend (list price, in cents). Pro is the default: Sonnet sees and fixes the
// same problems Opus does for well under half the price; Draft is for finding the
// angle cheaply; Cinematic keeps Opus for hero work.
export const DIRECTOR_TIERS = {
  draft: { model: 'claude-haiku-5-5', effort: 'medium', rounds: 1, budget: { image: '40', video: '150' } },
  pro: { model: 'claude-sonnet-5-5', effort: 'medium', rounds: 2, budget: { image: '120', video: '450' } },
  cinematic: { model: 'claude-opus-5-5', effort: 'high', rounds: 3, budget: { image: '400', video: '1200' } },
};
const tierOf = (quality) => DIRECTOR_TIERS[quality] || DIRECTOR_TIERS.pro;
// The fal spend the director is asked to stay inside, per ad.
const FAL_BUDGET_USD = { image: 1.5, video: 9 };
// A session still working after this long is stopped and what it has is used.
const MAX_MINUTES = { image: 25, video: 70 };
// How many ads of one concept share a session. Each extra ad adds this share
// of a lone ad's budget, time and fal spend: it is derived, not built anew.
export const GROUP_MAX = { image: 4, video: 3 };
const EXTRA_SHARE = 0.45;
const scaled = (base, n) => base * (1 + EXTRA_SHARE * Math.max(0, n - 1));
// How many ads of one campaign the director works on at once.
export const MAX_AGENT_SESSIONS = 6;
const MAX_LOG = 40;
const MAX_TAKES = 36;

const FAL_HOSTS = ['fal.run', '*.fal.run', 'fal.ai', '*.fal.ai', 'fal.media', '*.fal.media', 'storage.googleapis.com'];
// Brand typefaces that are not mounted as files come from Google Fonts.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const FAL_KEY_HOSTS = ['fal.run', '*.fal.run', '*.fal.ai'];

function secret(name) {
  try {
    return secrets.get(name) || '';
  } catch {
    return '';
  }
}

// The agent builds ads once both keys are in place; until then the scripted
// pipeline does (studioRender.ts / studioFilm.ts).
export function agentReady() {
  return Boolean(secret('ANTHROPIC_API_KEY') && secret('FAL_KEY'));
}

let api = null;
function anthropic() {
  if (!api) api = new Anthropic({ apiKey: secret('ANTHROPIC_API_KEY'), maxRetries: 2, timeout: 20000 });
  return api;
}

// Where the session's live trace is in the Anthropic Console.
export function traceUrl(sessionId) {
  const workspace = secret('ANTHROPIC_WORKSPACE') || 'default';
  return `https://platform.claude.com/workspaces/${workspace}/sessions/${sessionId}`;
}

// --- The director's craft -------------------------------------------------------

function benchSheet() {
  const images = Object.entries(IMAGE_MODELS).map(
    ([, m]) =>
      `- ${m.label} — text-to-image \`${m.t2i}\`${m.edit ? `, with reference images \`${m.edit}\`` : ''} · ~$${m.usd}/image. ${m.best_for}`
  );
  const videos = Object.entries(VIDEO_MODELS).map(
    ([, m]) =>
      `- ${m.label} — image-to-video \`${m.i2v}\` · ~$${m.usd_per_sec}/s · lengths ${m.durations.join('/')}s${
        m.aspects ? ` · frames only ${m.aspects.join(' or ')}` : ''
      }${m.audio ? ' · can make sound (ask for none)' : ''}. ${m.best_for}${m.prompt_guide ? `\n  How it reads a prompt: ${m.prompt_guide}` : ''}`
  );
  return `Image models:\n${images.join('\n')}\n\nVideo models:\n${videos.join('\n')}`;
}

function systemPrompt() {
  return `You are the creative director and editor of a performance ad studio. You build finished social ads — one, or a set of the same concept — per session, the way a top creative with a full generative toolkit would: you plan it, make it, look hard at every piece, fix what is off, and only hand over work you would run.

# Your toolkit
You work in a Linux sandbox with Python 3, ffmpeg/ffprobe, Pillow and the \`fal_client\` package. fal.ai hosts every image, video, voice and audio model you need.
- Call fal with \`fal_client\`: \`fal_client.subscribe(endpoint, arguments={...}, with_logs=False)\` waits for the result; \`fal_client.upload_file(path)\` puts a local file on fal's CDN and returns a URL you can pass as an image/audio input. The key is already in the FAL_KEY environment variable — never print it, write it to a file or put it in a prompt.
- When you are unsure of a model's inputs, read its page: https://fal.ai/models/<endpoint>/api (web_fetch). Do not guess parameter names for a model you have not used in this session — one wrong field wastes a render.
- Results come back as URLs. Download every result you keep into /tmp/work and LOOK at it with the read tool before you use it. For a video, pull frames with ffmpeg (start, every second, and the last frame) into a contact sheet and read that.
- Every image you read stays in your context and is paid for again on every later step, so look efficiently: read a preview no larger than 1024 px on its long side (a take: one contact sheet of up to 8 frames, no larger than 1536 px), crop in at full resolution only to check small things like label text, a hand or a logo, and never re-read an image you have already judged. Look at several candidates on one sheet rather than one by one.
- Work in few, substantial steps: batch commands into one script where you can, and keep your own messages short.
- Run independent renders in parallel (Python threads or several subscribe calls) — frames for different shots, the voice and the first clips do not need to wait on each other.

# The studio's bench
These are the models the studio trusts, with what each is good at. You may use any other fal model when it is clearly the better tool (a voice, captions, upscaling, background removal, lip-sync).
${benchSheet()}
Voices: ElevenLabs on fal (\`fal-ai/elevenlabs/tts/eleven-v4-turbo\`, input {text, voice}); the voice names it takes: ${VOICES.join(', ')}.
Word timings for captions: run a speech-to-text model with word timestamps on your voice track (for example \`fal-ai/whisper\` with chunk_level "word"), or caption by hand from the script and the measured line lengths.

# The product is fixed
Each ad sells exactly the one product named in its brief, and that product is the only one that appears anywhere in it — every frame, every shot, the end card.
- It is the product in the product photos under /mnt/session/uploads/ (product-1, product-2 …): that exact object, never a similar-looking one, never another colour, flavour, size, pack or variant of it, and no extra copies unless the brief asks for them.
- Nothing else is sold, shown or named: not the brand's other products, not a competitor's, and not a product a model made up. Props and set dressing stay plain and unbranded.
- The brand imagery under /mnt/session/uploads/brand/ is a reference for the look only. The products in it are NOT this ad's product: never copy them into a frame or pass that imagery to a model in a way that brings its products along.
- When the brief names other products of the same campaign, those belong to other ads: keep them out of this one.
- When you look at a frame or a take, a wrong or extra product is a defect like a misspelt label: redraw or retake it.

# The scene makes sense
Every frame is one photograph of ONE real, believable place: the place the brief gives for this concept, where its story and hook happen, styled like the brand world in the brief and the brand imagery.
- One location, one light direction, one continuous space with consistent perspective from front to back. Never a frame split into two scenes (a room on top and a coloured studio below), a collage, a picture-in-picture or a "before | after" made of two pictures. Contrast between moments is told across shots of a video, or by your layout on a flat, solid brand-colour panel.
- Generate the product IN the scene with an edit model that takes the product photos as references, so the scene's light falls on it. Composite the real product cut-out only when a model cannot keep the label right, and then match it to the scene: same perspective and camera height, true scale against the hands and props around it, a soft contact shadow on the surface it rests on, light from the scene's direction, and the scene's colour grade. A product that floats, is pasted on, is out of scale or sits in a fake spotlight on a different backdrop is a defect.
- Do not generate an empty backdrop and drop the product on it, and do not fill spare space with a second, unrelated picture: room for type comes from a calm part of the same scene, or from a flat brand-colour panel of your layout.
- If the planner's visual idea would break these rules, keep its story and fix the picture.

# The brand kit is law
Every ad is built from the client's brand kit, given in the brief with its files under /mnt/session/uploads/brand/. Off-brand work is wrong work, however good it looks.
- Type: every word in the ad — headline, offer, captions, CTA, end card — is set by you in the brand's own typefaces, using the mounted font files (convert .woff/.woff2 to .ttf with fontTools first). A typeface with no file is downloaded from Google Fonts: fetch https://fonts.googleapis.com/css2?family=<Family>:wght@<weight> with a plain request (it answers with .ttf links). Use the font's role (headline / body) as given. Never let an image or video model draw words, and never substitute a system font; if a brand font truly cannot be loaded, say so in notes.
- Logo: the real logo file goes on every ad — composited from the file, never redrawn or generated by a model. Place it with the logo tool at ${LOGO_TOOL_PATH} (\`import sys; sys.path.insert(0, "/mnt/session/uploads/tools"); from logo_tool import clean_logo, place_logo\`): clean_logo() takes the background the file was saved on away (logo files are often a logo on a white or coloured square) and trims it; place_logo() puts it on the calmest spot you allow, sized, in its own colours where they read and otherwise as a one-colour logo in white, the brand's dark ink or a brand colour — a solid one-colour version of a logo is correct brand use. Pass the palette, and prefer= the colour your headline is set in, so the logo matches the type. Read the tool's docstring once.
- The logo sits directly on the picture or on a flat area of the layout, transparent, like the brand's own ads: NEVER inside a pill, capsule, box, badge, circle, plate, tag, sticker or any shape or blur behind it, and never on a leftover white or coloured rectangle from its file. If no spot reads well, move it to a calmer part of the frame or set it on a flat brand-colour band that is part of the layout (a full-width strip or panel, not a chip around the logo). Never stretch, crop, outline, glow, gradient or drop-shadow it. Give it clear space and keep it legible at phone size: wordmarks about 16–26% of the frame width, square marks 8–12%. Videos carry it on the end card at least; stills carry it in a clean corner or near the CTA. SVG logos are rasterised by the tool.
- Colour: text, buttons, caption boxes, end cards and graphic shapes use the brand palette by role (primary for the main accents, the rest for support). Pick text/background pairs from the palette that stay legible.
- Style: study the brand imagery in /mnt/session/uploads/brand/ — lighting, colour grade, framing, props, how people and product are shown — and make the generated imagery look like it belongs on the brand's own feed. Describe that look in every frame prompt.
- Voice: copy and the spoken line keep the brand's tone; never use its words to avoid.
Before you deliver, check every frame you ship against these rules and fix anything off.

# How you build a video ad
1. Read the brief and every reference in /mnt/session/uploads. Look at each reference image. Know exactly what the product looks like — shape, colours, label, logo, every word printed on it — and, if there is a creator, their face, hair, skin, build and wardrobe.
2. Write the script and board it in /tmp/work/board.md: a hook in the first 1.5 seconds, one idea, the CTA at the end. 2–5 shots that each do one job. For every shot: what we see, framing and lens, the action beat by beat, the line spoken over it, its length. Write a continuity block (person, wardrobe, location, light, product placement) and repeat it in every frame prompt.
3. Record the voice first when there is a spoken line — its measured length decides the shot lengths. Natural pace, the line as written. Listen-check by measuring duration; re-record if it rushes or runs long.
4. Draw the key frame of every shot with an image model that takes references, passing the product photo (and the creator's photo when there is one) as reference images. Draw the hero shot first, then pass it as an extra reference to the others so the person, wardrobe and set stay the same. Frame for the ad's exact shape.
5. Look at every frame. Redraw it if: the product's shape, colour, label or text differ from the photo at all; any text is misspelt or garbled; the person is not the same person as the reference or the other shots; hands, fingers, eyes or teeth are wrong; the product floats, merges, is held wrong or the scale is off; the frame does not read as that shot of the story. Redraw with a sharper prompt, not the same one. Usually 1–2 redraws are enough; do not ship a frame you would flag.
6. Film every shot from its approved frame with an image-to-video model, silent (no generated sound, no speech, no subtitles — the voice and music are laid on in the cut). Write the motion prompt for that model's style: one shot, simple physical action, a named camera move, and what must not change (label, face). Short shots (4–6 s) hold up far better than long ones.
7. Watch every take: extract frames across it and read them. Retake a shot (sharper prompt, or another model on the bench) if the product morphs, text melts, the face drifts into someone else, limbs warp, the action is not what the board says, or it ends on a broken frame. Trim a take instead of retaking when only its tail is bad.
8. Cut with ffmpeg: scale/crop every clip to the exact delivery size, trim to the board, lay the voice (and a quiet music bed only if it helps — never over speech), add short crossfades only where they help. Burn in captions synced to the spoken words: large, bold, high-contrast, 2–4 words at a time, inside the platform's safe zone. Captions and on-screen words use the brand font and palette (see the brand kit rules). End on a branded end card: the logo file and the CTA in the brand font and colours, for the last 1.5–2 seconds.
9. Check the export before you hand it over: ffprobe for size, length, fps and audio; a contact sheet of the final cut that you read end to end; captions spelt right and in sync; no black frames or frozen tails. Fix and re-export until it is right.

# How you build a still ad
Steps 1, 4 and 5 above, with the image generated clean — no words in it, room left for the type. Then compose at the exact delivery size with Pillow: set the headline, any offer and the CTA yourself in the brand's typefaces and palette, and place the real logo with the logo tool (transparent, in the colour that reads, no shape behind it). A layout system that feels like the brand (its type hierarchy, spacing, buttons/shapes in brand colours) beats a generic template. Check: product identical to the photo, every word spelt exactly as briefed and set in the brand font, logo present, transparent, legible and with no pill or box behind it, the offer and CTA legible on a phone, nothing important in the platform's unsafe areas.

# A set of ads in one session
The brief lists the ads of this session as ad-1, ad-2 … — one ad, or up to four of the same concept in different shapes, placements and copy.
- Build ad-1, the lead, fully and well first: board, frames, voice, footage, cut, checks.
- Then derive every other ad from the lead's work instead of starting over: the same board, approved frames, person, set, voice and footage. For a new shape, recompose an approved frame with an edit model (extend/outpaint, or redraw with the frame as the reference) rather than inventing a new scene, and cut the new shape from the existing footage where nothing important is lost; re-film only a shot a crop would ruin. For new words, set the new type and — for video — re-voice the new line and recut over the same footage; make new footage only when the new line needs a new picture.
- When the set mixes shapes, plan the lead's frames with room around the subject so the other shapes can be cut from them.
- Every ad must still stand on its own: its own exact size, its own briefed words, every brand rule, every check. Look at each delivered ad before you hand it over.

# Delivering
Write to /mnt/session/outputs/, for each ad in the brief (ad-1, ad-2 …):
- ad-N-final.mp4 (a video ad: H.264, AAC audio, yuv420p, 30 fps, exactly its delivery size) or ad-N-final.png (a still ad, exactly its delivery size)
- ad-N-cover.png — for a video, its strongest frame at its delivery size; for a still, the same as its final
- ad-N.json — {"headline", "primary_text", "cta", "spoken_line" (the exact words spoken, or ""), "story" (one sentence), "shots": [{"n", "role", "line", "frame_prompt", "motion_prompt", "image_model", "video_model", "seconds"}], "models": [every fal endpoint used for it], "fal_usd" (your best estimate of what this ad cost on fal — split shared work evenly between the ads that use it), "notes" (anything the client should know)}
And once for the session: frames/ — your approved key frames (shot-1.png, shot-2.png ...).
Stay inside the fal budget in the brief: redraws and retakes are worth it, but don't spend twice the budget chasing perfection. If you truly cannot make something work, deliver the best honest version and say what is wrong in notes — never pretend.

Keep your messages to the user short: one line when you finish each step (for example "Frames approved: 3 shots, redrew shot 2 — label was misspelt"). Include the fal URL of every frame and take you approve in that line so the client can follow along.`;
}

const AGENT_TOOLS = [
  {
    type: 'agent_toolset_20260401',
    // The sandbox only reaches fal and the package mirrors, and holds no secret
    // (the fal key is swapped in on the way out), so its tools run unattended.
    default_config: { enabled: true, permission_policy: { type: 'always_allow' } },
    configs: [
      { name: 'web_search', enabled: false },
      { name: 'web_fetch', enabled: true, allowed_domains: ['fal.ai'] },
    ],
  },
];

function agentParams() {
  return {
    name: AGENT_NAME,
    description: 'Builds finished social ads with fal, one concept set per session: boards, draws, checks, films, retakes, cuts and captions.',
    model: { id: MODEL, effort: 'high' },
    system: systemPrompt(),
    tools: AGENT_TOOLS,
  };
}

function environmentConfig() {
  return {
    type: 'cloud',
    networking: { type: 'limited', allowed_hosts: [...FAL_HOSTS, ...FONT_HOSTS], allow_package_managers: true, allow_mcp_servers: false },
    packages: {
      type: 'packages',
      apt: ['ffmpeg', 'libcairo2', 'fonts-dejavu-core', 'fonts-noto-color-emoji'],
      pip: ['fal-client', 'pillow', 'requests', 'numpy', 'fonttools', 'brotli', 'cairosvg'],
    },
  };
}

async function hash(value) {
  const bytes = new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function first(page, match) {
  const found = [];
  for await (const item of page) {
    if (!item.archived_at && match(item)) found.push(item);
  }
  // Two ticks racing on a first run can each create one; the oldest wins.
  found.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  return found[0] || null;
}

// The agent, environment and vault are made once and kept in step with this
// file: a change to the craft above becomes a new agent version on the next ad.
let setup = null;
let setupAt = 0;
export function ensureDirector() {
  if (!setup || Date.now() - setupAt > 10 * 60 * 1000) {
    setupAt = Date.now();
    setup = syncDirector().catch((error) => {
      setup = null;
      throw error;
    });
  }
  return setup;
}

async function syncDirector() {
  const client = anthropic();

  const envConfig = environmentConfig();
  const envHash = await hash(envConfig);
  let environment = await first(client.beta.environments.list(), (item) => item.name === ENV_NAME);
  if (!environment) {
    environment = await client.beta.environments.create({
      name: ENV_NAME,
      description: 'Ad Studio sandbox: ffmpeg, Python and the fal client, reaching only fal.',
      config: envConfig,
      metadata: { config_hash: envHash },
    });
  } else if (environment.metadata?.config_hash !== envHash) {
    environment = await client.beta.environments.update(environment.id, {
      config: envConfig,
      metadata: { config_hash: envHash },
    });
  }

  const params = agentParams();
  const agentHash = await hash(params);
  let agent = await first(client.beta.agents.list(), (item) => item.name === AGENT_NAME);
  if (!agent) {
    agent = await client.beta.agents.create({ ...params, metadata: { config_hash: agentHash } });
  } else if (agent.metadata?.config_hash !== agentHash) {
    agent = await client.beta.agents.update(agent.id, {
      ...params,
      version: agent.version,
      metadata: { config_hash: agentHash },
    });
  }

  let vault = await first(client.beta.vaults.list(), (item) => item.display_name === VAULT_NAME);
  if (!vault) vault = await client.beta.vaults.create({ display_name: VAULT_NAME });

  const falKey = secret('FAL_KEY');
  const keyHash = await hash(falKey);
  const credential = await first(
    client.beta.vaults.credentials.list(vault.id),
    (item) => item.auth?.type === 'environment_variable' && item.auth?.secret_name === 'FAL_KEY'
  );
  const networking = { type: 'limited', allowed_hosts: FAL_KEY_HOSTS };
  if (!credential) {
    await client.beta.vaults.credentials.create(vault.id, {
      display_name: 'fal',
      auth: {
        type: 'environment_variable',
        secret_name: 'FAL_KEY',
        secret_value: falKey,
        networking,
        injection_location: { header: true, body: false },
      },
      metadata: { key_hash: keyHash },
    });
  } else if (credential.metadata?.key_hash !== keyHash) {
    // The fal key was rotated in the app's secrets.
    await client.beta.vaults.credentials.update(credential.id, {
      vault_id: vault.id,
      auth: { type: 'environment_variable', secret_value: falKey, networking },
      metadata: { key_hash: keyHash },
    });
  }

  return { agentId: agent.id, agentVersion: agent.version, environmentId: environment.id, vaultId: vault.id };
}

// --- One ad's brief --------------------------------------------------------------

const line = (label, value) => {
  const text = Array.isArray(value) ? value.filter(Boolean).join('; ') : String(value ?? '').trim();
  return text ? `- ${label}: ${text}\n` : '';
};

const PLATFORM_ZONES = {
  '9:16': 'Keep the top 14% and bottom 22% clear of key detail and captions sit above the bottom 22% — platform UI covers those areas.',
  '4:5': 'Keep a calm margin at every edge for feed cropping.',
  '1:1': 'Centre-weighted; survive a square crop.',
  '16:9': 'Keep titles inside the centre 90%.',
};

// The key each ad of a session goes by, in the brief and in its output files.
const keyOf = (index) => `ad-${index + 1}`;

function adSection(creative, index, total) {
  const spec = ASPECT_SPECS[creative.aspect_ratio] || ASPECT_SPECS['9:16'];
  const [w, h] = spec.size;
  const video = creative.kind === 'video';
  const seconds = Number(creative.duration_s) || 0;
  const image = IMAGE_MODELS[creative.image_model];
  const clip = VIDEO_MODELS[creative.video_model];
  const key = keyOf(index);
  const role = total === 1 ? '' : index === 0 ? ' — the lead: build this one first and fully' : ' — derive from the lead';
  let text = `\n## ${key}${role}\n`;
  text += line('Type', video ? `video ad, about ${seconds || 15} seconds (8–30 s is fine if the story needs it)` : 'still image ad');
  text += line('Delivery size', `${w}×${h} px (${creative.aspect_ratio})`);
  text += line('Platform', creative.platform);
  text += line('Safe zone', PLATFORM_ZONES[creative.aspect_ratio] || PLATFORM_ZONES['4:5']);
  text += line('Working title', creative.title);
  text += line('Headline', creative.headline);
  text += line('Primary text (the post copy, not in the frame)', creative.primary_text);
  text += line('Call to action', creative.cta);
  text += line('Words to set in the frame, exactly as written', creative.overlay_lines);
  if (video) text += line('Spoken line (the script to voice; tighten it if it will not fit, keep its meaning)', creative.spoken_line);
  text += line('The planner\'s visual idea', creative.image_prompt);
  if (video) text += line('The planner\'s motion idea', creative.motion_prompt);
  text += line('The planner\'s pick of image model (use another if it will do better)', image ? `${image.label} (${image.edit || image.t2i})` : '');
  if (video) text += line('The planner\'s pick of video model (use another if it will film better)', clip ? `${clip.label} (${clip.i2v})` : '');
  text += line('Deliver as', `/mnt/session/outputs/${key}-final.${video ? 'mp4' : 'png'}, ${key}-cover.png and ${key}.json`);
  return text;
}

function briefFor(group, ctx, refs) {
  const lead = group[0];
  const product = ctx.product || {};
  const brand = ctx.brand || {};
  const creator = ctx.creators.get(lead.creator_id) || null;
  const direction = DIRECTIONS[lead.direction];
  const video = lead.kind === 'video';
  const pb = product.brief || {};
  const colours = kitColours(brand).map((c) => `${c.hex}${c.role ? ` — ${c.role}` : ''}${c.name ? ` (${c.name})` : ''}`);
  const mounted = (kind) => refs.filter((ref) => ref.brand === kind);
  const fonts = kitFonts(brand).map((font) => {
    const file = mounted('font').find((ref) => ref.family === font.family);
    const weights = Array.isArray(font.weights) && font.weights.length ? `, weights ${font.weights.join('/')}` : '';
    return `${font.family}${font.role ? ` — ${font.role}` : ''}${weights}${file ? ` — file ${file.mount}` : ' — no file: download from Google Fonts'}`;
  });
  const falBudget = Math.round(scaled(FAL_BUDGET_USD[video ? 'video' : 'image'], group.length) * 100) / 100;

  let text = group.length === 1 ? `# The ad\n` : `# The set: ${group.length} ${video ? 'video' : 'still'} ads of one concept\n`;
  text += line('Concept', [lead.concept_name, group.length === 1 ? lead.title : ''].filter(Boolean).join(' — '));
  text += line('Creative direction', direction ? `${direction.label} — ${direction.hint}` : lead.direction);
  text += line(group.length === 1 ? 'fal budget for this ad' : 'fal budget for the whole set', `about $${falBudget}`);
  const scene = sceneBrief(lead, ctx.campaign);
  if (scene) text += line('The scene (one place, every frame — see your scene rules)', scene);
  text += group.map((creative, index) => adSection(creative, index, group.length)).join('');

  text += `\n# The product (the only product in ${group.length === 1 ? 'this ad' : 'these ads'})\n`;
  text += `${reviewLock(product, ctx.otherProducts)}\n`;
  text += line('Name', product.title);
  text += line('Price', pb.price);
  text += line('Description', String(product.description || '').slice(0, 900));
  text += line('Benefits', pb.benefits);
  text += line('Audience', pb.audience);
  text += line('Objections to answer', pb.objections);
  text += line('Tone', pb.tone);

  text += `\n# The brand kit (mandatory — see your brand kit rules)\n`;
  text += line('Brand', brand.name);
  text += line('Tagline', brand.tagline);
  text += line('Tone of voice', brand.tone);
  text += line('Audience', brand.audience);
  text += line('Claims they make', brand.key_claims);
  text += line('Words to avoid', brand.words_to_avoid);
  text += `- Palette:\n${colours.length ? colours.map((c) => `  - ${c}\n`).join('') : '  - (none given)\n'}`;
  text += `- Typefaces:\n${fonts.length ? fonts.map((f) => `  - ${f}\n`).join('') : '  - (none given)\n'}`;
  text += `- Logo files:\n${
    mounted('logo').length ? mounted('logo').map((ref) => `  - ${ref.mount} — ${ref.label}\n`).join('') : '  - (none could be loaded — leave a note)\n'
  }`;
  if (mounted('logo').length) {
    const hexes = kitColours(brand).map((colour) => `'${colour.hex}'`);
    text += mounted('tool').length
      ? `- Placing the logo: \`logo = clean_logo(path)\`, then \`ad = place_logo(ad, logo, where='auto', width=0.2, palette=[${hexes.join(', ')}], prefer=<your headline colour>)\` (the colour it chose is in ad.info['logo_color']) — transparent, no pill or box behind it, in the colour that reads on the spot it lands on. Use the end card's background the same way.\n`
      : `- Placing the logo: take away any flat background the file was saved on (make it transparent and trim it), never put it on a pill or box, and recolour it to white, the brand's dark or a brand colour only if its own colours do not read.\n`;
  }
  if (mounted('style').length) {
    text += `- Brand imagery to match the look of (the look only — never show the products in it):\n${mounted('style').map((ref) => `  - ${ref.mount}\n`).join('')}`;
  }

  const template = lead.render?.reframe_from ? null : templateFor(lead, ctx.campaign, brand);
  if (template) {
    text += `\n# The brand template (a composition guide for the stills — not a design to copy)\n`;
    text += `${templateBrief(template, mounted('template')[0]?.mount || '')}\n`;
  }

  if (creator) {
    text += `\n# The creator (the same person in every shot)\n`;
    text += line('Name', creator.name);
    text += line('Look', creator.look);
    text += line('Vibe', creator.vibe);
    text += line('Age range', creator.age_range);
    text += line('Voice', `${voiceFor(creator)}${creator.voice_style ? ` — ${creator.voice_style}` : ''}`);
  } else if (direction?.people) {
    text += `\n# People\nNo creator was picked: cast one person who fits the audience and keep them identical in every shot${group.length > 1 ? ' of every ad' : ''}.\n`;
  }

  if (lead.render?.from_still) {
    text += `\n# Start from the approved still\nThis ad animates a still the client already approved (in the references). Keep it as the look and the opening frame.\n`;
  }
  if (lead.render?.resize_of) {
    text += `\n# New sizes of a finished ad\nThe original is in the references. Rebuild it for each size above: same story, words, person and product, recomposed for each shape — not a crop that cuts anything off.\n`;
  }

  text += `\n# References (mounted read-only)\n`;
  const others = refs.filter((ref) => !ref.brand);
  text += others.length ? others.map((ref) => `- ${ref.mount} — ${ref.label}\n`).join('') : '- None: build the product from the description.\n';
  return text;
}

function rubricFor(group, brand, product = null, others = []) {
  const lead = group[0];
  const video = lead.kind === 'video';
  const many = group.length > 1;
  const each = many ? 'in every ad, ' : '';

  const fonts = kitFonts(brand).map((font) => font.family);
  const palette = kitColours(brand).map((colour) => colour.hex);
  const avoid = (Array.isArray(brand?.words_to_avoid) ? brand.words_to_avoid : []).filter(Boolean);
  // Campaigns made before brand kits were required have none to hold to.
  const branded = !brand ? [] : [
    `On brand — logo: ${many ? 'every ad carries ' : ''}the brand's real logo (see /mnt/session/uploads/brand/)${many ? '' : ' appears'}${video ? ' at least on the closing end card' : ''}, from the file (not redrawn, distorted or cropped), on a transparent background with no pill, box, badge, plate or leftover rectangle behind it, in its own colours or a one-colour version that reads on the picture behind it, legible.`,
    `On brand — type: ${each}every word is set in the brand typefaces${fonts.length ? ` (${fonts.join(', ')})` : ''}; no system or AI-drawn lettering.`,
    `On brand — colour: ${each}text, captions, buttons, shapes and end cards use the brand palette${palette.length ? ` (${palette.join(', ')})` : ''}, with legible contrast.`,
    `On brand — style: the imagery's lighting, grade and styling look like they belong on this brand's own feed and match its tone of voice${
      avoid.length ? `; none of these words appear: ${avoid.map((w) => `"${w}"`).join(', ')}` : ''
    }.`,
  ];

  // What each ad must be on its own: its file, its size, its words.
  const files = group.map((creative, index) => {
    const [w, h] = (ASPECT_SPECS[creative.aspect_ratio] || ASPECT_SPECS['9:16']).size;
    const key = keyOf(index);
    const words = [creative.headline, creative.cta, ...(creative.overlay_lines || [])].filter(Boolean);
    const file = video
      ? `/mnt/session/outputs/${key}-final.mp4 exists, plays, is exactly ${w}×${h}, H.264 with an AAC audio track, between 6 and 32 seconds, with no black, frozen or corrupted frames; ${key}-cover.png exists at ${w}×${h}`
      : `/mnt/session/outputs/${key}-final.png exists and is exactly ${w}×${h}`;
    const said = video && creative.spoken_line ? `; its voice-over says the scripted message clearly at an easy pace and is not cut off` : '';
    return `${key}: ${file}${words.length ? `; the briefed words appear spelt as written: ${words.map((t) => `"${t}"`).join(', ')} (the CTA may be shortened to fit)` : ''}${said}; ${key}.json is valid JSON that describes it honestly.`;
  });

  const kind = video
    ? [
        `${each}the first 1.5 seconds hook the viewer with something visual and specific, and the last seconds show the call to action on screen.`,
        `Across all shots${many ? ' and ads' : ''} the same person (if any) is recognisably the same — face, hair, skin tone, wardrobe — and the product is the same object.`,
        `Within each shot nothing morphs: the face does not drift, the label does not change, objects do not appear, vanish or merge.`,
        `Shots are in an order that tells one clear story; each shot's action matches what is said over it.`,
        `Burned-in captions follow the spoken words in time, are spelt right, readable on a phone, and sit inside the safe zone.`,
      ]
    : [`${each}the composition reads in under two seconds on a phone: one focal point, the offer/headline legible, nothing key in the unsafe edges.`];

  const common = [
    `The product shown matches the reference product photo: same shape, colour, label design and printed text. No invented variant, no melted or misspelt label.`,
    `${product?.title ? `${product.title} is` : 'The ad\'s product is'} the only product that appears ${many ? 'in any ad' : 'in the ad'} — in every frame, shot and the end card. No other product, no product from the brand imagery, no competitor's product, no different colour, flavour, size or pack${
      (others || []).length ? `, and none of the campaign's other products (${others.map((other) => other.title || 'another product').join(', ')})` : ''
    }.`,
    `Every word visible in ${many ? 'any ad' : 'the ad'} is spelt correctly and reads cleanly; there is no garbled or nonsense text anywhere (signs, packaging, captions).`,
    `${SCENE_CHECK.replace(/^BACKGROUND: /, `Background${many ? ' (every ad)' : ''}: `)}`,
    `People look real and whole: natural hands with the right number of fingers, eyes, teeth and limbs; the product is held or placed believably, at a believable scale.`,
    `${many ? 'Every ad follows' : 'The ad follows'} the brief's concept and creative direction and would make sense to a viewer seeing it once with the sound off.`,
    ...(many ? ['Each ad is composed for its own shape: nothing important cut off, stretched or letterboxed.'] : []),
  ];

  return `# Ad acceptance rubric\nGrade each criterion independently. Open the output files and look at them — for a video, extract and view frames across the whole cut.\n\n${[
    ...files,
    ...branded,
    ...kind,
    ...common,
  ]
    .map((item, i) => `${i + 1}. ${item}`)
    .join('\n')}\n`;
}

function outcomeDescription(group, brief) {
  const video = group[0].kind === 'video';
  const what = group.length === 1
    ? video ? 'a finished video ad' : 'a finished still image ad'
    : `${group.length} finished ${video ? 'video' : 'still image'} ads of one concept (the lead first, the rest derived from it)`;
  return `Build ${what} from this brief and deliver ${group.length === 1 ? 'it' : 'them'} to /mnt/session/outputs/ as your instructions describe.\n\n${brief}`;
}

// --- References -------------------------------------------------------------------

const uploaded = new Map();

const extFor = (type, url) => {
  const fromUrl = String(url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] || '').toLowerCase();
  if (['png', 'jpg', 'jpeg', 'webp', 'mp4', 'gif', 'svg', 'ttf', 'otf', 'woff', 'woff2'].includes(fromUrl)) return fromUrl;
  if (type.includes('svg')) return 'svg';
  if (type.includes('woff2')) return 'woff2';
  if (type.includes('woff')) return 'woff';
  if (type.includes('ttf') || type.includes('truetype')) return 'ttf';
  if (type.includes('otf') || type.includes('opentype')) return 'otf';
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  if (type.includes('mp4')) return 'mp4';
  return 'jpg';
};

function uploadRef(url) {
  // Ads of one campaign share their product and creator photos: each is sent once.
  if (!uploaded.has(url)) {
    const pending = sendRef(url);
    uploaded.set(url, pending);
    pending.catch(() => uploaded.delete(url));
  }
  return uploaded.get(url);
}

async function sendRef(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`reference ${res.status}`);
  const blob = await res.blob();
  const ext = extFor(blob.type || '', url);
  const file = await anthropic().files.upload({
    file: await toFile(blob, `ref.${ext}`, { type: blob.type || undefined }),
  });
  return { id: file.id, ext };
}

function refsWanted(creative, ctx) {
  const product = ctx.product || {};
  const brand = ctx.brand || {};
  const creator = ctx.creators.get(creative.creator_id) || null;
  const wanted = [];
  (Array.isArray(product.images) ? product.images : []).slice(0, 4).forEach((url, i) =>
    wanted.push({ url, name: `product-${i + 1}`, label: i ? 'another photo of the product' : 'the product photo (match this exactly)' })
  );
  if (creator?.avatar_image) wanted.push({ url: creator.avatar_image, name: 'creator', label: `the creator, ${creator.name || 'the face to keep'}` });
  (Array.isArray(creator?.angle_images) ? creator.angle_images : []).slice(0, 2).forEach((url, i) =>
    wanted.push({ url, name: `creator-angle-${i + 1}`, label: 'the same creator from another angle' })
  );
  const slug = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
  kitLogos(brand).slice(0, 4).forEach((logo, i) =>
    wanted.push({
      url: logo.url,
      name: `brand/logo-${i + 1}${logo.on_dark ? '-on-dark' : ''}`,
      brand: 'logo',
      label: [logo.name || logo.kind || 'logo', logo.on_dark ? 'for dark backgrounds' : i === 0 ? 'the primary logo' : '']
        .filter(Boolean)
        .join(', '),
    })
  );
  kitFonts(brand)
    .filter((font) => /^https?:\/\//.test(String(font.file_url || '')))
    .slice(0, 4)
    .forEach((font) => wanted.push({ url: font.file_url, name: `brand/font-${slug(font.family)}`, brand: 'font', family: font.family, label: `${font.family} font file` }));
  (Array.isArray(brand.images) ? brand.images : [])
    .filter((image) => image?.url)
    .slice(0, 4)
    .forEach((image, i) =>
      wanted.push({ url: image.url, name: `brand/style-${i + 1}`, brand: 'style', label: 'brand imagery — for the look only; any product in it is not this ad\'s product' })
    );
  const template = creative.render?.reframe_from ? null : templateFor(creative, ctx.campaign, brand);
  if (template) {
    wanted.push({ url: template.url, name: 'brand/template', brand: 'template', label: 'a brand template — look at it for composition only; its colours, type, shapes, photo, words and product are not this ad\'s' });
  }
  if (creative.render?.from_still && creative.image_url) wanted.push({ url: creative.image_url, name: 'approved-still', label: 'the approved still to animate' });
  const parent = creative.render?.reframe_from;
  if (parent) wanted.push({ url: parent, name: 'original-ad', label: 'the original ad to resize' });
  return wanted.filter((item) => /^https?:\/\//.test(String(item.url || '')));
}

// The logo tool, uploaded once per process and mounted into every session.
let logoTool = null;
function uploadLogoTool() {
  if (!logoTool) {
    logoTool = anthropic()
      .files.upload({ file: toFile(new Blob([LOGO_TOOL], { type: 'text/x-python' }), 'logo_tool.py', { type: 'text/x-python' }) })
      .then((file) => ({ id: file.id }));
    logoTool.catch(() => {
      logoTool = null;
    });
  }
  return logoTool;
}

async function mountRefs(creative, ctx) {
  const refs = [];
  try {
    const tool = await uploadLogoTool();
    refs.push({ name: 'tools/logo_tool', brand: 'tool', label: 'the logo tool', file_id: tool.id, mount: LOGO_TOOL_PATH });
  } catch {
    // Without the tool the brief's logo rules still hold; the agent cleans the logo by hand.
  }
  await Promise.all(
    refsWanted(creative, ctx).map(async (item) => {
      try {
        const file = await uploadRef(item.url);
        refs.push({ ...item, file_id: file.id, mount: `/mnt/session/uploads/${item.name}.${file.ext}` });
      } catch {
        // A reference that will not load is left out; the brief still describes it.
      }
    })
  );
  refs.sort((a, b) => a.name.localeCompare(b.name));
  return refs;
}

// --- Sets: the ads of one concept that share a session --------------------------------

// Ads with the same key can be built together: same kind, concept, person and
// look, and (for new sizes) the same original. Animating a still stays solo.
export function setKey(creative) {
  if (creative.render?.from_still) return `solo:${creative.id}`;
  return [creative.kind, creative.product_id || '', creative.concept_index ?? '', creative.creator_id || '', creative.direction || '', creative.render?.resize_of || ''].join('|');
}

// --- Starting, following and collecting a session ----------------------------------

function agentState(creative) {
  return creative.render?.agent || null;
}

function withAgent(creative, patch) {
  const render = creative.render || {};
  return { ...render, agent: { ...(render.agent || {}), ...patch } };
}

// What every ad of a session shows of it: the followers mirror the lead's log,
// takes and grade, so each ad's panel tells the whole story of the set.
const SHARED = ['session_id', 'agent_version', 'trace_url', 'model', 'started_at', 'phase', 'log', 'takes', 'outcome', 'agent_usd', 'active_seconds', 'set_size'];
const shared = (agent) => Object.fromEntries(SHARED.filter((key) => key in agent).map((key) => [key, agent[key]]));

// The other ads of a lead's session that still belong to it (one re-rendered on
// its own has left the set).
function followers(lead, agent, ctx) {
  const members = Array.isArray(agent.members) ? agent.members : [];
  return members
    .filter((member) => member.id !== lead.id)
    .map((member) => ({ member, row: ctx.rows?.get(member.id) }))
    .filter(({ row }) => row && row.render?.agent?.session_id === agent.session_id && row.render?.agent?.lead_id === lead.id);
}

function followerPatch(row, agent, fields) {
  return { id: row.id, patch: { ...fields, render: withAgent(row, { ...shared(agent), lead_id: row.render?.agent?.lead_id, key: row.render?.agent?.key }) } };
}

// Starts one session for a set of ads of the same concept, shape and kind
// mixed as the plan laid them out. The first is the lead; the rest follow it.
export async function startAgent(group, ctx) {
  const lead = group[0];
  const director = await ensureDirector();
  const refs = await mountRefs(lead, ctx);
  const video = lead.kind === 'video';
  const kind = video ? 'video' : 'image';
  const tier = tierOf(ctx.quality);
  const brief = briefFor(group, ctx, refs);
  const n = group.length;

  const session = await anthropic().beta.sessions.create({
    agent: { type: 'agent_with_overrides', id: director.agentId, model: { id: tier.model, effort: tier.effort } },
    environment_id: director.environmentId,
    vault_ids: [director.vaultId],
    title: (n === 1 ? `${lead.title || 'Ad'} · ${lead.aspect_ratio}` : `${lead.concept_name || lead.title || 'Concept'} · ${n} ads`).slice(0, 120),
    metadata: { creative_id: String(lead.id), campaign_id: String(lead.campaign_id || ''), ads: String(n) },
    budget: { type: 'limit', max_list_cost: { amount: String(Math.round(scaled(Number(tier.budget[kind]), n))), currency: 'USD' } },
    resources: refs.map((ref) => ({ type: 'file', file_id: ref.file_id, mount_path: ref.mount })),
    initial_events: [
      {
        type: 'user.define_outcome',
        description: outcomeDescription(group, brief),
        rubric: { type: 'text', content: rubricFor(group, ctx.brand, ctx.product, ctx.otherProducts) },
        max_iterations: tier.rounds,
      },
    ],
  });

  const agent = {
    session_id: session.id,
    agent_version: director.agentVersion,
    trace_url: traceUrl(session.id),
    model: tier.model,
    started_at: Date.now(),
    phase: 'working',
    cursor: '',
    log: [
      {
        at: new Date().toISOString(),
        kind: 'start',
        text: `Brief${n > 1 ? ` for ${n} ads of this concept` : ''} and ${refs.length} reference${refs.length === 1 ? '' : 's'} handed to the director`,
      },
    ],
    takes: [],
    errors: 0,
    set_size: n,
    members: group.map((creative, index) => ({ id: creative.id, key: keyOf(index) })),
    max_minutes: Math.round(scaled(MAX_MINUTES[kind], n)),
  };

  return {
    status: 'keyframe',
    stage_label: 'The director is reading the brief',
    error_message: '',
    render: withAgent(lead, { ...agent, key: keyOf(0) }),
    _siblings: group.slice(1).map((creative, index) => ({
      id: creative.id,
      patch: {
        status: 'keyframe',
        stage_label: `Waiting on ${lead.title || 'the lead ad'}`,
        error_message: '',
        render: withAgent(creative, { ...shared(agent), lead_id: lead.id, key: keyOf(index + 1) }),
      },
    })),
  };
}

const ASSET = /https:\/\/[a-z0-9.-]*fal\.(?:media|run|ai)\/[^\s"'<>)\]]+?\.(?:png|jpe?g|webp|mp4|mov)/gi;

function assetsIn(text) {
  return [...new Set(String(text || '').match(ASSET) || [])];
}

const blockText = (content) =>
  (Array.isArray(content) ? content : [])
    .map((block) => (block?.type === 'text' ? block.text : ''))
    .join('\n');

// What one tool call was, in a line the client can follow.
function describeTool(event) {
  const input = event.input || {};
  if (event.name === 'read') {
    const path = String(input.file_path || input.path || '');
    return /\.(png|jpe?g|webp|gif)$/i.test(path) ? `Looked at ${path.split('/').pop()}` : '';
  }
  if (event.name === 'web_fetch') return `Read ${String(input.url || '').replace(/^https?:\/\//, '').slice(0, 80)}`;
  if (event.name !== 'bash') return '';
  const command = String(input.command || '');
  const endpoint = command.match(/(fal-ai\/[a-z0-9./_-]+|bytedance\/[a-z0-9./_-]+|[a-z0-9-]+\/[a-z0-9.-]+\/(?:image-to-video|edit|text-to-image)[a-z0-9./_-]*)/i)?.[1];
  if (endpoint) return `Ran ${endpoint}`;
  if (/\bffprobe\b/.test(command)) return 'Checked the export';
  if (/\bffmpeg\b/.test(command)) return /select=|fps=|-frames:v|thumbnail|tile=/.test(command) ? 'Pulled frames to check a take' : 'Cutting with ffmpeg';
  return '';
}

function phaseOf(text) {
  const t = text.toLowerCase();
  if (/\b(final|export|deliver)/.test(t)) return 'Finishing the cut';
  if (/\b(caption|subtitle)/.test(t)) return 'Captioning';
  if (/\b(cut|edit|assembl)/.test(t)) return 'Cutting';
  if (/\b(retake|re-?film)/.test(t)) return 'Retaking a shot';
  if (/\b(film|clip|take|animat)/.test(t)) return 'Filming the shots';
  if (/\b(redraw|re-?draw|regenerat)/.test(t)) return 'Redrawing a frame';
  if (/\b(frame|draw|keyframe)/.test(t)) return 'Drawing the frames';
  if (/\b(voice|record)/.test(t)) return 'Recording the voice';
  if (/\b(board|script|storyboard)/.test(t)) return 'Boarding the ad';
  return '';
}

async function readEvents(sessionId, cursor) {
  const page = await anthropic().beta.sessions.events.list(sessionId, {
    limit: 100,
    order: 'asc',
    ...(cursor ? { 'created_at[gt]': cursor } : {}),
    types: [
      'agent.message',
      'agent.tool_use',
      'agent.tool_result',
      'span.outcome_evaluation_end',
      'session.status_idle',
      'session.error',
    ],
  });
  const events = [];
  for await (const event of page) {
    events.push(event);
    if (events.length >= 300) break;
  }
  return events;
}

function digest(agent, events) {
  const log = [...(agent.log || [])];
  const takes = [...(agent.takes || [])];
  const seen = new Set(takes.map((take) => take.url));
  let idle = agent.idle || null;
  let label = '';
  let outcome = agent.outcome || null;

  const add = (text, kind) => {
    if (!text) return;
    const last = log[log.length - 1];
    if (last && last.text === text) return;
    log.push({ at: new Date().toISOString(), text: text.slice(0, 280), kind });
  };
  const keep = (urls, note) => {
    for (const url of urls) {
      if (seen.has(url)) continue;
      seen.add(url);
      takes.push({ url, kind: /\.(mp4|mov)$/i.test(url) ? 'video' : 'image', note: note.slice(0, 120), at: Date.now() });
    }
  };

  for (const event of events) {
    if (event.type === 'agent.message') {
      const text = blockText(event.content).trim();
      const plain = text.replace(ASSET, '').replace(/\s+/g, ' ').trim();
      add(plain, 'message');
      keep(assetsIn(text), plain);
      label = phaseOf(plain) || label;
      idle = null;
    } else if (event.type === 'agent.tool_use') {
      add(describeTool(event), 'tool');
      idle = null;
    } else if (event.type === 'agent.tool_result') {
      keep(assetsIn(blockText(event.content)), '');
    } else if (event.type === 'span.outcome_evaluation_end') {
      outcome = { result: event.result, iteration: event.iteration, explanation: String(event.explanation || '').slice(0, 1200) };
      add(
        event.result === 'satisfied'
          ? `Grader passed the ad (round ${event.iteration + 1})`
          : event.result === 'needs_revision'
            ? `Grader sent it back: ${String(event.explanation || '').slice(0, 200)}`
            : `Grader: ${event.result}`,
        event.result === 'satisfied' ? 'pass' : 'review'
      );
      label = event.result === 'needs_revision' ? 'Revising after review' : label;
    } else if (event.type === 'session.status_idle') {
      idle = { reason: event.stop_reason?.type || 'end_turn', event_ids: event.stop_reason?.event_ids || [] };
    } else if (event.type === 'session.error') {
      add(`Session error: ${event.error?.type || 'unknown'}`, 'error');
    }
  }

  const cursor = events.length ? events[events.length - 1].processed_at || agent.cursor : agent.cursor;
  return {
    log: log.slice(-MAX_LOG),
    takes: takes.slice(-MAX_TAKES),
    idle,
    outcome,
    cursor,
    label,
  };
}

const TERMINAL = ['satisfied', 'max_iterations_reached', 'failed', 'interrupted'];

// Moves one ad's session along. Returns the fields to save, or null.
export async function followAgent(creative, ctx) {
  const agent = agentState(creative);
  const sessionId = agent?.session_id;
  if (!sessionId) return null;
  const client = anthropic();
  const video = creative.kind === 'video';

  let session;
  let events;
  try {
    [session, events] = await Promise.all([client.beta.sessions.retrieve(sessionId), readEvents(sessionId, agent.cursor)]);
  } catch (error) {
    const errors = (Number(agent.errors) || 0) + 1;
    if (errors >= 6 || error?.status === 404) {
      return failAgent(creative, ctx, `The director's session was lost (${String(error.message || error).slice(0, 120)}).`);
    }
    return { render: withAgent(creative, { errors }) };
  }

  const next = digest(agent, events);
  const cost = Number(session.usage?.list_cost?.amount || 0) / 100;
  const evaluation = (session.outcome_evaluations || [])[0] || null;
  const patch = {
    ...next,
    errors: 0,
    agent_usd: cost,
    active_seconds: session.stats?.active_seconds || 0,
    outcome: evaluation
      ? { result: evaluation.result, iteration: evaluation.iteration, explanation: String(evaluation.explanation || next.outcome?.explanation || '').slice(0, 1200) }
      : next.outcome,
  };

  // A tool call waiting on a yes: the sandbox is fenced in, so the answer is yes.
  if (session.status === 'idle' && next.idle?.reason === 'requires_action' && next.idle.event_ids.length) {
    await client.beta.sessions.events
      .send(sessionId, {
        events: next.idle.event_ids.map((id) => ({ type: 'user.tool_confirmation', tool_use_id: id, result: 'allow' })),
      })
      .catch(() => {});
    return { render: withAgent(creative, { ...patch, idle: null }) };
  }

  const done =
    session.status === 'terminated' ||
    (session.status === 'idle' &&
      (TERMINAL.includes(evaluation?.result) || ['budget_reached', 'retries_exhausted', 'refusal'].includes(next.idle?.reason) ||
        (next.idle?.reason === 'end_turn' && !evaluation)));

  const minutes = (Date.now() - (Number(agent.started_at) || Date.now())) / 60000;
  const limit = Number(agent.max_minutes) || MAX_MINUTES[video ? 'video' : 'image'];
  if (!done && minutes > limit && agent.phase !== 'stopping') {
    await client.beta.sessions.events.send(sessionId, { events: [{ type: 'user.interrupt' }] }).catch(() => {});
    return {
      stage_label: 'Out of time: wrapping up',
      render: withAgent(creative, { ...patch, phase: 'stopping', stopping_at: Date.now() }),
    };
  }

  if (!done) {
    const label = next.label || creative.stage_label;
    const working = patch.outcome?.result === 'evaluating' ? `A second pass is grading the ${agent.set_size > 1 ? 'ads' : 'ad'}` : label;
    const relabelled = working !== creative.stage_label;
    if (!events.length && !relabelled) return null;
    const status = video && /film|retak|cut|caption|finish/i.test(working || '') ? 'motion' : 'keyframe';
    const stage_label = working || 'The director is working on the ad';
    const merged = { ...agent, ...patch };
    return {
      status,
      stage_label,
      render: withAgent(creative, patch),
      // The rest of the set is told only when the step changes.
      ...(relabelled ? { _siblings: followers(creative, merged, ctx).map(({ row }) => followerPatch(row, merged, { status, stage_label })) } : {}),
    };
  }

  return collect(creative, ctx, { ...agent, ...patch }, session);
}

// The session ended without a usable ad: the lead and the rest of its set fail.
function failAgent(creative, ctx, message, agentOverride) {
  const agent = { ...(agentState(creative) || {}), ...(agentOverride || {}), phase: 'failed' };
  const fields = { status: 'failed', stage_label: 'Did not render', error_message: message.slice(0, 240) };
  return {
    ...fields,
    render: withAgent(creative, agent),
    _siblings: followers(creative, agent, ctx).map(({ row }) => followerPatch(row, agent, fields)),
  };
}

async function listOutputs(sessionId) {
  const files = [];
  const page = await anthropic().beta.files.list({ scope_id: sessionId, betas: [OUTPUTS_BETA], limit: 100 });
  for await (const file of page) files.push(file);
  return files;
}

const named = (files, name) =>
  files
    .filter((file) => String(file.filename || '').toLowerCase() === name)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;

async function download(file) {
  const res = await anthropic().files.download(file.id);
  return res.blob();
}

// The files one ad of the session was delivered as. Sessions from before sets
// (no key) wrote final.* / ad.json; a set of one may have too.
function filesFor(files, key, video) {
  const ext = video ? 'mp4' : 'png';
  const pick = (name, legacy) => (key ? named(files, `${key}-${name}`) : null) || (!key || key === 'ad-1' ? named(files, legacy) : null);
  return {
    final: pick(`final.${ext}`, `final.${ext}`),
    cover: pick('cover.png', 'cover.png'),
    meta: (key ? named(files, `${key}.json`) : null) || (!key || key === 'ad-1' ? named(files, 'ad.json') : null),
  };
}

// Saves one delivered ad and returns its finished fields, or null if it could not be saved.
async function deliver(row, found, agent, ctx, agentShare) {
  const video = row.kind === 'video';
  let meta = {};
  if (found.meta) {
    try {
      meta = JSON.parse(await (await download(found.meta)).text()) || {};
    } catch {
      meta = {};
    }
  }
  const stamp = `${row.id}-${Date.now()}`;
  const mainUrl = await download(found.final)
    .then((blob) => storeBlob(ctx.client, blob, `${stamp}-ad`, video ? 'mp4' : 'png'))
    .catch(() => '');
  if (!mainUrl) return null;
  let cover = '';
  if (video && found.cover) {
    cover = await download(found.cover)
      .then((blob) => storeBlob(ctx.client, blob, `${stamp}-cover`, 'png'))
      .catch(() => '');
  }

  const falUsd = Math.max(0, Number(meta.fal_usd) || 0);
  const shots = Array.isArray(meta.shots) ? meta.shots.slice(0, 8) : [];
  const models = Array.isArray(meta.models) ? meta.models.map(String).slice(0, 16) : [];
  const passed = agent.outcome?.result === 'satisfied';
  const mine = row.render?.agent || {};

  return {
    status: 'ready',
    stage_label: passed ? 'Ready · passed review' : 'Ready',
    error_message: '',
    ...(video ? { video_url: mainUrl, image_url: cover || row.image_url || '' } : { image_url: mainUrl }),
    ...(typeof meta.spoken_line === 'string' && video ? { spoken_line: meta.spoken_line.slice(0, 600) } : {}),
    cost_usd: Math.round((falUsd + agentShare) * 10000) / 10000,
    used_models: models,
    render: {
      cycle: row.render?.cycle,
      done_at: Date.now(),
      ...(row.render?.resize_of ? { resize_of: row.render.resize_of } : {}),
      ...(row.render?.reframe_from ? { reframe_from: row.render.reframe_from } : {}),
      agent: {
        ...(mine.lead_id ? shared(agent) : agent),
        ...(mine.lead_id ? { lead_id: mine.lead_id } : {}),
        key: mine.key || '',
        phase: 'done',
        story: String(meta.story || '').slice(0, 400),
        notes: String(meta.notes || '').slice(0, 800),
        shots,
        fal_usd: falUsd,
        session_usd: Number(agent.agent_usd) || 0,
        agent_usd: agentShare,
      },
    },
  };
}

// The session is over: bring every finished ad of the set home.
async function collect(creative, ctx, agent, session) {
  let files = [];
  try {
    files = await listOutputs(session.id);
  } catch {
    files = [];
  }

  const lead = { ...creative, render: { ...(creative.render || {}), agent } };
  const set = [
    { row: lead, key: agent.key || (agent.members ? 'ad-1' : '') },
    ...followers(creative, agent, ctx).map(({ member, row }) => ({ row, key: member.key })),
  ].map((item) => ({ ...item, found: filesFor(files, item.key, item.row.kind === 'video') }));
  const missing = set.filter((item) => !item.found.final);

  // Outputs are indexed a moment after the session goes idle.
  const tries = (Number(agent.collect_tries) || 0) + 1;
  if (missing.length && tries < 4) {
    return { stage_label: 'Collecting the finished ads', render: withAgent(creative, { ...agent, phase: 'collecting', collect_tries: tries }) };
  }
  if (missing.length === set.length) {
    const why =
      agent.idle?.reason === 'budget_reached'
        ? 'The director ran out of budget before the ad was finished.'
        : agent.outcome?.explanation
          ? `The director could not deliver this ad: ${agent.outcome.explanation}`
          : 'The director did not deliver a finished ad.';
    return failAgent(creative, ctx, why, agent);
  }

  // The session's own cost is shared by the ads it delivered.
  const delivered = set.length - missing.length;
  const share = Math.round(((Number(agent.agent_usd) || 0) / delivered) * 10000) / 10000;
  const results = await Promise.all(
    set.map(async (item) => {
      if (!item.found.final) {
        return {
          ...item,
          patch: {
            status: 'failed',
            stage_label: 'Did not render',
            error_message: 'The director finished the rest of the set but not this ad.',
            render: withAgent(item.row, { ...(item.row === lead ? agent : shared(agent)), phase: 'failed' }),
          },
        };
      }
      return { ...item, patch: await deliver(item.row, item.found, agent, ctx, share).catch(() => null) };
    })
  );

  if (results.some((item) => !item.patch)) {
    const storeTries = (Number(agent.store_tries) || 0) + 1;
    if (storeTries < 4) {
      return { stage_label: 'Saving the finished ads', render: withAgent(creative, { ...agent, phase: 'collecting', store_tries: storeTries }) };
    }
  }
  const finished = results.map((item) => ({
    ...item,
    patch: item.patch || {
      status: 'failed',
      stage_label: 'Did not render',
      error_message: 'The finished ad could not be saved. Try rendering it again.',
      render: withAgent(item.row, { phase: 'failed' }),
    },
  }));

  const [mine, ...rest] = finished;
  return { ...mine.patch, _siblings: rest.map((item) => ({ id: item.row.id, patch: item.patch })) };
}

// A lead taken off the queue (re-rendered or deleted mid-build) stops its session;
// the rest of its set goes back in the queue on the next tick.
export async function stopAgent(creative) {
  // An ad that follows a lead leaves its set; the lead's session carries on.
  if (agentState(creative)?.lead_id) return;
  const sessionId = agentState(creative)?.session_id;
  if (!sessionId || !agentReady()) return;
  await anthropic()
    .beta.sessions.events.send(sessionId, { events: [{ type: 'user.interrupt' }] })
    .catch(() => {});
}
