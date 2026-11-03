import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke, listOf } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import Btn from '@/components/Btn';

const SCENE_LABELS = {
  talking_head: 'Creator on camera',
  broll: 'B-roll',
  text_card: 'Text card',
};

export default function ScriptEditor() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [rendering, setRendering] = useState(false);

  const { data: scripts = [], isLoading } = useQuery({
    queryKey: ['scripts'],
    queryFn: async () => {
      const rows = listOf(
        await base44.entities.Script.list({ sort: '-created_date', limit: 40 })
      );
      const projectIds = [...new Set(rows.map((row) => row.project_id).filter(Boolean))];
      const projects = projectIds.length
        ? listOf(
            await base44.entities.Project.filter(
              { id: { $in: projectIds } },
              { limit: 40 }
            )
          )
        : [];
      const byId = new Map(projects.map((project) => [project.id, project]));
      return rows.map((row) => ({ ...row, project: byId.get(row.project_id) || null }));
    },
  });

  const selected = scripts.find((script) => script.id === selectedId) || scripts[0] || null;

  useEffect(() => {
    if (selected) setDraft({ ...selected, scenes: selected.scenes || [] });
  }, [selected?.id]);

  if (isLoading) return <p className="t-body-sm text-ink-muted">Loading your scripts…</p>;

  if (scripts.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-line bg-canvas p-10 text-center">
        <p className="t-label text-ink">No scripts yet</p>
        <p className="mt-1 t-body-sm text-ink-muted">
          Write a set of scripts in the create flow and they show up here for editing.
        </p>
        <div className="mt-4 flex justify-center">
          <Btn as={Link} to="/create">
            Create an ad
          </Btn>
        </div>
      </div>
    );
  }

  const patch = (changes) => setDraft((prev) => ({ ...prev, ...changes }));

  const patchScene = (index, changes) => {
    setDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene, i) => (i === index ? { ...scene, ...changes } : scene)),
    }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await base44.entities.Script.update(draft.id, {
        hook: draft.hook,
        alt_hook: draft.alt_hook,
        body: draft.body,
        cta: draft.cta,
        selected: Boolean(draft.selected),
        scenes: draft.scenes,
      });
      queryClient.invalidateQueries({ queryKey: ['scripts'] });
      toast({ title: 'Script saved' });
    } catch (error) {
      toast({
        title: 'That did not save',
        description: errorMessage(error, 'Try again in a moment.'),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const render = async () => {
    setRendering(true);
    try {
      await invoke('regenerateVideo', { script_id: draft.id });
      toast({ title: 'Render started', description: 'It appears on the project page as it renders.' });
    } catch (error) {
      toast({
        title: 'That render did not start',
        description: errorMessage(error, 'Try again in a moment.'),
        variant: 'destructive',
      });
    } finally {
      setRendering(false);
    }
  };

  return (
    <div className="space-y-7">
      <header>
        <h1 className="t-h1 text-ink">Script editor</h1>
        <p className="mt-2 t-body-sm text-ink-muted">
          Rewrite any line, then render the video again from the same script.
        </p>
      </header>

      <div className="grid gap-7 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-1.5">
          {scripts.map((script) => {
            const active = selected?.id === script.id;
            return (
              <button
                key={script.id}
                type="button"
                onClick={() => setSelectedId(script.id)}
                className={`w-full rounded-card border p-3 text-left transition-colors ${
                  active ? 'border-transparent bg-brand-soft ring-2 ring-brand' : 'border-line bg-raised hover:bg-tint'
                }`}
              >
                <p className="truncate t-label text-ink">{script.hook || 'Untitled script'}</p>
                <p className="mt-0.5 truncate t-caption text-ink-muted">
                  {script.project?.name || 'Project'}
                </p>
              </button>
            );
          })}
        </aside>

        {draft ? (
          <div className="space-y-6 rounded-panel border border-line bg-raised p-5 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="t-label text-ink">{draft.project?.name || 'Script'}</p>
                {draft.project_id ? (
                  <Link
                    to={`/projects/${draft.project_id}`}
                    className="t-caption text-link hover:underline"
                  >
                    Open the project
                  </Link>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Btn variant="secondary" size="sm" onClick={render} disabled={rendering}>
                  {rendering ? (
                    <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
                  ) : null}
                  {rendering ? 'Starting…' : 'Render video · 10 credits'}
                </Btn>
                <Btn size="sm" onClick={save} disabled={saving}>
                  {saving ? 'Saving…' : 'Save script'}
                </Btn>
              </div>
            </div>

            <label className="block">
              <span className="t-caption text-ink-muted">Hook</span>
              <input
                className="field mt-1"
                value={draft.hook || ''}
                onChange={(event) => patch({ hook: event.target.value })}
              />
            </label>

            <label className="block">
              <span className="t-caption text-ink-muted">Alternative hook</span>
              <input
                className="field mt-1"
                value={draft.alt_hook || ''}
                onChange={(event) => patch({ alt_hook: event.target.value })}
              />
            </label>

            <label className="block">
              <span className="t-caption text-ink-muted">Body</span>
              <textarea
                rows={5}
                className="field mt-1 resize-y"
                value={draft.body || ''}
                onChange={(event) => patch({ body: event.target.value })}
              />
            </label>

            <label className="block">
              <span className="t-caption text-ink-muted">Call to action</span>
              <input
                className="field mt-1"
                value={draft.cta || ''}
                onChange={(event) => patch({ cta: event.target.value })}
              />
            </label>

            <section>
              <p className="t-label text-ink">Scenes</p>
              <div className="mt-2 space-y-3">
                {draft.scenes.map((scene, index) => (
                  <div key={index} className="rounded-card border border-line bg-canvas p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="t-caption text-ink-muted">
                        Scene {index + 1} · {SCENE_LABELS[scene.type] || scene.type}
                      </span>
                      <label className="flex items-center gap-1.5 t-caption text-ink-muted">
                        Seconds
                        <input
                          type="number"
                          min="1"
                          max="9"
                          value={scene.duration_s || 4}
                          onChange={(event) =>
                            patchScene(index, { duration_s: Number(event.target.value) || 1 })
                          }
                          className="field h-8 w-16 py-1"
                        />
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      className="field mt-2 resize-y"
                      value={scene.text || ''}
                      onChange={(event) => patchScene(index, { text: event.target.value })}
                    />
                  </div>
                ))}
              </div>
            </section>

            <label className="flex items-center gap-2 t-body-sm text-ink">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--brand)]"
                checked={Boolean(draft.selected)}
                onChange={(event) => patch({ selected: event.target.checked })}
              />
              Use this script the next time you render the project
            </label>
          </div>
        ) : null}
      </div>
    </div>
  );
}