import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Switch } from '@/components/ui/switch';
import { invoke } from '@/lib/api';
import Btn from '@/components/Btn';
import JobTile from '@/components/create/JobTile';
import VideoPlayerDialog from '@/components/VideoPlayerDialog';

export default function StepVideos({ project }) {
  const queryClient = useQueryClient();
  const [player, setPlayer] = useState(null);
  const [devFail, setDevFail] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ['jobs', project.id],
    queryFn: () => invoke('tickVideoJobs', { project_id: project.id }),
    enabled: Boolean(project?.id),
    refetchInterval: (query) => {
      const jobs = query.state.data?.jobs || [];
      return jobs.some((job) => job.status !== 'complete' && job.status !== 'failed') ? 2000 : false;
    },
  });

  const jobs = data?.jobs || [];
  const allDone = jobs.length > 0 && jobs.every((job) => job.status === 'complete' || job.status === 'failed');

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

  return (
    <div className="space-y-8">
      <header>
        <h2 className="t-h2 text-ink">Your videos are rendering</h2>
        <p className="mt-2 t-body-sm text-ink-muted">
          About a minute. You can leave this page — rendering keeps going.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {jobs.map((job, index) => (
          <JobTile
            key={job.id}
            job={job}
            index={index}
            onPlay={() => setPlayer(job.video_url)}
            onRetry={() => retry(job.id)}
          />
        ))}
      </div>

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
    </div>
  );
}