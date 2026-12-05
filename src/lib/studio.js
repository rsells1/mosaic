import { base44 } from '@/api/base44Client';
import { invoke, listOf } from '@/lib/api';

export const ACTIVE = ['queued', 'keyframe', 'motion'];

export const QUALITY = [
  {
    id: 'draft',
    label: 'Draft',
    desc: 'Fast, low-cost models to find the winning angle.',
  },
  {
    id: 'pro',
    label: 'Pro',
    desc: 'The best model for each shot at sensible cost.',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    desc: 'Flagship models on every shot. Native audio, 1080p.',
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
  '9:16': { label: 'Vertical', w: 9, h: 16, where: 'Reels, TikTok, Stories' },
  '4:5': { label: 'Portrait', w: 4, h: 5, where: 'Feed' },
  '1:1': { label: 'Square', w: 1, h: 1, where: 'Feed, LinkedIn' },
  '16:9': { label: 'Landscape', w: 16, h: 9, where: 'YouTube, CTV' },
};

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
  const perImage = imgModel?.credits || TIER_IMAGE[quality] || 5;
  let perVideo = TIER_VIDEO[quality] || 14;
  if (vidModel) {
    const seconds = vidModel.durations?.[vidModel.durations.length - 1] || 8;
    perVideo = Math.max(10, perImage + Math.ceil((vidModel.usd_per_sec * seconds) / 0.1));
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

export async function downloadFile(url, name) {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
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
