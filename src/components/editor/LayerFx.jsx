import { useEffect, useState } from 'react';
import { Check, Loader2, Minus, ScanSearch, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { opaqueBounds } from '@/components/editor/hitTest';

// What the layer studio shows while the models work: the frame being split into
// layers and then finalized, and a spotlight on a layer being changed that
// opens with "initializing" and closes with the change wiped in.

// --- Shared ---------------------------------------------------------------------

const STEP_LABELS = {
  decompose: (read, params) => ({
    // Older splits.
    clean: 'Lifting the copy off',
    plate: 'Rebuilding the background',
    // Extraction: one outline per element, on the original.
    ...Object.fromEntries(
      (params?.elements || []).map((item) => [item.key, item.kind === 'text' ? `Extracting "${item.name}"` : `Extracting the ${item.name}`])
    ),
    subject: `Extracting the ${read?.subject?.name || 'subject'}`,
    heal: 'Filling in behind them',
  }),
  edit: () => ({ edit: 'Re-imagining the layer', cutout: 'Cutting it out' }),
  extract: (read, params) => ({
    isolate: `Isolating the ${params?.object || 'object'}`,
    mask: `Outlining the ${params?.object || 'object'}`,
    cutout: 'Cutting it out',
    heal: 'Healing what was behind it',
  }),
  element: () => ({ make: 'Making the element', cutout: 'Cutting it out' }),
  backdrop: () => ({ make: 'Generating the background' }),
};

export function stepsOf(job) {
  if (!job?.steps) return [];
  const labels = (STEP_LABELS[job.op] || (() => ({})))(job.params?.read, job.params);
  return job.steps.map((step) => ({ key: step.key, label: labels[step.key] || step.key, status: step.status, url: step.url, optional: step.optional }));
}

function StatusIcon({ status }) {
  if (status === 'done') return <Check className="h-3 w-3 text-emerald-300" />;
  if (status === 'running') return <Loader2 className="h-3 w-3 animate-spin text-[#9db0ff]" />;
  if (status === 'failed') return <X className="h-3 w-3 text-coral" />;
  if (status === 'skipped') return <Minus className="h-3 w-3 text-white/30" />;
  return <span className="h-1.5 w-1.5 rounded-full bg-white/25" />;
}

const pct = (value) => `${value * 100}%`;
const boxStyle = (box) => ({ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) });

// Where a layer's visible content sits in the frame: a cut-out's subject, not
// its full-frame box.
export function useLayerBox(layer) {
  const [tick, setTick] = useState(0);
  const needsPixels = layer && layer.type === 'image' && layer.role !== 'background' && !layer.focus;
  const inner = needsPixels ? opaqueBounds(layer.src) : null;
  useEffect(() => {
    if (!needsPixels || inner) return undefined;
    // The pixels are read in the background; look again shortly.
    const timer = setTimeout(() => setTick((n) => n + 1), 250);
    return () => clearTimeout(timer);
  }, [needsPixels, inner, tick]);

  if (!layer) return null;
  const within = layer.focus || inner;
  if (!within) return { x: layer.x, y: layer.y, w: layer.w, h: layer.h, rotation: layer.rotation || 0 };
  const pad = 0.015;
  const x = layer.x + Math.max(0, within.x - pad) * layer.w;
  const y = layer.y + Math.max(0, within.y - pad) * layer.h;
  return {
    x,
    y,
    w: Math.min(layer.x + layer.w - x, (within.w + pad * 2) * layer.w),
    h: Math.min(layer.y + layer.h - y, (within.h + pad * 2) * layer.h),
    rotation: layer.rotation || 0,
  };
}

// --- Splitting into layers ---------------------------------------------------------

