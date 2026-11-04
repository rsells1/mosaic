import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, Loader2, Video } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, listOf } from '@/lib/api';
import { formatName } from '@/lib/formats';
import Btn from '@/components/Btn';
import { useToast } from '@/components/ui/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

// What you can do with a finished image ad: file it into a project, or start a
// video project that opens on this exact picture.
export default function ImageAdActions({ ad }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState('');

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-picker'],
    enabled: open,
    queryFn: async () =>
      listOf(await base44.entities.Project.list({ sort: '-created_date', limit: 30 })),
  });

  const addTo = async (projectId) => {
    setBusyId(projectId);
    try {
      await base44.entities.ImageAd.update(ad.id, { project_id: projectId });
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      toast({ title: 'Added to the project', description: 'The image sits with that project now.' });
      setOpen(false);
    } catch (error) {
      toast({
        title: 'That image did not save',
        description: errorMessage(error, 'Try again in a moment.'),
        variant: 'destructive',
      });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Btn onClick={() => navigate(`/create?image=${ad.id}`)}>
        <Video size={16} strokeWidth={1.75} />
        Make a video
      </Btn>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Btn variant="secondary">
            <FolderPlus size={16} strokeWidth={1.75} />
            Add to project
          </Btn>
        </DialogTrigger>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="t-h3 text-ink">Add this image to a project</DialogTitle>
            <DialogDescription className="t-body-sm text-ink-muted">
              The image is filed with that project, next to its videos.
            </DialogDescription>
          </DialogHeader>

          {projects.length === 0 ? (
            <p className="t-body-sm text-ink-muted">
              No projects yet. Start one with this image using Make a video.
            </p>
          ) : (
            <div className="no-scrollbar max-h-[320px] space-y-2 overflow-y-auto">
              {projects.map((project) => {
                const here = project.id === ad.project_id;
                return (
                  <button
                    key={project.id}
                    type="button"
                    disabled={Boolean(busyId) || here}
                    onClick={() => addTo(project.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-card border border-line bg-raised px-3 py-2.5 text-left transition-colors hover:bg-tint disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate t-label text-ink">{project.name}</span>
                      <span className="block t-caption text-ink-muted">{formatName(project.format)}</span>
                    </span>
                    {here ? (
                      <span className="shrink-0 t-caption text-ink-muted">In this project</span>
                    ) : busyId === project.id ? (
                      <Loader2 size={15} strokeWidth={1.75} className="animate-spin text-brand" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}