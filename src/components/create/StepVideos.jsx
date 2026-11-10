import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Switch } from '@/components/ui/switch';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke, listOf } from '@/lib/api';
import { CREDITS_PER_IMAGE } from '@/lib/formats';
import Btn from '@/components/Btn';
import AdProductionCard from '@/components/create/AdProductionCard';
import ImageAdOffer from '@/components/create/ImageAdOffer';
import ImageAdSet from '@/components/create/ImageAdSet';
import VideoPlayerDialog from '@/components/VideoPlayerDialog';

const isBusy = (job) =>
  job.status !== 'complete' &&
  job.status !== 'failed' &&
  job.status !== 'storyboard' &&
  job.status !== 'direction';

export default function StepVideos({ project }) {
  const queryClient = useQueryClient();
  const [player, setPlayer] = useState(null);
  const [devFail, setDevFail] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [imageAds, setImageAds] = useState([]);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState('');
  const offered = useRef(false);

  const { data, refetch } = useQuery({
    queryKey: ['jobs', project.id],
    queryFn: () => invoke('tickVideoJobs', { project_id: project.id }),
    enabled: Boolean(project?.id),
    refetchInterval: (query) => {
      const jobs = query.state.data?.jobs || [];
      return jobs.some(isBusy) ? 2000 : false;
    },
  });

  const { data: scripts = [] } = useQuery({
    queryKey: ['scripts', project.id],
    queryFn: async () =>
      listOf(await base44.entities.Script.filter({ project_id: project.id }, { limit: 10 })),
    enabled: Boolean(project?.id),
  });

  const { data: filedAds = [] } = useQuery({
    queryKey: ['project-image-ads', project.id],
    queryFn: async () =>
      listOf(
        await base44.entities.ImageAd.filter(
          { project_id: project.id },
          { sort: '-created_date', limit: 8 }
        )
      ),
    enabled: Boolean(project?.id),
  });

  const jobs = data?.jobs || [];
  const running = jobs.some(isBusy);
  const storyboarded = jobs.filter((job) => job.status === 'storyboard').length;
  const directed = jobs.filter((job) => job.status === 'direction').length;
  const allDone = jobs.length > 0 && jobs.every((job) => job.status === 'complete' || job.status === 'failed');

  // The offer appears once per visit, and never over a project that already has
  // its image ads.
  useEffect(() => {
    if (offered.current || jobs.length === 0) return;
    offered.current = true;
    if (filedAds.length === 0) setOfferOpen(true);
  }, [jobs.length, filedAds.length]);

  const makeImageAds = async () => {
    setOfferBusy(true);
    setOfferError('');
    try {
      const result = await invoke('generateAdSet', { project_id: project.id });
      setImageAds(result.ads || []);
      setOfferOpen(false);
      queryClient.invalidateQueries({ queryKey: ['account'] });
    } catch (error) {
      setOfferError(errorMessage(error, 'Those image ads could not start.'));
    } finally {
      setOfferBusy(false);
    }
  };

  useEffect(() => {
    if (allDone) queryClient.invalidateQueries({ queryKey: ['account'] });
  }, [allDone, queryClient]);

  const build = async (job, shots) => {
    setBusy(job.id);
    setError('');
    try {
      await invoke('buildVideo', { job_id: job.id, project_id: project.id, shots });
      refetch();
    } catch (err) {
      setError(errorMessage(err, 'That video could not start.'));
    } finally {
      setBusy('');
    }
  };

  const redraw = async (job, sceneIndex) => {
    setBusy(`${job.id}-${sceneIndex}`);
    setError('');
    try {
      await invoke('regenerateScene', { job_id: job.id, scene_index: sceneIndex });
      refetch();
    } catch (err) {
      setError(errorMessage(err, 'That scene could not be redrawn.'));
    } finally {
      setBusy('');
    }
  };

  const retry = async (jobId) => {
    await invoke('retryVideoJob', { job_id: jobId });
    queryClient.invalidateQueries({ queryKey: ['account'] });
    refetch();
  };

  const forceFail = async (checked) => {
    setDevFail(checked);
    if (!checked) return;
    const target = jobs.find(isBusy);
    if (!target) return;
    await invoke('failVideoJob', { job_id: target.id });
    queryClient.invalidateQueries({ queryKey: ['account'] });
    refetch();
  };

  const headlineFor = (job) => scripts.find((script) => script.id === job.script_id)?.hook || '';

  const title = allDone
    ? `Your ${jobs.length} ads are ready`
    : directed > 0
      ? 'Your direction is ready'
      : storyboarded > 0
        ? 'Your scenes are ready'
        : `Your ${jobs.length || 4} ads are being written`;

  const blurb = directed > 0
    ? 'Each ad is written shot by shot first: what the creator does with the product, and the words the voiceover says over it. Edit anything you want, approve it, and the shots are drawn from your version.'
    : storyboarded > 0
      ? 'Every ad is drawn scene by scene first. Redraw anything you want changed, then build the video: the cuts are filmed from these scenes and stitched into one file.'
      : 'Each ad is written first, then drawn scene by scene, then filmed cut by cut and stitched into one 9:16 video. You can leave this page — the work keeps going.';

  return (
    <div className="space-y-8">
      <header>
        <h2 className="t-h2 text-ink">{title}</h2>
        <p className="mt-2 max-w-[62ch] t-body-sm text-ink-muted">{blurb}</p>
      </header>

      {error ? <p className="t-body-sm text-danger">{error}</p> : null}

      <div className="space-y-4">
        {jobs.map((job, index) => (
          <AdProductionCard
            key={job.id}
            job={job}
            index={index}
            headline={headlineFor(job)}
            building={busy === job.id}
            onBuild={(shots) => build(job, shots)}
            onRedraw={(sceneIndex) => redraw(job, sceneIndex)}
            onPlay={job.status === 'complete' ? () => setPlayer(job.video_url) : undefined}
            onRetry={() => retry(job.id)}
          />
        ))}
      </div>

      <ImageAdSet ads={imageAds.length > 0 ? imageAds : filedAds} />

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <div className="flex items-center gap-2">
          <Switch id="dev-fail" checked={devFail} onCheckedChange={forceFail} />
          <label htmlFor="dev-fail" className="t-caption text-ink-muted">
            Dev: force one video to fail
          </label>
        </div>
        <Btn as={Link} to={`/projects/${project.id}`} variant={running ? 'secondary' : 'primary'}>
          Open project
        </Btn>
      </div>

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