// Drawn inside the frame while a split runs: what the models found, and each
// piece as it comes apart.
export function SplitCanvas({ job }) {
  const read = job?.params?.read;
  const steps = Object.fromEntries(stepsOf(job).map((step) => [step.key, step]));
  // An extraction split returns outlines, not pictures: its boxes tick off as
  // each element is extracted. Older splits show their clean plate and cut-out.
  const extraction = Array.isArray(job?.params?.elements);
  const isDone = (key) => steps[key]?.status === 'done';
  const clean = !extraction && isDone('clean') ? steps.clean.url : '';
  const subject = isDone('subject') ? (extraction ? 'done' : steps.subject.url) : '';
  const plate = !extraction && isDone('plate') ? steps.plate.url : '';
  const lifted = Boolean(clean) || (read && !read.texts?.length);
  const textLifted = (index) => (extraction ? isDone(`text${index + 1}`) : lifted);

  if (!read) {
    // Still reading the frame.
    return (
      <div className="pointer-events-none absolute inset-0">
        <div className="layerfx-grid absolute inset-0" />
        <div className="layerfx-sweep absolute inset-x-0 h-24" />
        <Chip className="left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" tone="blue">
          <ScanSearch className="h-3 w-3" /> Reading the frame
        </Chip>
      </div>
    );
  }

  const sub = read.subject || {};
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 bg-black/35" />
      {plate || clean ? <img src={plate || clean} alt="" className="layerfx-fade absolute inset-0 h-full w-full object-cover" /> : null}
      {subject && !extraction ? (
        <img src={subject} alt="" className="layerfx-lift absolute inset-0 h-full w-full object-cover" />
      ) : null}

      {/* The subject */}
      <div
        className={cn('layerfx-box absolute', subject ? 'layerfx-box-solid border-[#7d97ff]' : 'layerfx-ants')}
        style={boxStyle(sub)}
      >
        <Label tone="blue" box={sub}>
          {subject ? <Check className="h-3 w-3" /> : steps.subject?.status === 'running' ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          {sub.name || 'Subject'}
        </Label>
      </div>

      {/* Every other object */}
      {(read.parts || [])
        .filter((part) => Number.isFinite(part.w))
        .map((part, index) => (
          <div
            key={`${part.name}-${index}`}
            className={cn('layerfx-box absolute', isDone(`part${index + 1}`) ? 'layerfx-box-solid border-[#8ee6c0]' : 'layerfx-ants')}
            style={{ ...boxStyle(part), animationDelay: `${index * 120}ms` }}
          >
            <Label tone="blue" box={part}>
              {isDone(`part${index + 1}`) ? <Check className="h-3 w-3" /> : null}
              {part.name}
            </Label>
          </div>
        ))}

      {/* Every line of copy */}
      {(read.texts || []).map((text, index) => (
        <div
          key={`${text.text}-${index}`}
          className={cn('layerfx-box absolute', textLifted(index) ? 'layerfx-box-solid border-[#ffb199]' : 'layerfx-ants layerfx-ants-coral')}
          style={{ ...boxStyle(text), animationDelay: `${index * 120}ms` }}
        >
          <Label tone="coral" box={text}>
            {textLifted(index) ? <Check className="h-3 w-3" /> : 'T'} {text.text.split('\n')[0].slice(0, 22)}
          </Label>
        </div>
      ))}
    </div>
  );
}

