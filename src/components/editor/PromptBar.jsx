import { useMemo, useRef, useState } from 'react';
import { ArrowUp, AtSign, LayoutDashboard, Loader2, Scissors, Sparkles, Wand2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { mentionKey } from '@/lib/layers';

export const MODES = [
  { key: 'edit', label: 'Edit layer', icon: Wand2, hint: 'Change @a layer: "make @Background a neon city at night"', credits: 2 },
  { key: 'element', label: 'New element', icon: Sparkles, hint: 'Describe an element to add: "a splash of orange juice"', credits: 2 },
  { key: 'extract', label: 'Extract', icon: Scissors, hint: 'Lift an object onto its own layer: "the sunglasses from @Background"', credits: 3 },
  { key: 'arrange', label: 'Arrange', icon: LayoutDashboard, hint: 'Make the ad make sense: "stand @Serum_bottle on the counter, headline over the sky"', credits: 1 },
];

// Finds the layers a prompt names with @mentions, in the order they appear.
export function parseMentions(text, layers) {
  const keys = layers.map((layer) => [mentionKey(layer).toLowerCase(), layer]).sort((a, b) => b[0].length - a[0].length);
  const found = [];
  const lower = text.toLowerCase();
  for (let i = 0; i < lower.length; i += 1) {
    if (lower[i] !== '@') continue;
    const hit = keys.find(([key]) => lower.startsWith(key, i));
    if (hit && !found.includes(hit[1])) found.push(hit[1]);
  }
  return found;
}

export default function PromptBar({ doc, selected, busy, status, onRun, modeRef = null }) {
  const [mode, setMode] = useState('edit');
  if (modeRef) modeRef.current = setMode;
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(null);
  const input = useRef(null);
  const current = MODES.find((item) => item.key === mode);

  const mentioned = useMemo(() => parseMentions(text, doc.layers), [text, doc.layers]);
  const selectedLayer = doc.layers.find((layer) => layer.id === selected);
  const target = mentioned[0] || (mode !== 'element' && mode !== 'arrange' ? selectedLayer : null);

  const options = useMemo(() => {
    if (!menu) return [];
    const q = menu.query.toLowerCase();
    return [...doc.layers].reverse().filter((layer) => mentionKey(layer).toLowerCase().includes(q)).slice(0, 8);
  }, [menu, doc.layers]);

  const updateMenu = (value, caret) => {
    const before = value.slice(0, caret);
    const match = before.match(/@([\w-]*)$/);
    setMenu(match ? { start: caret - match[0].length, query: `@${match[1]}`, index: 0 } : null);
  };

  const pick = (layer) => {
    const key = `${mentionKey(layer)} `;
    const caret = input.current?.selectionStart ?? text.length;
    const next = text.slice(0, menu.start) + key + text.slice(caret);
    setText(next);
    setMenu(null);
    requestAnimationFrame(() => {
      const pos = menu.start + key.length;
      input.current?.focus();
      input.current?.setSelectionRange(pos, pos);
    });
  };

  const submit = () => {
    const prompt = text.trim();
    if (!prompt || busy) return;
    const refs = mentioned.filter((layer) => layer !== target && layer.type === 'image');
    onRun({ mode, prompt, target, refs, mentioned });
    setText('');
  };

  return (
    <div className="pointer-events-auto relative mx-auto w-full max-w-[760px]">
      {menu && options.length ? (
        <div className="absolute bottom-full left-14 mb-2 w-64 overflow-hidden rounded-xl border border-white/10 bg-[#12121a]/95 p-1 shadow-2xl backdrop-blur-xl">
          {options.map((layer, index) => (
            <button
              key={layer.id}
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                pick(layer);
              }}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left',
                index === menu.index ? 'bg-[#2f5bff]/30' : 'hover:bg-white/5'
              )}
            >
              {layer.type === 'image' ? (
                <img src={layer.src} alt="" className="h-7 w-7 rounded object-cover" />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded bg-white/10 text-[10px] text-white/70">
                  {layer.type === 'text' ? 'T' : '3D'}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] text-white">{layer.name}</span>
                <span className="block truncate font-mono text-[10px] text-[#9fb4ff]">{mentionKey(layer)}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="studio-prompt rounded-2xl p-[1px]">
        <div className="rounded-2xl bg-[#0d0d14]/95 backdrop-blur-xl">
          <div className="flex items-center gap-1 px-2 pt-2">
            {MODES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setMode(item.key)}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors',
                  mode === item.key ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white/80'
                )}
              >
                <item.icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-2 pr-2 text-[11px] text-white/40">
              {status ? (
                <span className="flex items-center gap-1.5 text-[#9fb4ff]">
                  <Loader2 className="h-3 w-3 animate-spin" /> {status}
                </span>
              ) : target ? (
                <span>
                  on <span className="font-mono text-[#9fb4ff]">{mentionKey(target)}</span>
                </span>
              ) : null}
              <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono">{current.credits} cr</span>
            </div>
          </div>
          <div className="flex items-end gap-2 p-2">
            <button
              type="button"
              title="Mention a layer"
              onClick={() => {
                const caret = input.current?.selectionStart ?? text.length;
                const next = `${text.slice(0, caret)}@${text.slice(caret)}`;
                setText(next);
                requestAnimationFrame(() => {
                  input.current?.focus();
                  input.current?.setSelectionRange(caret + 1, caret + 1);
                  updateMenu(next, caret + 1);
                });
              }}
              className="mb-0.5 rounded-lg p-2 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <AtSign className="h-4 w-4" />
            </button>
            <textarea
              ref={input}
              rows={1}
              value={text}
              placeholder={current.hint}
              onChange={(event) => {
                setText(event.target.value);
                updateMenu(event.target.value, event.target.selectionStart);
              }}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (menu && options.length) {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    const step = event.key === 'ArrowDown' ? 1 : -1;
                    setMenu({ ...menu, index: (menu.index + step + options.length) % options.length });
                    return;
                  }
                  if (event.key === 'Enter' || event.key === 'Tab') {
                    event.preventDefault();
                    pick(options[menu.index] || options[0]);
                    return;
                  }
                  if (event.key === 'Escape') {
                    setMenu(null);
                    return;
                  }
                }
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  submit();
                }
              }}
              className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[14px] leading-snug text-white placeholder:text-white/30 outline-none"
            />
            <button
              type="button"
              onClick={submit}
              disabled={busy || !text.trim()}
              className="studio-cta mb-0.5 flex h-9 w-9 items-center justify-center rounded-xl text-white disabled:opacity-40"
              aria-label="Run"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
