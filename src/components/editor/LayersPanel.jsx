import { useState } from 'react';
import { Box, ChevronDown, ChevronUp, Copy, Eye, EyeOff, GripVertical, Image as ImageIcon, Lock, Trash2, Type, Unlock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { mentionKey } from '@/lib/layers';

const TYPE_ICON = { image: ImageIcon, text: Type, shape3d: Box, text3d: Box };

function Thumb({ layer }) {
  if (layer.type === 'image') {
    return (
      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-white/10 bg-[conic-gradient(#222_25%,#2c2c2c_0_50%,#222_0_75%,#2c2c2c_0)] bg-[length:8px_8px]">
        <img src={layer.src} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }
  const Icon = TYPE_ICON[layer.type] || Box;
  return (
    <div
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/10',
        layer.type === 'text' ? 'bg-white/5' : 'bg-gradient-to-br from-[#2f5bff]/40 to-[#ff6b4a]/30'
      )}
    >
      <Icon className="h-4 w-4 text-white/80" />
    </div>
  );
}

// `activity`: the layer a model is changing (busy) and the layers that just
// arrived from a split or an edit (fresh), so the list shows them too.
export default function LayersPanel({ editor, activity = {} }) {
  const { doc, selected, setSelected, patchLayer, removeLayer, duplicateLayer, moveLayer } = editor;
  const [renaming, setRenaming] = useState('');
  // Drag to reorder: the row being dragged, and where it would land.
  const [dragging, setDragging] = useState('');
  const [drop, setDrop] = useState(null);
  const top = [...doc.layers].reverse();

  // Puts the dragged layer just above (in front of) or below (behind) another.
  const place = (id, targetId, above) => {
    const from = doc.layers.findIndex((layer) => layer.id === id);
    if (from < 0 || id === targetId) return;
    const rest = doc.layers.filter((layer) => layer.id !== id);
    const at = rest.findIndex((layer) => layer.id === targetId);
    if (at < 0) return;
    const to = above ? at + 1 : at;
    if (to !== from) moveLayer(from, to);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <span className="t-label text-white/50">Layers</span>
        <span className="font-mono text-[11px] text-white/40">{doc.layers.length}</span>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-4">
        {top.map((layer, row) => {
          const index = doc.layers.indexOf(layer);
          const active = layer.id === selected;
          const busy = activity.busy === layer.id;
          const fresh = activity.fresh?.includes(layer.id);
          return (
            <div
              key={layer.id}
              role="button"
              tabIndex={0}
              draggable={renaming !== layer.id}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', layer.id);
                setDragging(layer.id);
              }}
              onDragEnd={() => {
                setDragging('');
                setDrop(null);
              }}
              onDragOver={(event) => {
                if (!dragging || dragging === layer.id) return;
                event.preventDefault();
                const box = event.currentTarget.getBoundingClientRect();
                const above = event.clientY < box.top + box.height / 2;
                if (drop?.id !== layer.id || drop.above !== above) setDrop({ id: layer.id, above });
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (dragging && drop) place(dragging, drop.id, drop.above);
                setDragging('');
                setDrop(null);
              }}
              onClick={() => setSelected(layer.id)}
              onKeyDown={(event) => event.key === 'Enter' && setSelected(layer.id)}
              className={cn(
                'group relative flex cursor-grab items-center gap-2 rounded-lg py-1.5 pl-0.5 pr-2 transition-colors active:cursor-grabbing',
                dragging === layer.id && 'opacity-40',
                active ? 'bg-[#2f5bff]/20 ring-1 ring-[#7d97ff]/60' : 'hover:bg-white/5',
                !layer.visible && 'opacity-50',
                busy && 'layerfx-row-busy',
                fresh && 'layerfx-row-new'
              )}
              style={fresh ? { animationDelay: `${row * 120}ms` } : undefined}
            >
              {drop?.id === layer.id ? (
                <span className={cn('pointer-events-none absolute inset-x-1 h-0.5 rounded bg-[#7d97ff]', drop.above ? '-top-[3px]' : '-bottom-[3px]')} />
              ) : null}
              <GripVertical className="h-3.5 w-3.5 shrink-0 text-white/20 group-hover:text-white/50" aria-hidden />
              <Thumb layer={layer} />
              <div className="min-w-0 flex-1">
                {renaming === layer.id ? (
                  <input
                    autoFocus
                    defaultValue={layer.name}
                    onClick={(event) => event.stopPropagation()}
                    onBlur={(event) => {
                      patchLayer(layer.id, { name: event.target.value.trim() || layer.name });
                      setRenaming('');
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                      if (event.key === 'Escape') setRenaming('');
                      event.stopPropagation();
                    }}
                    className="w-full rounded bg-black/40 px-1 text-[13px] text-white outline-none ring-1 ring-[#7d97ff]"
                  />
                ) : (
                  <div
                    className="truncate text-[13px] font-medium text-white/90"
                    onDoubleClick={() => setRenaming(layer.id)}
                    title="Double-click to rename"
                  >
                    {layer.name}
                  </div>
                )}
                {busy ? (
                  <div className="flex items-center gap-1 text-[10px] text-[#9db0ff]">
                    <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-[#7d97ff]" /> Changing…
                  </div>
                ) : active ? (
                <div className="-ml-1 flex items-center">
                  <IconBtn label="Move up" disabled={index === doc.layers.length - 1} onClick={() => moveLayer(index, index + 1)}>
                    <ChevronUp className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn label="Move down" disabled={index === 0} onClick={() => moveLayer(index, index - 1)}>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn label="Duplicate" onClick={() => duplicateLayer(layer.id)}>
                    <Copy className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn label="Delete" onClick={() => removeLayer(layer.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconBtn>
                </div>
                ) : (
                  <div className="truncate font-mono text-[10px] text-white/40">{fresh ? 'New layer' : mentionKey(layer)}</div>
                )}
              </div>
              <div className="flex items-center">
                <IconBtn label={layer.locked ? 'Unlock' : 'Lock'} onClick={() => patchLayer(layer.id, { locked: !layer.locked })}>
                  {layer.locked ? <Lock className="h-3.5 w-3.5 text-[#ffb199]" /> : <Unlock className="h-3.5 w-3.5" />}
                </IconBtn>
                <IconBtn label={layer.visible ? 'Hide' : 'Show'} onClick={() => patchLayer(layer.id, { visible: !layer.visible })}>
                  {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </IconBtn>
              </div>
            </div>
          );
        })}
        {!doc.layers.length ? <p className="px-3 py-6 text-center text-sm text-white/40">No layers yet.</p> : null}
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, disabled = false, children }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className="rounded p-1 text-white/60 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
    >
      {children}
    </button>
  );
}