// The checklist beside the canvas while a split runs.
export function SplitSteps({ job, finalizing }) {
  const read = job?.params?.read;
  const steps = stepsOf(job);
  const found = read
    ? [`${read.texts?.length || 0} line${read.texts?.length === 1 ? '' : 's'} of copy`, read.subject?.name, ...(read.objects || []).slice(0, 2)]
        .filter(Boolean)
        .join(' · ')
    : '';
  const rows = [
    { key: 'read', label: 'Reading the frame', status: read ? 'done' : 'running', note: found },
    ...steps.filter((step) => !(step.optional && step.status === 'skipped')),
    { key: 'final', label: 'Finalizing the layers', status: finalizing ? 'running' : job?.status === 'done' ? 'done' : 'waiting' },
  ];
  const doneCount = rows.filter((row) => row.status === 'done').length;

  return (
    <div className="studio-panel layerfx-rise w-[248px] rounded-xl p-3 text-[12px]">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-white">{finalizing ? 'Finalizing layers' : 'Splitting into layers'}</span>
        <span className="font-mono text-[10px] text-white/40">
          {doneCount}/{rows.length}
        </span>
      </div>
      <div className="mb-2.5 h-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#2f5bff] to-[#9db0ff] transition-[width] duration-700"
          style={{ width: `${Math.max(6, (doneCount / rows.length) * 100)}%` }}
        />
      </div>
      <ol className="space-y-1.5">
        {rows.map((row) => (
          <li key={row.key} className="flex items-start gap-2">
            <span className="mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center">
              <StatusIcon status={row.status} />
            </span>
            <span className="min-w-0">
              <span className={cn(row.status === 'waiting' ? 'text-white/40' : 'text-white/85')}>{row.label}</span>
              {row.note ? <span className="block truncate text-[11px] text-white/40">{row.note}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// After a split lands: each new layer is outlined in turn and named, so you can
// see what the frame became.
export function FinalizeCanvas({ layers }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {layers.map((layer, index) => (
        <FinalBox key={layer.id} layer={layer} index={index} />
      ))}
      <Chip className="layerfx-rise bottom-3 left-1/2 -translate-x-1/2" tone="green">
        <Sparkles className="h-3 w-3" /> {layers.length} layers finalized
      </Chip>
    </div>
  );
}

function FinalBox({ layer, index }) {
  const box = useLayerBox(layer);
  if (!box) return null;
  const tone = layer.type === 'text' ? 'coral' : layer.role === 'background' ? 'white' : 'blue';
  return (
    <div
      className={cn('layerfx-final absolute border', tone === 'coral' ? 'border-[#ffb199]' : tone === 'blue' ? 'border-[#7d97ff]' : 'border-white/60')}
      style={{ ...boxStyle(box), transform: `rotate(${box.rotation}deg)`, animationDelay: `${index * 220}ms` }}
    >
      <Label tone={tone} box={box}>
        {index + 1} · {layer.name}
      </Label>
    </div>
  );
}

// --- Changing a layer -------------------------------------------------------------

// A spotlight on the layer being changed: everything else dims, the area is
// marked, and the label walks from "initializing" through each model step. When
// the change lands, the area flashes (Stage.jsx wipes the old pixels away).
export function EditFocus({ layer, phase, job, label }) {
  const box = useLayerBox(layer);
  if (!box) return null;
  const steps = stepsOf(job);
  const current = steps.find((step) => step.status === 'running') || steps.find((step) => step.status === 'waiting');
  const doneCount = steps.filter((step) => step.status === 'done').length;
  const applied = phase === 'applied';

  let text = 'Initializing change';
  if (applied) text = 'Change applied';
  else if (phase === 'direct') text = 'Directing the change';
  else if (current) text = steps.length > 1 ? `${current.label} · ${Math.min(steps.length, doneCount + 1)}/${steps.length}` : current.label;

  return (
    <div className="pointer-events-none absolute inset-0">
      <div
        className={cn('absolute', applied ? 'layerfx-applied' : 'layerfx-spot layerfx-ants')}
        style={{ ...boxStyle(box), transform: `rotate(${box.rotation}deg)` }}
      >
        {!applied ? <div className="studio-scan absolute inset-0 overflow-hidden" /> : null}
        {['left-0 top-0 border-l-2 border-t-2', 'right-0 top-0 border-r-2 border-t-2', 'left-0 bottom-0 border-b-2 border-l-2', 'right-0 bottom-0 border-b-2 border-r-2'].map(
          (corner) => (
            <span key={corner} className={cn('absolute h-3 w-3', applied ? 'border-emerald-300' : 'border-white', corner)} />
          )
        )}
        <Label tone={applied ? 'green' : 'blue'} box={box}>
          {applied ? <Check className="h-3 w-3" /> : <Loader2 className="h-3 w-3 animate-spin" />}
          {label ? `${label} · ` : ''}
          {text}
        </Label>
      </div>
    </div>
  );
}

// --- Bits ---------------------------------------------------------------------------

const TONES = {
  blue: 'bg-[#2f5bff] text-white',
  coral: 'bg-[#ff6b4a] text-white',
  green: 'bg-emerald-500 text-white',
  white: 'bg-white text-black',
};

function Chip({ className, tone = 'blue', children }) {
  return (
    <span className={cn('absolute inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-lg', TONES[tone], className)}>
      {children}
    </span>
  );
}

// A box's name tag: above the box, or inside it when the box touches the top.
function Label({ tone = 'blue', box, children }) {
  const inside = box.y < 0.05;
  return (
    <span
      className={cn(
        'absolute left-0 inline-flex max-w-[320px] items-center gap-1 overflow-hidden whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-medium [&>svg]:shrink-0',
        TONES[tone],
        inside ? 'top-1 ml-1' : '-top-5'
      )}
    >
      {children}
    </span>
  );
}
