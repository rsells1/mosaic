import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, FileImage, Figma, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke } from '@/lib/api';
import { TEMPLATE_ACCEPT, readTemplateFile, templateFormat } from '@/lib/templateFiles';
import Btn from '@/components/Btn';

const FORMAT_LABEL = { psd: 'Photoshop', pdf: 'PDF', figma: 'Figma', image: 'Image' };
const MAX_SOURCE_BYTES = 150 * 1024 * 1024;
const READ_BATCH = 6;

const newId = (index) => `tpl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}${index}`;

async function uploadFile(file) {
  const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
  return file_url;
}

// The brand's own ad templates: past ads and layouts (Photoshop, PDF, images
// or Figma frames). The director reads each into a layout system, and Ad
// Studio builds new stills on them.
export default function BrandTemplates({ brand, refresh }) {
  const file = useRef(null);
  const [adding, setAdding] = useState('');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [figmaOpen, setFigmaOpen] = useState(false);
  const [figmaUrl, setFigmaUrl] = useState('');
  const [figmaToken, setFigmaToken] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const templates = Array.isArray(brand.templates) ? brand.templates : [];
  const unread = templates.filter((template) => !template.spec?.layout && template.status !== 'failed');

  // The director reads every template that has not been read yet, a few at a time.
  const readAll = async (ids = []) => {
    setReading(true);
    try {
      let left = ids.length ? ids : null;
      for (let round = 0; round < 8; round += 1) {
        const batch = left ? left.slice(0, READ_BATCH) : [];
        const res = await invoke('brandTemplates', { action: 'read', brand_id: brand.id, template_ids: batch });
        if (res?.error) throw new Error(res.error);
        await refresh();
        if (left) {
          left = left.slice(READ_BATCH);
          if (!left.length) break;
        } else if (!res?.left) break;
      }
    } catch (err) {
      setError(errorMessage(err, 'The templates could not be read just now. Try again.'));
    } finally {
      setReading(false);
    }
  };

  // A template left unread (the tab closed while it was being read) is read on the next visit.
  useEffect(() => {
    if (unread.length && !reading && !adding) readAll();
    // Once per kit opened.
  }, [brand.id]);

  const writeTemplates = async (next) => {
    await base44.entities.Brand.update(brand.id, { templates: next });
    await refresh();
  };

  const addFiles = async (files) => {
    const list = [...files].filter((item) => templateFormat(item));
    if (!list.length) {
      setError('Drop Photoshop (.psd), PDF or image files.');
      return;
    }
    setError('');
    const made = [];
    try {
      for (const [index, item] of list.entries()) {
        setAdding(`Reading ${item.name}…`);
        const pages = await readTemplateFile(item);
        setAdding(`Uploading ${item.name}…`);
        // The original file is kept too, so the layout can be opened again.
        const source = templateFormat(item) !== 'image' && item.size <= MAX_SOURCE_BYTES ? await uploadFile(item).catch(() => '') : '';
        for (const [page, entry] of pages.entries()) {
          const url = await uploadFile(entry.picture);
          const { picture: _picture, ...rest } = entry;
          made.push({ ...rest, id: newId(`${index}${page}`), url, source_url: source || '', status: 'reading', added_at: new Date().toISOString() });
        }
      }
    } catch (err) {
      setError(errorMessage(err, 'That file could not be read.'));
    }
    if (made.length) {
      setAdding('Saving…');
      try {
        await writeTemplates([...templates, ...made]);
      } catch (err) {
        setError(errorMessage(err, 'The templates did not save. Try again.'));
        setAdding('');
        return;
      }
      setAdding('');
      await readAll(made.map((template) => template.id));
    }
    setAdding('');
  };

  const importFigma = async (event) => {
    event.preventDefault();
    if (!figmaUrl.trim()) return;
    setError('');
    setAdding('Exporting frames from Figma…');
    try {
      const res = await invoke('brandTemplates', { action: 'figma', brand_id: brand.id, url: figmaUrl.trim(), token: figmaToken.trim() });
      if (res?.error) throw new Error(res.error);
      setFigmaUrl('');
      setFigmaToken('');
      setFigmaOpen(false);
      await refresh();
      setAdding('');
      await readAll(res.added || []);
    } catch (err) {
      setError(errorMessage(err, 'Figma could not export that file.'));
    } finally {
      setAdding('');
    }
  };

  const remove = (id) => writeTemplates(templates.filter((template) => template.id !== id)).catch(() => setError('That change did not save.'));
  const rename = (id, name) => writeTemplates(templates.map((template) => (template.id === id ? { ...template, name } : template))).catch(() => {});
  const busy = Boolean(adding);

  return (
    <section
      aria-label="Ad templates"
      className={`rounded-card border bg-raised p-4 transition-colors ${dragOver ? 'border-brand bg-brand-soft/40' : 'border-line'}`}
      onDragOver={(event) => {
        if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        if (!busy && event.dataTransfer?.files?.length) addFiles(event.dataTransfer.files);
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <p className="t-label text-ink">Ad templates</p>
          <p className="mt-0.5 t-caption text-ink-muted">
            Your past ads and layouts — Photoshop files, PDFs, images or Figma frames. The director reads each one into a layout system, and Ad Studio builds new ads on them with
            new scenes, products and words.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="secondary" size="sm" onClick={() => setFigmaOpen((open) => !open)} disabled={busy}>
            <Figma size={14} strokeWidth={1.75} /> Import from Figma
          </Btn>
          <Btn size="sm" onClick={() => file.current?.click()} disabled={busy}>
            {busy ? <Loader2 size={14} strokeWidth={1.75} className="animate-spin" /> : <Upload size={14} strokeWidth={1.75} />} Upload templates
          </Btn>
        </div>
      </div>

      {figmaOpen ? (
        <form onSubmit={importFigma} className="mt-3 rounded-card border border-line bg-canvas p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="field h-11 flex-1"
              type="url"
              placeholder="https://www.figma.com/design/… (a file, page or frame link)"
              value={figmaUrl}
              onChange={(event) => setFigmaUrl(event.target.value)}
              aria-label="Figma link"
              disabled={busy}
            />
            <input
              className="field h-11 sm:w-64"
              type="password"
              autoComplete="off"
              placeholder="Figma access token"
              value={figmaToken}
              onChange={(event) => setFigmaToken(event.target.value)}
              aria-label="Figma personal access token"
              disabled={busy}
            />
            <Btn type="submit" variant="secondary" disabled={busy || !figmaUrl.trim()} className="shrink-0">
              Import frames
            </Btn>
          </div>
          <p className="mt-2 t-caption text-ink-muted">
            Link a file to import every top-level frame (up to 12), or a page, section or single frame. The token comes from Figma → Settings → Security → Personal access tokens
            (read access to files is enough). It is used once to export the frames and is never saved.
          </p>
        </form>
      ) : null}

      {adding || reading ? (
        <p className="mt-3 flex items-center gap-2 t-caption text-ink-muted">
          <Loader2 size={13} strokeWidth={1.75} className="animate-spin" /> {adding || 'The director is reading the layouts…'}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 flex items-center gap-2 t-body-sm text-danger">
          <AlertTriangle size={14} strokeWidth={1.75} /> {error}
        </p>
      ) : null}

      {templates.length ? (
        <div className="mt-4 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
          {templates.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              reading={reading && !template.spec?.layout && template.status !== 'failed'}
              onRemove={() => remove(template.id)}
              onRename={(name) => rename(template.id, name)}
              onRead={() => readAll([template.id])}
            />
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => file.current?.click()}
          disabled={busy}
          className="mt-4 flex w-full flex-col items-center gap-1 rounded-card border border-dashed border-ink-muted px-4 py-8 text-center transition-colors hover:bg-tint"
        >
          <FileImage size={22} strokeWidth={1.5} className="text-ink-muted" />
          <span className="t-body font-semibold text-ink">Drop your templates here</span>
          <span className="t-body-sm text-ink-muted">.psd, .pdf, .png, .jpg or .webp — or import frames from Figma</span>
        </button>
      )}

      <input
        ref={file}
        type="file"
        multiple
        accept={TEMPLATE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files;
          if (picked?.length) addFiles([...picked]);
          event.target.value = '';
        }}
      />
    </section>
  );
}

function TemplateCard({ template, reading, onRemove, onRename, onRead }) {
  const [open, setOpen] = useState(false);
  const spec = template.spec || {};
  const failed = template.status === 'failed' && !spec.layout;
  return (
    <article className="flex flex-col overflow-hidden rounded-card border border-line bg-canvas">
      <div className="group relative aspect-[4/5] bg-tint">
        <img src={template.url} alt={template.name} className="h-full w-full object-contain" loading="lazy" />
        <span className="absolute left-2 top-2 rounded-chip bg-black/70 px-2 py-0.5 t-caption text-white">
          {FORMAT_LABEL[template.format] || 'Template'}
          {template.aspect ? ` · ${template.aspect}` : ''}
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${template.name}`}
          className="absolute right-2 top-2 hidden rounded-btn bg-black/70 p-1.5 text-white/80 hover:text-white group-hover:block"
        >
          <Trash2 size={14} strokeWidth={1.75} />
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <input
          defaultValue={template.name}
          onBlur={(event) => {
            const name = event.target.value.trim();
            if (name && name !== template.name) onRename(name);
          }}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          aria-label="Template name"
          className="w-full truncate rounded bg-transparent t-label text-ink outline-none focus:ring-1 focus:ring-line"
        />
        {reading ? (
          <p className="flex items-center gap-1.5 t-caption text-ink-muted">
            <Loader2 size={12} strokeWidth={1.75} className="animate-spin" /> Reading the layout…
          </p>
        ) : failed ? (
          <p className="flex items-center gap-1.5 t-caption text-danger">
            Could not read it.
            <button type="button" onClick={onRead} className="inline-flex items-center gap-1 underline">
              <RefreshCw size={11} strokeWidth={2} /> Try again
            </button>
          </p>
        ) : spec.layout ? (
          <>
            <p className="t-caption text-ink-muted">
              {spec.kind ? <span className="font-semibold text-ink">{spec.kind}. </span> : null}
              {spec.summary}
            </p>
            <button type="button" onClick={() => setOpen((value) => !value)} className="mt-1 inline-flex items-center gap-1 self-start t-caption text-ink-muted hover:text-ink">
              <ChevronDown size={12} strokeWidth={2} className={open ? 'rotate-180' : ''} /> {open ? 'Hide' : 'Layout system'}
            </button>
            {open ? (
              <dl className="mt-1 space-y-1.5 t-caption">
                {[
                  ['Layout', spec.layout],
                  ['Type', spec.type],
                  ['Devices', spec.devices],
                  ['Picture', spec.photo],
                  ['Copy', spec.copy],
                  ['Best for', spec.use_for],
                ]
                  .filter(([, value]) => value)
                  .map(([label, value]) => (
                    <div key={label}>
                      <dt className="font-semibold text-ink">{label}</dt>
                      <dd className="text-ink-muted">{value}</dd>
                    </div>
                  ))}
              </dl>
            ) : null}
          </>
        ) : (
          <button type="button" onClick={onRead} className="self-start t-caption text-ink-muted underline">
            Read the layout
          </button>
        )}
      </div>
    </article>
  );
}
