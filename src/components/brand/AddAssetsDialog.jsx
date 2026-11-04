import { useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import Btn from '@/components/Btn';

const KINDS = [
  { id: 'products', label: 'Product photo', file: true },
  { id: 'logos', label: 'Logo', file: true },
  { id: 'icons', label: 'Icon', file: true },
  { id: 'images', label: 'Brand image', file: true },
  { id: 'videos', label: 'Footage', file: true },
  { id: 'palette', label: 'Color' },
  { id: 'font_details', label: 'Font' },
];

const baseName = (file) => file.name.replace(/\.[^.]+$/, '');
const extension = (name) => (name.match(/\.([a-z0-9]+)(?:\?|$)/i)?.[1] || '').toLowerCase();

function fileEntry(kind, url, name) {
  const format = extension(url);
  if (kind === 'products') return { name, image: url, images: [url], price: '', url: '', source: 'upload' };
  if (kind === 'logos') return { url, kind: 'primary', name, format, on_dark: false, source: 'upload' };
  if (kind === 'icons') return { url, kind: 'ui', name, format, source: 'upload' };
  if (kind === 'images') return { url, kind: 'upload', name, source: 'upload' };
  return { url, name, source: 'upload' };
}

export default function AddAssetsDialog({ open, onOpenChange, onAdd }) {
  const [kind, setKind] = useState('products');
  const [link, setLink] = useState('');
  const [hex, setHex] = useState('#2f5bff');
  const [colorName, setColorName] = useState('');
  const [family, setFamily] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const current = KINDS.find((item) => item.id === kind);

  const reset = () => {
    setLink('');
    setColorName('');
    setFamily('');
    setError('');
  };

  const addEntries = async (entries) => {
    await onAdd(kind, entries);
    reset();
    onOpenChange(false);
  };

  const addFiles = async (files) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    const wanted = kind === 'videos' ? 'video/' : 'image/';
    if (list.some((file) => !file.type.startsWith(wanted))) {
      setError(kind === 'videos' ? 'Footage has to be a video file.' : 'That has to be an image file.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const entries = await Promise.all(
        list.map(async (file) => {
          const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
          return fileEntry(kind, file_url, baseName(file));
        })
      );
      await addEntries(entries);
    } catch (err) {
      setError('That file did not upload. Try another one.');
    } finally {
      setBusy(false);
    }
  };

  const addLink = async () => {
    let url;
    try {
      url = new URL(link.trim());
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
    } catch (err) {
      setError('Paste a full link to the file.');
      return;
    }
    const name = decodeURIComponent(url.pathname.split('/').pop() || 'Asset').replace(/\.[^.]+$/, '');
    setBusy(true);
    setError('');
    try {
      await addEntries([fileEntry(kind, url.href, name)]);
    } catch (err) {
      setError('That did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const addValue = async () => {
    if (kind === 'font_details' && !family.trim()) {
      setError('Type a font name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await addEntries([
        kind === 'palette'
          ? { hex: hex.toLowerCase(), role: 'accent', name: colorName.trim(), source: 'upload' }
          : { family: family.trim(), role: 'Headlines', weights: [], provider: '', source: 'upload' },
      ]);
    } catch (err) {
      setError('That did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px] rounded-card border-line bg-raised">
        <DialogTitle className="t-h3 text-ink">Add assets</DialogTitle>

        <div role="group" aria-label="Asset type" className="flex flex-wrap gap-2">
          {KINDS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === kind}
              onClick={() => {
                setKind(item.id);
                setError('');
              }}
              className={`rounded-chip border px-2.5 py-1.5 t-caption transition-colors ${
                item.id === kind
                  ? 'border-ink bg-ink text-canvas'
                  : 'border-line bg-raised text-ink hover:bg-tint'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {current.file ? (
          <div className="space-y-3">
            <label
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                addFiles(event.dataTransfer.files);
              }}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed p-8 text-center transition-colors ${
                dragging ? 'border-brand bg-brand-soft' : 'border-ink-muted hover:bg-tint'
              }`}
            >
              <input
                type="file"
                multiple
                accept={kind === 'videos' ? 'video/*' : 'image/*'}
                className="sr-only"
                disabled={busy}
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              {busy ? (
                <Loader2 size={20} strokeWidth={1.75} className="animate-spin text-ink-muted" />
              ) : (
                <Upload size={20} strokeWidth={1.75} className="text-ink-muted" />
              )}
              <span className="t-label text-ink">{busy ? 'Adding…' : 'Drop files or choose them'}</span>
            </label>
            <div className="flex gap-2">
              <input
                className="field"
                type="url"
                placeholder="Or paste a link to the file"
                aria-label="Link to the file"
                value={link}
                onChange={(event) => setLink(event.target.value)}
              />
              <Btn variant="secondary" onClick={addLink} disabled={busy || !link.trim()}>
                Add
              </Btn>
            </div>
          </div>
        ) : null}

        {kind === 'palette' ? (
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Color"
              value={hex}
              onChange={(event) => setHex(event.target.value)}
              className="h-11 w-14 shrink-0 cursor-pointer rounded-btn border border-line bg-raised p-1"
            />
            <input
              className="field"
              placeholder="Name, like Deep plum"
              aria-label="Color name"
              value={colorName}
              onChange={(event) => setColorName(event.target.value)}
            />
            <Btn variant="secondary" onClick={addValue} disabled={busy}>
              Add
            </Btn>
          </div>
        ) : null}

        {kind === 'font_details' ? (
          <div className="flex items-center gap-2">
            <input
              className="field"
              placeholder="Font name, like Fraunces"
              aria-label="Font name"
              value={family}
              onChange={(event) => setFamily(event.target.value)}
            />
            <Btn variant="secondary" onClick={addValue} disabled={busy}>
              Add
            </Btn>
          </div>
        ) : null}

        {error ? <p className="t-body-sm text-danger">{error}</p> : null}
      </DialogContent>
    </Dialog>
  );
}
