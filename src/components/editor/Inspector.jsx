import { useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, FlipHorizontal2, Loader2, RotateCcw, Sparkles, Upload, Wand2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { cn } from '@/lib/utils';
import { ADJUST_DEFAULTS, BLEND_MODES, FONTS, MATERIALS, SHAPES, isAdjusted } from '@/lib/layers';

export const DIRECTOR = 'claude_opus_5_5';

// Asks the director for fresh copy, falling back to the default model.
export async function rewriteCopy({ text, instruction, context }) {
  const prompt = `You write conversion copy for paid social ads. Rewrite the words set in this ad.
Current text: "${text}"
Ad context: ${context || 'none given'}
Instruction: ${instruction || 'Make it punchier and more scroll-stopping. Keep roughly the same length.'}
Return only the new text, no quotes, no explanation. Keep line breaks only where they help the layout.`;
  const ask = (model) => base44.integrations.Core.InvokeLLM(model ? { prompt, model } : { prompt });
  const result = await ask(DIRECTOR).catch(() => ask());
  const value = typeof result === 'string' ? result : result?.response || result?.text || '';
  return String(value).trim().replace(/^["“]|["”]$/g, '');
}

function Section({ title, children }) {
  return (
    <div className="border-b border-white/[0.06] px-4 py-4">
      <div className="t-label mb-3 text-white/45">{title}</div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Row({ label, children, narrow = false }) {
  return (
    <label className={cn('flex items-center', narrow ? 'gap-2' : 'gap-3')}>
      <span className={cn('shrink-0 text-[12px] text-white/55', narrow ? 'w-3' : 'w-16')}>{label}</span>
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
    </label>
  );
}

function Slider({ value, min, max, step = 0.01, onChange, onDone, format = (v) => v.toFixed(2) }) {
  return (
    <>
      <input
        type="range"
        className="studio-range min-w-0 flex-1"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` }}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={onDone}
        onKeyUp={onDone}
      />
      <span className="w-10 text-right font-mono text-[11px] text-white/50">{format(value)}</span>
    </>
  );
}

function Num({ value, onChange, step = 1, suffix = '' }) {
  return (
    <div className="relative flex-1">
      <input
        type="number"
        step={step}
        value={Math.round(value * 100) / 100}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 font-mono text-[12px] text-white outline-none focus:border-[#7d97ff]"
      />
      {suffix ? <span className="pointer-events-none absolute right-2 top-1 text-[11px] text-white/35">{suffix}</span> : null}
    </div>
  );
}

function Select({ value, options, onChange }) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1.5 text-[12px] text-white outline-none focus:border-[#7d97ff]"
    >
      {options.map(([key, label]) => (
        <option key={key} value={key} className="bg-[#111]">
          {label}
        </option>
      ))}
    </select>
  );
}

function Color({ value, onChange }) {
  return (
    <div className="flex flex-1 items-center gap-2">
      <input
        type="color"
        value={value || '#ffffff'}
        onChange={(event) => onChange(event.target.value)}
        className="h-7 w-9 cursor-pointer rounded border border-white/10 bg-transparent"
      />
      <span className="font-mono text-[11px] uppercase text-white/50">{value || 'none'}</span>
    </div>
  );
}

function Pills({ value, options, onChange }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={cn(
            'rounded-md px-2 py-1 text-[11px] transition-colors',
            value === key ? 'bg-[#2f5bff] text-white' : 'bg-white/5 text-white/60 hover:bg-white/10'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export default function Inspector({ editor, creative, onUpload, onFit, fitting = false }) {
  const { doc, selected, patchLayer, endGesture, orderLayer } = editor;
  const layer = doc.layers.find((item) => item.id === selected);
  const fileRef = useRef(null);
  const [rewriting, setRewriting] = useState(false);
  const [instruction, setInstruction] = useState('');

  if (!layer) {
    return (
      <div className="px-5 py-8 text-center">
        <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-gradient-to-br from-[#2f5bff]/40 to-[#ff6b4a]/40 blur-[1px]" />
        <p className="text-sm font-medium text-white/80">Select a layer</p>
        <p className="mt-1 text-[12px] leading-relaxed text-white/45">
          Click anything on the canvas, or pick it from the layer list. Type @ in the prompt bar to direct AI at a layer.
        </p>
      </div>
    );
  }

  const index = doc.layers.indexOf(layer);
  const live = (patch) => patchLayer(layer.id, patch, { transient: true });
  const set = (patch) => patchLayer(layer.id, patch);
  const W = doc.width;
  const H = doc.height;

  const rewrite = async () => {
    setRewriting(true);
    try {
      const text = await rewriteCopy({
        text: layer.text,
        instruction,
        context: [creative?.headline, creative?.primary_text, creative?.concept_name].filter(Boolean).join(' · '),
      });
      if (text) set({ text });
      setInstruction('');
    } finally {
      setRewriting(false);
    }
  };

  return (
    <div className="pb-8">
      <div className="flex items-center gap-2 px-4 pt-4">
        <span className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-white/50">
          {layer.type === 'shape3d' ? '3D' : layer.type === 'text3d' ? '3D text' : layer.type}
        </span>
        <span className="truncate text-sm font-semibold text-white">{layer.name}</span>
      </div>

      <Section title="Transform">
        <div className="grid grid-cols-2 gap-2">
          <Row label="X" narrow>
            <Num value={layer.x * W} suffix="px" onChange={(v) => set({ x: v / W })} />
          </Row>
          <Row label="Y" narrow>
            <Num value={layer.y * H} suffix="px" onChange={(v) => set({ y: v / H })} />
          </Row>
          <Row label="W" narrow>
            <Num value={layer.w * W} suffix="px" onChange={(v) => set({ w: Math.max(4, v) / W })} />
          </Row>
          <Row label="H" narrow>
            <Num value={layer.h * H} suffix="px" onChange={(v) => set({ h: Math.max(4, v) / H })} />
          </Row>
        </div>
        <Row label="Rotate">
          <Slider value={layer.rotation || 0} min={-180} max={180} step={1} format={(v) => `${Math.round(v)}°`} onChange={(v) => live({ rotation: v })} onDone={endGesture} />
        </Row>
        <Row label="Opacity">
          <Slider value={layer.opacity ?? 1} min={0} max={1} onChange={(v) => live({ opacity: v })} onDone={endGesture} format={(v) => `${Math.round(v * 100)}%`} />
        </Row>
        <Row label="Blend">
          <Select value={layer.blend || 'normal'} options={BLEND_MODES} onChange={(v) => set({ blend: v })} />
        </Row>
        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-[12px] text-white/55">Order</span>
          <div className="flex flex-1 items-center gap-1">
            {[
              ['back', 'Send to back (⇧⌘[)', ArrowDownToLine, index === 0],
              ['backward', 'Send backward (⌘[)', ArrowDown, index === 0],
              ['forward', 'Bring forward (⌘])', ArrowUp, index === doc.layers.length - 1],
              ['front', 'Bring to front (⇧⌘])', ArrowUpToLine, index === doc.layers.length - 1],
            ].map(([where, label, Icon, off]) => (
              <button
                key={where}
                type="button"
                title={label}
                aria-label={label}
                disabled={off}
                onClick={() => orderLayer(layer.id, where)}
                className="flex h-7 flex-1 items-center justify-center rounded-md bg-white/5 text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30"
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
          <span className="w-10 shrink-0 text-right font-mono text-[11px] text-white/40">
            {index + 1}/{doc.layers.length}
          </span>
        </div>
      </Section>

      {layer.type === 'image' ? (
        <Section title="Image">
          {onFit && layer.role !== 'background' ? (
            <button
              type="button"
              disabled={fitting}
              onClick={() => onFit(layer.id)}
              title="The director places, scales, flips and re-lights this layer so it sits in the scene"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#7d97ff]/40 bg-[#2f5bff]/15 py-2 text-[12px] text-white hover:bg-[#2f5bff]/25 disabled:opacity-50"
            >
              {fitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />} Fit it into the scene · 1 credit
            </button>
          ) : null}
          <Row label="Shadow">
            <Slider value={layer.shadow || 0} min={0} max={1} onChange={(v) => live({ shadow: v })} onDone={endGesture} />
          </Row>
          <Row label="Flip">
            <Toggle active={Boolean(layer.flip)} onClick={() => set({ flip: !layer.flip })}>
              <FlipHorizontal2 className="h-3.5 w-3.5" />
            </Toggle>
          </Row>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-white/15 py-2 text-[12px] text-white/70 hover:border-[#7d97ff] hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" /> Replace image
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              const src = await onUpload(file);
              if (src) set({ src });
            }}
          />
        </Section>
      ) : null}

      {layer.type === 'image' ? (
        <Section title="Adjust">
          <Row label="Bright">
            <Slider value={layer.brightness ?? 1} min={0.4} max={1.8} onChange={(v) => live({ brightness: v })} onDone={endGesture} format={(v) => `${Math.round((v - 1) * 100)}`} />
          </Row>
          <Row label="Contrast">
            <Slider value={layer.contrast ?? 1} min={0.4} max={1.8} onChange={(v) => live({ contrast: v })} onDone={endGesture} format={(v) => `${Math.round((v - 1) * 100)}`} />
          </Row>
          <Row label="Saturate">
            <Slider value={layer.saturate ?? 1} min={0} max={2} onChange={(v) => live({ saturate: v })} onDone={endGesture} format={(v) => `${Math.round((v - 1) * 100)}`} />
          </Row>
          <Row label="Warmth">
            <Slider value={layer.warmth ?? 0} min={-1} max={1} onChange={(v) => live({ warmth: v })} onDone={endGesture} format={(v) => `${Math.round(v * 100)}`} />
          </Row>
          <Row label="Blur">
            <Slider value={layer.blur ?? 0} min={0} max={1} onChange={(v) => live({ blur: v })} onDone={endGesture} format={(v) => `${Math.round(v * 100)}`} />
          </Row>
          {isAdjusted(layer) ? (
            <button type="button" onClick={() => set({ ...ADJUST_DEFAULTS })} className="flex items-center gap-1.5 text-[11px] text-white/55 hover:text-white">
              <RotateCcw className="h-3 w-3" /> Reset adjustments
            </button>
          ) : null}
        </Section>
      ) : null}

      {layer.type === 'text' ? (
        <>
          <Section title="Copy">
            <textarea
              value={layer.text}
              rows={3}
              onChange={(event) => live({ text: event.target.value })}
              onBlur={endGesture}
              className="w-full resize-none rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[13px] text-white outline-none focus:border-[#7d97ff]"
            />
            <div className="rounded-lg border border-white/10 bg-gradient-to-br from-[#2f5bff]/10 to-[#ff6b4a]/10 p-2">
              <input
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && !rewriting && rewrite()}
                placeholder="Punchier, shorter, add urgency…"
                className="w-full bg-transparent px-1 py-1 text-[12px] text-white placeholder:text-white/35 outline-none"
              />
              <button
                type="button"
                disabled={rewriting}
                onClick={rewrite}
                className="studio-cta mt-1 flex w-full items-center justify-center gap-1.5 rounded-md py-1.5 text-[12px] font-semibold text-white disabled:opacity-60"
              >
                {rewriting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Rewrite with the director
              </button>
            </div>
          </Section>
          <Section title="Type">
            {layer.raster ? (
              <p className="mb-2 rounded-md bg-white/5 px-2 py-1.5 text-[11px] leading-snug text-white/60">
                Showing the original lettering. Change the words or the style and it is re-set as live text in {layer.font}.
              </p>
            ) : null}
            <Row label="Font">
              <Select
                value={layer.font}
                options={[...new Set([...(doc.fonts || []).map((font) => font.family).filter(Boolean), ...FONTS, layer.font].filter(Boolean))].map((font) => [
                  font,
                  (doc.fonts || []).some((item) => item.family === font) ? `${font} (brand)` : font,
                ])}
                onChange={(v) => set({ font: v })}
              />
            </Row>
            <Row label="Size">
              <Slider value={layer.size} min={0.02} max={0.25} step={0.001} format={(v) => `${Math.round(v * W)}`} onChange={(v) => live({ size: v })} onDone={endGesture} />
            </Row>
            <Row label="Weight">
              <Pills value={layer.weight} options={[[400, 'Regular'], [700, 'Bold']]} onChange={(v) => set({ weight: v })} />
            </Row>
            <Row label="Color">
              <Color value={layer.color} onChange={(v) => live({ color: v })} />
            </Row>
            <Row label="Align">
              <div className="flex gap-1">
                {[
                  ['left', AlignLeft],
                  ['center', AlignCenter],
                  ['right', AlignRight],
                ].map(([key, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => set({ align: key })}
                    className={cn('rounded-md p-1.5', layer.align === key ? 'bg-[#2f5bff] text-white' : 'bg-white/5 text-white/60 hover:bg-white/10')}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </Row>
            <Row label="Style">
              <div className="flex gap-1">
                <Toggle active={layer.uppercase} onClick={() => set({ uppercase: !layer.uppercase })}>AA</Toggle>
                <Toggle active={layer.italic} onClick={() => set({ italic: !layer.italic })}>
                  <span className="italic">I</span>
                </Toggle>
              </div>
            </Row>
            <Row label="Tracking">
              <Slider value={layer.letter || 0} min={-0.08} max={0.3} step={0.005} onChange={(v) => live({ letter: v })} onDone={endGesture} />
            </Row>
            <Row label="Leading">
              <Slider value={layer.line || 1.1} min={0.7} max={2} onChange={(v) => live({ line: v })} onDone={endGesture} />
            </Row>
          </Section>
          <Section title="Effects">
            <Row label="Pill">
              <Color value={layer.bg} onChange={(v) => live({ bg: v })} />
              {layer.bg ? (
                <button type="button" className="text-[11px] text-white/50 hover:text-white" onClick={() => set({ bg: '' })}>
                  Clear
                </button>
              ) : null}
            </Row>
            <Row label="Stroke">
              <Slider value={layer.stroke || 0} min={0} max={0.2} step={0.005} onChange={(v) => live({ stroke: v })} onDone={endGesture} />
            </Row>
            {layer.stroke ? (
              <Row label="Stroke color">
                <Color value={layer.strokeColor} onChange={(v) => live({ strokeColor: v })} />
              </Row>
            ) : null}
            <Row label="Shadow">
              <Slider value={layer.shadow || 0} min={0} max={1} onChange={(v) => live({ shadow: v })} onDone={endGesture} />
            </Row>
          </Section>
        </>
      ) : null}

      {layer.type === 'shape3d' || layer.type === 'text3d' ? (
        <Section title="3D element">
          {layer.type === 'shape3d' ? (
            <div className="grid grid-cols-5 gap-1">
              {SHAPES.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  title={label}
                  onClick={() => set({ shape: key, name: layer.name === '3D shape' || SHAPES.some(([, l]) => l === layer.name) ? label : layer.name })}
                  className={cn(
                    'rounded-md px-1 py-1.5 text-[10px]',
                    layer.shape === key ? 'bg-[#2f5bff] text-white' : 'bg-white/5 text-white/60 hover:bg-white/10'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <>
              <input
                value={layer.text}
                onChange={(event) => live({ text: event.target.value })}
                onBlur={endGesture}
                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[13px] text-white outline-none focus:border-[#7d97ff]"
              />
              <Row label="Depth">
                <Slider value={layer.depth ?? 0.35} min={0.05} max={1} onChange={(v) => live({ depth: v })} onDone={endGesture} />
              </Row>
            </>
          )}
          <div className="grid grid-cols-4 gap-1.5">
            {Object.entries(MATERIALS).map(([key, mat]) => (
              <button
                key={key}
                type="button"
                onClick={() => set({ material: key, color: mat.color })}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-lg p-1.5 text-[10px]',
                  layer.material === key ? 'bg-white/10 ring-1 ring-[#7d97ff]' : 'hover:bg-white/5'
                )}
              >
                <span
                  className="h-6 w-6 rounded-full"
                  style={{
                    background:
                      key === 'chrome'
                        ? 'radial-gradient(circle at 30% 30%, #fff, #9aa3b5 45%, #2a2f3a 75%, #d9dee8)'
                        : key === 'glass'
                          ? 'radial-gradient(circle at 30% 30%, #ffffffcc, #cfe3ff55 60%, #ffffff22)'
                          : `radial-gradient(circle at 30% 30%, #ffffffaa, ${mat.color} 45%, #00000088)`,
                    boxShadow: key === 'neon' ? `0 0 12px ${mat.color}` : undefined,
                  }}
                />
                <span className="text-white/60">{mat.label}</span>
              </button>
            ))}
          </div>
          <Row label="Color">
            <Color value={layer.color} onChange={(v) => live({ color: v })} />
          </Row>
          <Row label="Tilt X">
            <Slider value={layer.rx || 0} min={-Math.PI} max={Math.PI} format={(v) => `${Math.round((v * 180) / Math.PI)}°`} onChange={(v) => live({ rx: v })} onDone={endGesture} />
          </Row>
          <Row label="Turn Y">
            <Slider value={layer.ry || 0} min={-Math.PI} max={Math.PI} format={(v) => `${Math.round((v * 180) / Math.PI)}°`} onChange={(v) => live({ ry: v })} onDone={endGesture} />
          </Row>
          <Row label="Roll Z">
            <Slider value={layer.rz || 0} min={-Math.PI} max={Math.PI} format={(v) => `${Math.round((v * 180) / Math.PI)}°`} onChange={(v) => live({ rz: v })} onDone={endGesture} />
          </Row>
          <Row label="Spin">
            <Toggle active={layer.spin} onClick={() => set({ spin: !layer.spin })}>
              {layer.spin ? 'On' : 'Off'}
            </Toggle>
            <span className="text-[11px] text-white/35">Export captures the current angle</span>
          </Row>
        </Section>
      ) : null}
    </div>
  );
}

function Toggle({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'min-w-[32px] rounded-md px-2 py-1 text-[11px] font-semibold',
        active ? 'bg-[#2f5bff] text-white' : 'bg-white/5 text-white/60 hover:bg-white/10'
      )}
    >
      {children}
    </button>
  );
}
