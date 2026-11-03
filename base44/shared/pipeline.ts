export const SAMPLE_VIDEO =
  'https://media.base44.com/videos/public/6ae9f52c9df9cbdd87e7062e/e88daf5b9_Creator_sample_clip.mp4';

export const THUMBNAILS = [
  'https://media.base44.com/images/public/6ae9f52c9df9cbdd87e7062e/1a1b7fbea_generated_image.png',
  'https://media.base44.com/images/public/6ae9f52c9df9cbdd87e7062e/2efec98ba_generated_image.png',
  'https://media.base44.com/images/public/6ae9f52c9df9cbdd87e7062e/43e76e3ee_generated_image.png',
];

const PHASES = [
  { status: 'writing', label: 'Writing', until: 0.14 },
  { status: 'voicing', label: 'Voicing', until: 0.34 },
  { status: 'rendering_creator', label: 'Rendering AI creator', until: 0.6 },
  { status: 'rendering_broll', label: 'Rendering b-roll', until: 0.8 },
  { status: 'assembling', label: 'Assembling', until: 0.92 },
  { status: 'uploading', label: 'Uploading', until: 0.99 },
];

function hash(value) {
  let h = 0;
  const text = String(value || '');
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) % 1000003;
  }
  return h;
}

// Each job gets its own total so the three videos finish at different times.
function jobDuration(job) {
  return 42 + (hash(job.id) % 17);
}

export function advanceJob(job, scriptDuration) {
  const started = Date.parse(job.started_at || job.created_date);
  if (!Number.isFinite(started)) return null;
  const elapsed = (Date.now() - started) / 1000;
  if (elapsed <= 0) return null;

  const total = jobDuration(job);
  const progress = Math.min(1, elapsed / total);

  if (progress >= 1) {
    return {
      status: 'complete',
      progress: 100,
      current_step_label: 'Ready',
      video_url: SAMPLE_VIDEO,
      thumbnail_url: THUMBNAILS[hash(job.id) % THUMBNAILS.length],
      duration_s: scriptDuration || 24,
    };
  }

  const phase = PHASES.find((item) => progress < item.until) || PHASES[PHASES.length - 1];
  const pct = Math.max(1, Math.round(progress * 100));
  if (job.status === phase.status && job.progress === pct) return null;
  return { status: phase.status, progress: pct, current_step_label: phase.label };
}

export function sceneDuration(scenes) {
  if (!Array.isArray(scenes)) return 0;
  return scenes.reduce((sum, scene) => sum + (Number(scene.duration_s) || 0), 0);
}