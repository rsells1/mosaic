import { formatDate, formatDuration } from '@/lib/format';
import { formatName } from '@/lib/formats';

const IN_PROGRESS_ORDER = { complete: 0, failed: 3, queued: 2 };
const STOP_WORDS = new Set(
  'about after again also because been before being could every from have here into just like made make more most much only over really some than that their them then there these they this those what when where which while with would your you'.split(
    ' '
  )
);

/**
 * Splits a hook into pre / highlight / post so one word can carry the coral caption spark.
 * Numbers win, otherwise the longest word that is not a filler word.
 */
export function splitHook(hook) {
  const text = String(hook || '').trim();
  if (!text) return null;
  const words = [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’%-]*/gu)];
  const clean = (m) => m[0].toLowerCase();
  const pick =
    words.find((m) => /\d/.test(m[0])) ||
    [...words]
      .filter((m) => !STOP_WORDS.has(clean(m)))
      .sort((a, b) => b[0].length - a[0].length)[0] ||
    words[0];
  if (!pick) return { pre: text, hl: '', post: '' };
  return {
    pre: text.slice(0, pick.index),
    hl: pick[0],
    post: text.slice(pick.index + pick[0].length),
  };
}

function takeFromJob(job, script) {
  const state =
    job.status === 'complete' && job.video_url
      ? 'video'
      : job.status === 'failed'
        ? 'failed'
        : job.status === 'queued'
          ? 'queued'
          : job.status === 'complete'
            ? 'failed'
            : 'rendering';
  return {
    id: job.id,
    state,
    hook: script?.hook || '',
    caption: splitHook(script?.hook),
    scriptId: job.script_id || null,
    videoUrl: job.video_url || null,
    poster: job.thumbnail_url || job.image_url || null,
    duration: job.duration_s ? formatDuration(job.duration_s) : '',
    progress: Math.max(0, Math.min(100, job.progress || 0)),
    step: job.current_step_label || '',
  };
}

function takeFromScript(script) {
  return {
    id: script?.id || 'empty',
    state: 'draft',
    hook: script?.hook || '',
    caption: splitHook(script?.hook),
    scriptId: script?.id || null,
    videoUrl: null,
    poster: null,
    duration: '',
    progress: 0,
    step: '',
  };
}

const REEL_STATUS = {
  complete: 'ready',
  generating: 'rendering',
  draft: 'draft',
  failed: 'failed',
};

/** Joins projects with their jobs, scripts, product, creator and brand kit for the reel. */
export function buildReelProjects({
  projects,
  jobs = [],
  scripts = [],
  products = [],
  creators = [],
  brands = [],
}) {
  const productById = new Map(products.map((row) => [row.id, row]));
  const creatorById = new Map(creators.map((row) => [row.id, row]));
  const brandById = new Map(brands.map((row) => [row.id, row]));
  const scriptById = new Map(scripts.map((row) => [row.id, row]));

  return projects.map((project) => {
    const product = productById.get(project.product_id) || null;
    const ownScripts = scripts.filter((row) => row.project_id === project.id);
    const ownJobs = jobs
      .filter((row) => row.project_id === project.id)
      .sort(
        (a, b) =>
          (IN_PROGRESS_ORDER[a.status] ?? 1) - (IN_PROGRESS_ORDER[b.status] ?? 1) ||
          String(a.created_date).localeCompare(String(b.created_date))
      );

    const takes = ownJobs.length
      ? ownJobs.map((job) => takeFromJob(job, scriptById.get(job.script_id)))
      : ownScripts.length
        ? ownScripts.map(takeFromScript)
        : [takeFromScript(null)];

    const name = project.name || 'Untitled project';
    const productTitle = product?.title || '';
    const sameName =
      !productTitle || name.toLowerCase().includes(productTitle.toLowerCase());

    return {
      id: project.id,
      name,
      title: sameName ? name : `${productTitle} · ${name}`,
      productTitle: productTitle || name,
      status: REEL_STATUS[project.status] || 'draft',
      format: formatName(project.format),
      date: formatDate(project.created_date),
      creatorId: project.creator_id || null,
      creator: creatorById.get(project.creator_id) || null,
      brandName: brandById.get(product?.brand_id)?.name || '',
      hasScripts: ownScripts.length > 0,
      takes,
      done: takes.filter((take) => take.state === 'video').length,
      failed: takes.filter((take) => take.state === 'failed').length,
    };
  });
}

export function creatorFirstName(creator) {
  return String(creator?.name || 'AI creator').split(/\s+/)[0];
}

/** Status label and timeline colors. Words always accompany the color. */
export function statusInfo(project) {
  const { status, done, failed, takes, hasScripts } = project;
  const videos = (n) => `${n} ${n === 1 ? 'video' : 'videos'}`;
  if (status === 'ready') {
    return {
      text: failed ? `${videos(done)} ready · ${failed} failed` : `${videos(done)} ready`,
      chip: 'bg-raised border border-line',
      bar: 'var(--success)',
    };
  }
  if (status === 'rendering') {
    return {
      text: `Rendering video ${Math.min(done + failed + 1, takes.length)} of ${takes.length}`,
      chip: 'bg-brand-soft',
      bar: 'var(--brand)',
    };
  }
  if (status === 'failed') {
    return {
      text: done ? `${videos(done)} ready · ${failed} failed` : 'Rendering failed',
      chip: 'bg-raised border border-line',
      bar: 'var(--danger)',
    };
  }
  return {
    text: hasScripts ? 'Draft · scripts written' : 'Draft',
    chip: 'bg-coral-soft',
    bar: 'var(--line)',
  };
}
