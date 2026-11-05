import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Switch } from '@/components/ui/switch';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke, listOf } from '@/lib/api';
import { CREDITS_PER_IMAGE } from '@/lib/formats';
import Btn from '@/components/Btn';
import JobTile from '@/components/create/JobTile';
import ImageAdOffer from '@/components/create/ImageAdOffer';
import ImageAdSet from '@/components/create/ImageAdSet';
import VideoPlayerDialog from '@/components/VideoPlayerDialog';

export default function StepVideos({ project }) {
  const queryClient = useQueryClient();
  const [player, setPlayer] = useState(null);
  const [devFail, setDevFail] = useState(false);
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
      return jobs.some((job) => job.status !== 'complete' && job.status !== 'failed') ? 2000 : false;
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

  const retry = async (jobId) => {
    await invoke('retryVideoJob', { job_id: jobId });
    queryClient.invalidateQueries({ queryKey: ['account'] });
    refetch();
  };

  const forceFail = async (checked) => {
    setDevFail(checked);
    if (!checked) return;
    const target = jobs.find((job) => job.status !== 'complete' && job.status !== 'failed');
    if (!target) return;
    await invoke('failVideoJob', { job_id: target.id });
    queryClient.invalidateQueries({ queryKey: ['account'] });
    refetch();
  };

  const headlineFor = (job) =>
    scripts.find((script) => script.id === job.script_id)?.hook || '';

  return (
    <div className="space-y-8">
      <header>
        <h2 className="t-h2 text-ink">
          {allDone ? `Your ${jobs.length} ads are ready` : `Your ${jobs.length || 4} ads are rendering`}
        </h2>
        <p className="mt-2 t-body-sm text-ink-muted">
          Each ad comes as a still and a video, both 9:16. Stills land first, the videos follow. You
          can leave this page — rendering keeps going.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {jobs.map((job, index) => (
          <JobTile
            key={job.id}
            job={job}
            index={index}
            headline={headlineFor(job)}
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
        <Btn as={Link} to={`/projects/${project.id}`}>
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