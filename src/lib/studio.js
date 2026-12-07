import { base44 } from '@/api/base44Client';
import { invoke, listOf } from '@/lib/api';

export const ACTIVE = ['queued', 'keyframe', 'motion'];

export const QUALITY = [
  {
    id: 'draft',
    label: 'Draft',
    desc: 'Haiku directs, one grading pass. The cheapest way to find the winning angle.',
  },
  {
    id: 'pro',
    label: 'Pro',
    desc: 'Sonnet directs, two grading passes. Near-Opus results at a fraction of the cost.',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    desc: 'Opus directs, three grading passes, flagship render models. For hero work.',
  },
];

export const OBJECTIVES = [
  ['conversions', 'Conversions'],
  ['awareness', 'Awareness'],
  ['traffic', 'Traffic'],
  ['leads', 'Leads'],
  ['app_installs', 'App installs'],
  ['retargeting', 'Retargeting'],
];

export const VOLUME_PRESETS = [
  { id: 'test', label: 'Test', images: 8, videos: 4 },
  { id: 'launch', label: 'Launch', images: 24, videos: 12 },
  { id: 'scale', label: 'Scale', images: 60, videos: 40 },
  { id: 'flood', label: 'Flood', images: 120, videos: 80 },
];

export const ASPECT_INFO = {
  '9:16': { label: 'Vertical', w: 9, h: 16, size: [1080, 1920], where: 'Reels, TikTok, Stories, Shorts, Snap' },
  '4:5': { label: 'Portrait', w: 4, h: 5, size: [1080, 1350], where: 'Instagram & Facebook feed' },
  '3:4': { label: 'Tall feed', w: 3, h: 4, size: [1080, 1440], where: 'Instagram grid & feed' },
  '2:3': { label: 'Pin', w: 2, h: 3, size: [1000, 1500], where: 'Pinterest' },
  '1:1': { label: 'Square', w: 1, h: 1, size: [1080, 1080], where: 'Feed, LinkedIn, X' },
  '1.91:1': { label: 'Link banner', w: 1.91, h: 1, size: [1200, 628], where: 'Meta, LinkedIn & X link ads, Demand Gen' },
  '16:9': { label: 'Landscape', w: 16, h: 9, size: [1920, 1080], where: 'YouTube, X, LinkedIn video, CTV' },
};

// The formats each placement runs; the server sends the same table with the
// catalog, this copy covers the first paint.
export const PLATFORM_ASPECTS = {
  Meta: ['9:16', '4:5', '1:1', '1.91:1', '16:9'],
  Instagram: ['9:16', '4:5', '3:4', '1:1'],
  TikTok: ['9:16'],
  'YouTube Shorts': ['9:16'],
  YouTube: ['16:9'],
  Snapchat: ['9:16'],
  Pinterest: ['2:3', '9:16', '1:1'],
  LinkedIn: ['1:1', '4:5', '1.91:1', '16:9'],
  X: ['1:1', '16:9', '1.91:1'],
  'Google Demand Gen': ['1.91:1', '1:1', '4:5', '9:16'],
};

export function aspectsForPlatforms(platforms, table = PLATFORM_ASPECTS) {
  const out = new Set();
  for (const place of platforms || []) for (const aspect of table[place] || []) out.add(aspect);
  return Object.keys(ASPECT_INFO).filter((aspect) => out.has(aspect));
}

// Delivers an image at the format's exact size. Some models snap to the
// nearest ratio they support, so the file is centre-cropped and scaled to the
// spec; if the host refuses canvas access the original file is returned.
export async function exactImageBlob(url, aspect) {
  const [W, H] = ASPECT_INFO[aspect]?.size || [0, 0];
  if (!W) return null;
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    canvas.getContext('2d').drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  } catch {
    return null;
  }
}

export const STAGE_LABELS = {
  planned: 'Planned',
  queued: 'Queued',
  keyframe: 'Framing',
  motion: 'Filming',
  ready: 'Ready',
  failed: 'Failed',
};

export const CAMPAIGN_STATUS = {
  draft: 'Draft',
  planning: 'Opus is writing',
  planned: 'Ready to render',
  rendering: 'Rendering',
  complete: 'Complete',
  failed: 'Failed',
};

export const MAX_ADS = 200;
export const BATCH = 8;

export const fetchCatalog = () => invoke('getStudioCatalog');

export async function fetchCampaigns() {
  return listOf(await base44.entities.AdCampaign.list({ sort: '-created_date', limit: 60 }));
}

export async function fetchCampaign(id) {
  return base44.entities.AdCampaign.get(id);
}

export async function fetchCreatives(campaignId) {
  return listOf(
    await base44.entities.AdCreative.filter(
      { campaign_id: campaignId },
      { sort: 'created_date', limit: 500 }
    )
  );
}

// Rough credit estimate before anything is written: what the router would
// most likely pick at this tier, or the exact price of a locked model.
const TIER_IMAGE = { draft: 4, pro: 5, cinematic: 6 };
const TIER_VIDEO = { draft: 10, pro: 14, cinematic: 28 };

