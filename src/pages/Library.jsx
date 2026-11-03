import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Film, Loader2, RotateCw, Share2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke, listOf } from '@/lib/api';
import { formatDuration } from '@/lib/format';
import { useToast } from '@/components/ui/use-toast';
import Btn from '@/components/Btn';
import VideoPlayerDialog from '@/components/VideoPlayerDialog';

export default function Library() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [player, setPlayer] = useState(null);
  const [busyId, setBusyId] = useState('');

  const { data: videos = [], isLoading } = useQuery({
    queryKey: ['library'],
    queryFn: async () => {
      const rows = listOf(
        await base44.entities.VideoJob.filter(
          { status: 'complete' },
          { sort: '-created_date', limit: 24 }
        )
      );
      const projectIds = [...new Set(rows.map((row) => row.project_id).filter(Boolean))];
      const projects = projectIds.length
        ? listOf(
            await base44.entities.Project.filter(
              { id: { $in: projectIds } },
              { limit: 24 }
            )
          )
        : [];
      const byId = new Map(projects.map((project) => [project.id, project]));
      return rows.map((row) => ({ ...row, project: byId.get(row.project_id) || null }));
    },
  });

  const share = async (video) => {
    try {
      await navigator.clipboard.writeText(video.video_url);
      toast({ title: 'Link copied', description: 'Anyone with the link can watch this video.' });
    } catch (error) {
      toast({ title: 'Could not copy the link', variant: 'destructive' });
    }
  };

  const rerun = async (video) => {
    if (!video.script_id) return;
    setBusyId(video.id);
    try {
      await invoke('regenerateVideo', { script_id: video.script_id });
      queryClient.invalidateQueries({ queryKey: ['account'] });
      navigate(`/projects/${video.project_id}`);
    } catch (error) {
      toast({
        title: 'That re-run did not start',
        description: errorMessage(error, 'Try again in a moment.'),
        variant: 'destructive',
      });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="t-h1 text-ink">Library</h1>
          <p className="mt-2 t-body-sm text-ink-muted">
            Every finished video. Download it, share the link, or run the script again.
          </p>
        </div>
        <Btn as={Link} to="/create">
          Create an ad
        </Btn>
      </header>

      {isLoading ? <p className="t-body-sm text-ink-muted">Loading your videos…</p> : null}

      {!isLoading && videos.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-canvas p-10 text-center">
          <Film size={22} strokeWidth={1.75} className="mx-auto text-ink-muted" />
          <p className="mt-3 t-label text-ink">No finished videos yet</p>
          <p className="mt-1 t-body-sm text-ink-muted">
            Your first render lands here, ready to download.
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
        {videos.map((video) => (
          <article key={video.id} className="overflow-hidden rounded-card border border-line bg-raised">
            <button
              type="button"
              onClick={() => setPlayer(video.video_url)}
              className="relative block aspect-[9/16] w-full bg-tint"
              aria-label="Play video"
            >
              {video.thumbnail_url ? (
                <img
                  src={video.thumbnail_url}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <video
                  src={video.video_url}
                  muted
                  playsInline
                  preload="metadata"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <span className="absolute bottom-2 left-2 rounded-chip bg-[#121218]/72 px-1.5 py-0.5 t-caption text-white">
                9:16 · {formatDuration(video.duration_s || 0)}
              </span>
            </button>

            <div className="space-y-2 p-3">
              <Link
                to={video.project_id ? `/projects/${video.project_id}` : '/projects'}
                className="block truncate t-label text-ink hover:underline"
              >
                {video.project?.name || 'Video'}
              </Link>
              <div className="flex items-center gap-1">
                <a
                  href={video.video_url}
                  download
                  className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-chip border border-line t-caption text-ink hover:bg-tint"
                >
                  <Download size={13} strokeWidth={1.9} />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => share(video)}
                  aria-label="Copy share link"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-chip border border-line text-ink hover:bg-tint"
                >
                  <Share2 size={13} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  onClick={() => rerun(video)}
                  disabled={busyId === video.id}
                  aria-label="Run this script again"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-chip border border-line text-ink hover:bg-tint disabled:opacity-50"
                >
                  {busyId === video.id ? (
                    <Loader2 size={13} strokeWidth={1.9} className="animate-spin" />
                  ) : (
                    <RotateCw size={13} strokeWidth={1.9} />
                  )}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <VideoPlayerDialog
        videoUrl={player}
        open={Boolean(player)}
        onOpenChange={(open) => !open && setPlayer(null)}
      />
    </div>
  );
}