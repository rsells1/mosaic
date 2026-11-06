import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, Info, RotateCcw } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, fetchCreators, invoke, listOf } from '@/lib/api';
import { CREDITS_PER_IMAGE } from '@/lib/formats';
import AdProductionCard from '@/components/create/AdProductionCard';
import ImageAdOffer from '@/components/create/ImageAdOffer';
import ImageAdSet from '@/components/create/ImageAdSet';
import { formatDuration, formatDate } from '@/lib/format';
import { formatName } from '@/lib/formats';
import Btn from '@/components/Btn';
import StatusBadge from '@/components/StatusBadge';
import VideoTile from '@/components/VideoTile';
import VideoPlayerDialog from '@/components/VideoPlayerDialog';
import { Image } from '@/components/ui/image';
import Chip from '@/components/Chip';

export default function ProjectDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [player, setPlayer] = useState(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['project', id],
    queryFn: async () => {
      const project = await base44.entities.Project.get(id);
      const [product, scriptPage, imagePage, tick] = await Promise.all([
        project.product_id
          ? base44.entities.Product.get(project.product_id).catch(() => null)
          : Promise.resolve(null),
        base44.entities.Script.filter({ project_id: id }, { sort: 'created_date', limit: 20 }),
        base44.entities.ImageAd.filter({ project_id: id }, { sort: 'created_date', limit: 24 }),
        invoke('tickVideoJobs', { project_id: id }).catch(() => null),
      ]);
      return {
        project: tick?.project || project,
        product,
        scripts: listOf(scriptPage),
        images: listOf(imagePage),
        jobs: tick?.jobs || [],
      };
    },
    refetchInterval: (query) => {
      const jobs = query.state.data?.jobs || [];
      return jobs.some(
        (job) =>
          job.status !== 'complete' &&
          job.status !== 'failed' &&
          job.status !== 'storyboard' &&
          job.status !== 'direction'
      )
        ? 2500
        : false;
    },
  });

  const { data: creators = [] } = useQuery({ queryKey: ['creators'], queryFn: fetchCreators });
  const creator = creators.find((item) => item.id === data?.project?.creator_id);
  const jobs = data?.jobs || [];
  const ready = jobs.filter((job) => job.status === 'complete' && job.video_url);
  const ads = data?.images || [];
  const renderingAds = ads.filter((ad) => ad.status !== 'ready' || !ad.image_url);
  const readyAds = ads.filter((ad) => ad.image_url);
  // The direction and the storyboard both wait on the user, so nothing is
  // rendering and nothing should pop up over what they are about to review.
  const waitingOnUser = (job) => job.status === 'direction' || job.status === 'storyboard';
  const rendering = jobs.some(
    (job) => job.status !== 'complete' && job.status !== 'failed' && !waitingOnUser(job)
  );
  const waiting = jobs.filter(waitingOnUser);
  const inGrid = jobs.filter((job) => !waitingOnUser(job));

  const [building, setBuilding] = useState('');
  const [error, setError] = useState('');

  // The scenes are approved by the user, so the video only starts on their say.
  const build = async (jobId, shots) => {
    setBuilding(jobId);
    setError('');
    try {
      await invoke('buildVideo', { job_id: jobId, project_id: id, shots });
      refetch();
    } catch (err) {
      setError(errorMessage(err, 'That video could not start.'));
    } finally {
      setBuilding('');
    }
  };

  const redrawScene = async (jobId, sceneIndex) => {
    setError('');
    try {
      await invoke('regenerateScene', { job_id: jobId, scene_index: sceneIndex });
      refetch();
    } catch (err) {
      setError(errorMessage(err, 'That scene could not be redrawn.'));
    }
  };

  const [offerOpen, setOfferOpen] = useState(false);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState('');
  const offered = useRef(false);

  // Offered once, while the videos are still rendering: four image ads land in
  // this project in seconds, so there is something to post straight away.
  useEffect(() => {
    if (offered.current || !rendering) return;
    offered.current = true;
    if (ads.length === 0) setOfferOpen(true);
  }, [rendering, ads.length]);

  const makeImageAds = async () => {
    setOfferBusy(true);
    setOfferError('');
    try {
      await invoke('generateAdSet', { project_id: id });
      setOfferOpen(false);
      queryClient.invalidateQueries({ queryKey: ['account'] });
      refetch();
    } catch (error) {
      setOfferError(errorMessage(error, 'Those image ads could not start.'));
    } finally {
      setOfferBusy(false);
    }
  };

  const download = (url, index) => {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `mosaic-${index + 1}.mp4`;
    anchor.target = '_blank';
    anchor.rel = 'noreferrer';
    anchor.click();
  };

  const downloadAll = () => {
    ready.forEach((job, index) => setTimeout(() => download(job.video_url, index), index * 400));
  };

  const tryAnotherHook = async (scriptId) => {
    await invoke('regenerateVideo', { script_id: scriptId });
    queryClient.invalidateQueries({ queryKey: ['account'] });
    refetch();
  };

  if (isLoading) {
    return <div className="h-[60vh] animate-pulse rounded-panel border border-line bg-tint" />;
  }

  if (!data?.project) {
    return (
      <div className="rounded-panel border border-line bg-raised p-10 text-center">
        <p className="t-h3 text-ink">That project does not exist.</p>
        <Btn as={Link} to="/projects" variant="secondary" className="mt-4">
          Back to projects
        </Btn>
      </div>
    );
  }

  const { project, product, scripts } = data;
  const brief = product?.brief || {};

  return (
    <div className="space-y-10">
      <div>
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 t-body-sm text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
          Projects
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="t-h1 text-ink">{project.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={project.status} />
              <p className="t-body-sm text-ink-muted">
                {formatName(project.format)} · {creator ? `${creator.name} (AI creator)` : 'AI creator'} ·{' '}
                {formatDate(project.created_date)}
              </p>
            </div>
          </div>
          <Btn onClick={downloadAll} disabled={ready.length === 0}>
            <Download size={20} strokeWidth={1.75} />
            Download all
          </Btn>
        </div>
      </div>

      <section>
        {waiting.length > 0 ? (
          <>
            <p className="mb-3 t-body-sm text-ink-muted">
              {waiting.length === 1
                ? 'One ad is waiting on you.'
                : `${waiting.length} ads are waiting on you.`}{' '}
              Approve the direction to draw its scenes, redraw anything you do not like, then build
              the video.
            </p>
            {error ? <p className="mb-3 t-body-sm text-danger">{error}</p> : null}
            <div className="mb-6 space-y-4">
              {waiting.map((job) => (
                <AdProductionCard
                  key={job.id}
                  job={job}
                  index={jobs.indexOf(job)}
                  headline={scripts.find((item) => item.id === job.script_id)?.hook || ''}
                  building={building === job.id}
                  onBuild={(shots) => build(job.id, shots)}
                  onRedraw={(sceneIndex) => redrawScene(job.id, sceneIndex)}
                />
              ))}
            </div>
          </>
        ) : null}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
          {inGrid.map((job, index) => {
            const script = scripts.find((item) => item.id === job.script_id);
            return (
              <div key={job.id} className="space-y-2">
                {job.status === 'complete' ? (
                  <VideoTile
                    src={job.thumbnail_url}
                    alt={`Video ${index + 1}`}
                    caption={`9:16 · ${formatDuration(job.duration_s || 24)}`}
                    onClick={() => setPlayer(job.video_url)}
                    className="aspect-[9/16]"
                  />
                ) : job.image_url ? (
                  <VideoTile
                    src={job.image_url}
                    alt={`Ad ${index + 1} preview`}
                    className="aspect-[9/16]"
                    rounded="rounded-card"
                  >
                    <span className="absolute inset-0 bg-[#121218]/45" />
                    <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-3">
                      <span className="block h-1 w-full overflow-hidden rounded-full bg-white/25">
                        <span
                          className="block h-full rounded-full bg-white transition-all duration-700"
                          style={{ width: `${Math.max(4, Math.min(100, job.progress || 0))}%` }}
                        />
                      </span>
                      <span className="block t-caption text-white">
                        {job.status === 'failed' ? 'Rendering stopped' : job.current_step_label || 'Rendering'}
                      </span>
                    </span>
                  </VideoTile>
                ) : (
                  <div className="flex aspect-[9/16] flex-col justify-between rounded-card border border-line bg-tint p-4">
                    <p className="t-caption text-ink-muted">
                      {job.status === 'failed' ? 'Failed' : 'Rendering'}
                    </p>
                    <div className="space-y-2">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full bg-brand transition-all duration-700"
                          style={{ width: `${Math.max(4, Math.min(100, job.progress || 0))}%` }}
                        />
                      </div>
                      <p className="t-body-sm text-ink-muted">
                        {job.status === 'failed'
                          ? job.error_message || 'Rendering stopped.'
                          : job.current_step_label || 'Queued'}
                      </p>
                    </div>
                  </div>
                )}
                {job.status === 'failed' && job.error_message ? (
                  <p className="t-caption text-danger">{job.error_message}</p>
                ) : null}
                {job.status === 'complete' ? (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => download(job.video_url, index)}
                      className="inline-flex items-center gap-1.5 t-caption text-ink-muted transition-colors hover:text-ink"
                    >
                      <Download size={14} strokeWidth={1.75} />
                      Download
                    </button>
                    {script ? (
                      <button
                        type="button"
                        onClick={() => tryAnotherHook(script.id)}
                        className="inline-flex items-center gap-1.5 t-caption text-ink-muted transition-colors hover:text-ink"
                      >
                        <RotateCcw size={14} strokeWidth={1.75} />
                        Try another hook
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {renderingAds.length > 0 ? <ImageAdSet ads={renderingAds} /> : null}

      {readyAds.length > 0 ? (
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="t-h3 text-ink">Images in this project</h2>
            <Link to="/create/image" className="t-caption text-link underline-offset-2 hover:underline">
              Make another image
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {readyAds.map((image) => (
              <a
                key={image.id}
                href={image.image_url}
                target="_blank"
                rel="noreferrer"
                className="group relative aspect-[9/16] overflow-hidden rounded-card border border-line bg-tint"
              >
                <Image
                  src={image.image_url}
                  alt={image.headline || 'Image ad'}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
                {image.image_url === project.frame_url ? (
                  <span className="absolute inset-x-1.5 bottom-1.5 rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-white">
                    Opening frame
                  </span>
                ) : null}
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {product ? (
        <section className="rounded-panel border border-line bg-raised p-6">
          <p className="t-caption text-ink-muted">Product</p>
          <div className="mt-3 flex flex-col gap-5 sm:flex-row">
            {product.images?.[0] ? (
              <div className="relative h-32 w-24 shrink-0 overflow-hidden rounded-card border border-line bg-tint">
                <Image src={product.images[0]} alt="" className="absolute inset-0 h-full w-full object-cover" />
              </div>
            ) : null}
            <div className="space-y-3">
              <h2 className="t-h3 text-ink">{product.title}</h2>
              <p className="max-w-[60ch] t-body-sm text-ink-muted">{product.description}</p>
              <div className="flex flex-wrap gap-2">
                {brief.price ? <Chip tone="neutral">{brief.price}</Chip> : null}
                {brief.audience ? <Chip tone="neutral">{brief.audience}</Chip> : null}
                {brief.tone ? <Chip tone="neutral">{brief.tone}</Chip> : null}
              </div>
              {brief.benefits?.length ? (
                <div className="flex flex-wrap gap-2">
                  {brief.benefits.map((benefit) => (
                    <Chip key={benefit}>{benefit}</Chip>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {scripts.length > 0 ? (
        <section>
          <h2 className="t-h3 text-ink">Scripts used</h2>
          <div className="mt-3 space-y-2">
            {scripts.map((script, index) => (
              <details key={script.id} className="rounded-card border border-line bg-raised p-4">
                <summary className="cursor-pointer t-label text-ink">
                  Script {index + 1} · {script.hook}
                </summary>
                <p className="mt-3 whitespace-pre-line t-body-sm text-ink-muted">{script.body}</p>
                <p className="mt-2 t-body-sm text-ink">{script.cta}</p>
                <p className="mt-2 t-caption text-ink-muted">Alt hook: {script.alt_hook}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      <p className="flex items-center gap-2 border-t border-line pt-6 t-caption text-ink-muted">
        <Info size={14} strokeWidth={1.75} />
        AI-generated · includes AI creator
      </p>

      <VideoPlayerDialog videoUrl={player} open={Boolean(player)} onOpenChange={(open) => !open && setPlayer(null)} />

      <ImageAdOffer
        open={offerOpen}
        onOpenChange={setOfferOpen}
        onAccept={makeImageAds}
        busy={offerBusy}
        error={offerError}
        cost={4 * CREDITS_PER_IMAGE}
      />
    </div>
  );
}