export function estimateCredits({ images, videos, quality, imageModel, videoModel, catalog }) {
  const imgModel = catalog?.image_models?.find((item) => item.key === imageModel);
  const vidModel = catalog?.video_models?.find((item) => item.key === videoModel);
  let perImage = imgModel?.credits || TIER_IMAGE[quality] || 5;
  let perVideo = TIER_VIDEO[quality] || 14;
  if (vidModel) {
    // A storyboarded video: about three frames (with a redraw allowance) and
    // about twelve seconds of clips (with a retake allowance), plus voice and cut.
    const imageUsd = imgModel?.usd || 0.04;
    const usd = 3 * imageUsd * 1.5 + 12 * vidModel.usd_per_sec * 1.35 + 0.07;
    perVideo = Math.max(12, Math.ceil(usd / 0.1));
  }
  if (catalog?.agent?.on) {
    // The Claude director builds every ad (Haiku, Sonnet or Opus by tier): room for its redraws and retakes, plus
    // its own time (see agentCost in studioModels.ts).
    const imageUsd = imgModel?.usd || 0.04;
    const director = catalog.agent.usd?.[quality] || catalog.agent.usd?.pro || { image: 0.35, video: 1.2 };
    perImage = Math.max(4, Math.ceil((imageUsd * 2.5 + director.image) / 0.1));
    perVideo = Math.max(15, perVideo + Math.ceil(director.video / 0.1));
  }
  return Math.round(images * perImage + videos * perVideo);
}

export function modelLabel(catalog, key) {
  if (!key) return '';
  const all = [...(catalog?.image_models || []), ...(catalog?.video_models || [])];
  return all.find((item) => item.key === key)?.label || key;
}

export function creativeMedia(creative) {
  return creative?.video_url || creative?.image_url || '';
}

const csvCell = (value) => {
  const text = Array.isArray(value) ? value.join(' / ') : String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

// A sheet that drops straight into a bulk ad upload: one row per ready ad.
export function creativesCsv(creatives, catalog) {
  const header = [
    'ad_name',
    'type',
    'platform',
    'aspect_ratio',
    'headline',
    'primary_text',
    'call_to_action',
    'on_image_text',
    'spoken_line',
    'media_url',
    'thumbnail_url',
    'concept',
    'models',
  ];
  const rows = creatives.map((row, index) => [
    `${String(index + 1).padStart(3, '0')} ${row.title || ''}`.trim(),
    row.kind,
    row.platform,
    row.aspect_ratio,
    row.headline,
    row.primary_text,
    row.cta,
    row.overlay_lines || [],
    row.spoken_line,
    creativeMedia(row),
    row.image_url,
    row.concept_name,
    (row.used_models?.length ? row.used_models : [row.image_model, row.video_model])
      .filter(Boolean)
      .map((key) => modelLabel(catalog, key)),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

export function downloadText(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadFile(url, name, aspect = '') {
  try {
    const exact = aspect && !/\.mp4$/i.test(name) ? await exactImageBlob(url, aspect) : null;
    const blob = exact || (await (await fetch(url)).blob());
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  } catch (error) {
    window.open(url, '_blank', 'noopener');
  }
}

export const fileSafe = (value) =>
  String(value || 'ad')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'ad';

// What a brand kit still needs before ads can be built from it (mirrors
// base44/shared/brandKit.ts). Empty when the kit is ready.
export function brandKitGaps(brand) {
  if (!brand) return ['a brand kit'];
  const gaps = [];
  const logos = (brand.logos || []).filter((logo) => logo?.url);
  if (!logos.length && !brand.logo_url) gaps.push('a logo');
  if (!(brand.palette || []).some((colour) => /^#?[0-9a-f]{3,8}$/i.test(String(colour?.hex || '').trim()))) gaps.push('brand colours');
  if (!(brand.font_details || []).some((font) => font?.family) && !(brand.fonts || []).some(Boolean)) gaps.push('brand fonts');
  return gaps;
}

// Every picture the director made for an ad, oldest first, ending with the one
// that shipped: frames it redrew, storyboard frames, the director's own takes.
// Videos are left out: a version is something to build on in Studio.
export function versionsOf(creative) {
  const out = [];
  const seen = new Set();
  const isImage = (url) => /^(https?:\/\/|data:image\/)/.test(String(url || '')) && !/\.(mp4|mov|webm)(\?|$)/i.test(String(url));
  const add = (url, label, note = '') => {
    if (!isImage(url) || seen.has(url)) return;
    seen.add(url);
    out.push({ url, label, note: String(note || '').slice(0, 160) });
  };
  const render = creative?.render || {};
  const reviews = Array.isArray(creative?.review) ? creative.review : [];
  reviews.forEach((entry) => {
    const kind = { still: 'Frame', frame: 'Frame', film: 'Take' }[entry.stage];
    if (kind) add(entry.image, `${kind} ${entry.take || ''}`.trim(), entry.verdict === 'reshoot' || entry.verdict === 'retake' ? `Redrawn: ${entry.issues?.[0] || entry.note || ''}` : entry.note);
  });
  const shots = Array.isArray(render.film?.shots) ? render.film.shots : [];
  shots.forEach((shot) => {
    const frames = Array.isArray(shot.frames) && shot.frames.length ? shot.frames : [shot.frame_url];
    frames.forEach((url, i) => add(url, `Shot ${shot.n}${frames.length > 1 ? ` · take ${i + 1}` : ''}`, shot.role || ''));
  });
  const takes = Array.isArray(render.agent?.takes) ? render.agent.takes : [];
  takes.filter((take) => take.kind !== 'video').forEach((take, i) => add(take.url, `Director ${i + 1}`, take.note));
  add(render.prev_frame, 'Earlier frame');
  (Array.isArray(creative?.versions) ? creative.versions : []).forEach((url, i) => add(url, `Saved ${i + 1}`, 'An earlier saved version of this ad'));
  if (isImage(creative?.image_url)) {
    seen.delete(creative.image_url);
    const at = out.findIndex((item) => item.url === creative.image_url);
    if (at >= 0) out.splice(at, 1);
    out.push({ url: creative.image_url, label: creative.kind === 'video' ? 'Cover' : 'Shipped', note: '', current: true });
  }
  return out;
}

export const studioLink = (creative, base = '') =>
  `/studio/${creative.campaign_id}/edit/${creative.id}${base ? `?base=${encodeURIComponent(base)}` : ''}`;
