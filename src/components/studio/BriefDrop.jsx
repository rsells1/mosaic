import { useRef, useState } from 'react';
import { FileText, Loader2, Sparkles, Upload, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke } from '@/lib/api';
import Chip from '@/components/Chip';
import ErrorLine from '@/components/create/ErrorLine';

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.docx,.doc,.csv';
const isText = (file) => /\.(txt|md|csv)$/i.test(file.name) || file.type.startsWith('text/');

function BriefField({ label, value }) {
  if (!value || (Array.isArray(value) && value.length === 0)) return null;
  return (
    <div>
      <p className="t-caption uppercase tracking-[0.14em] text-ink-muted">{label}</p>
      {Array.isArray(value) ? (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {value.map((item) => (
            <Chip key={item} tone="neutral">
              {item}
            </Chip>
          ))}
        </div>
      ) : (
        <p className="mt-1 t-body-sm text-ink">{value}</p>
      )}
    </div>
  );
}

// Drop a brief, any shape: Opus reads it back into fields and the composer
// fills itself in.
export default function BriefDrop({ text, onText, files, onFiles, brief, onBrief }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const read = async (payload) => {
    setBusy(true);
    setError('');
    try {
      const out = await invoke('parseAdBrief', payload);
      if (out?.error) throw new Error(out.error);
      onBrief(out.brief);
    } catch (err) {
      setError(errorMessage(err, 'That brief could not be read.'));
    } finally {
      setBusy(false);
    }
  };

  const take = async (list) => {
    const picked = Array.from(list || []).slice(0, 5);
    if (picked.length === 0) return;
    setBusy(true);
    setError('');
    try {
      let pasted = text;
      const urls = [];
      for (const file of picked) {
        if (isText(file)) {
          pasted = `${pasted ? `${pasted}\n\n` : ''}${await file.text()}`;
        } else {
          const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
          urls.push({ url: file_url, name: file.name });
        }
      }
      if (pasted !== text) onText(pasted.slice(0, 20000));
      const nextFiles = [...files, ...urls].slice(0, 5);
      onFiles(nextFiles);
      await read({ text: pasted, file_urls: nextFiles.map((item) => item.url) });
    } catch (err) {
      setError(errorMessage(err, 'That file did not upload.'));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          take(event.dataTransfer.files);
        }}
        className={`relative overflow-hidden rounded-card border border-dashed p-6 text-center transition-all ${
          dragging ? 'studio-ring border-transparent bg-white/[0.06]' : 'border-white/15 bg-white/[0.02]'
        }`}
      >
        {busy ? <div className="studio-scan pointer-events-none absolute inset-0" /> : null}
        <div className="relative mx-auto grid h-12 w-12 place-items-center rounded-full bg-white/[0.06]">
          {busy ? (
            <Loader2 size={20} className="animate-spin text-ink" />
          ) : (
            <Upload size={20} strokeWidth={1.75} className="text-ink" />
          )}
        </div>
        <p className="relative mt-3 t-label text-ink">
          {busy ? 'Opus is reading your brief…' : 'Drop a creative brief'}
        </p>
        <p className="relative mt-1 t-body-sm text-ink-muted">
          PDF, deck export, doc, screenshot or text. It fills in everything below.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="relative mt-4 inline-flex h-9 items-center gap-2 rounded-btn border border-white/15 px-3 t-label text-ink transition-colors hover:bg-white/[0.06] disabled:opacity-40"
        >
          Choose files
        </button>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            take(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      {files.length ? (
        <div className="flex flex-wrap gap-2">
          {files.map((file) => (
            <span
              key={file.url}
              className="inline-flex items-center gap-2 rounded-chip border border-white/10 bg-white/[0.04] px-2 py-1 t-caption text-ink"
            >
              <FileText size={13} />
              {file.name}
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => onFiles(files.filter((item) => item.url !== file.url))}
                className="text-ink-muted hover:text-ink"
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <div>
        <textarea
          className="field min-h-[120px] border-white/10 bg-white/[0.03]"
          placeholder="…or paste the brief: who it's for, what to say, the offer, what to avoid."
          value={text}
          onChange={(event) => onText(event.target.value)}
        />
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            disabled={busy || !text.trim()}
            onClick={() => read({ text, file_urls: files.map((item) => item.url) })}
            className="inline-flex h-9 items-center gap-2 rounded-btn px-3 t-label text-link transition-colors hover:bg-white/[0.06] disabled:opacity-40"
          >
            <Sparkles size={15} />
            Read this brief
          </button>
        </div>
      </div>

      <ErrorLine text={error} />

      {brief ? (
        <div className="studio-panel animate-fade-up space-y-4 rounded-card p-5">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-link" />
            <p className="t-label text-ink">Brief, as Opus read it</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <BriefField label="Product" value={brief.product} />
            <BriefField label="Audience" value={brief.audience} />
            <BriefField label="Offer" value={brief.offer} />
            <BriefField label="Tone" value={brief.tone} />
          </div>
          <BriefField label="Key messages" value={brief.key_messages} />
          <BriefField label="Proof" value={brief.proof_points} />
          <BriefField label="Mandatories" value={brief.mandatories} />
          <BriefField label="Avoid" value={brief.avoid} />
        </div>
      ) : null}
    </div>
  );
}
