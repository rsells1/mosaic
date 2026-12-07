import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import TextCanvas from '@/components/editor/TextCanvas';
import Layer3D from '@/components/editor/Layer3D';
import { filterOf } from '@/lib/layers';
import { layerAt, warmSamplers } from '@/components/editor/hitTest';

const SNAP = 0.012;
const deg = (rad) => (rad * 180) / Math.PI;

function LayerNode({ layer, frameW, frameH }) {
  const w = layer.w * frameW;
  const h = layer.h * frameH;
  const style = {
    position: 'absolute',
    left: layer.x * frameW,
    top: layer.y * frameH,
    width: w,
    height: h,
    transform: `rotate(${layer.rotation || 0}deg)`,
    opacity: layer.opacity ?? 1,
    mixBlendMode: layer.blend || 'normal',
    display: layer.visible ? 'block' : 'none',
    pointerEvents: 'none',
  };
  if (layer.type === 'image') {
    return (
      <div style={style}>
        <img
          src={layer.src}
          alt=""
          crossOrigin="anonymous"
          draggable={false}
          className="h-full w-full select-none object-cover"
          style={{
            filter:
              [
                filterOf(layer, frameW),
                layer.shadow ? `drop-shadow(0 ${frameW * 0.012 * layer.shadow}px ${frameW * 0.03 * layer.shadow}px rgba(0,0,0,${Math.min(0.8, layer.shadow)}))` : '',
              ]
                .filter(Boolean)
                .join(' ') || undefined,
            transform: layer.flip ? 'scaleX(-1)' : undefined,
          }}
        />
      </div>
    );
  }
  if (layer.type === 'text' && layer.raster) {
    // The words as they were in the original frame, until they are edited.
    return (
      <div style={style}>
        <img src={layer.raster} alt="" crossOrigin="anonymous" draggable={false} className="h-full w-full select-none" />
      </div>
    );
  }
  if (layer.type === 'text') {
    return (
      <div style={style}>
        <TextCanvas layer={layer} width={w} height={h} frameW={frameW} />
      </div>
    );
  }
  return (
    <div style={style}>
      <Layer3D layer={layer} />
    </div>
  );
}

export default function Stage({ doc, selected, onSelect, patchLayer, endGesture, busy, fx, wipe, children }) {
  const wrap = useRef(null);
  const frame = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [guides, setGuides] = useState({ v: false, h: false });
  const [editing, setEditing] = useState('');
  const gesture = useRef(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const fit = () => {
      const pad = 48;
      const cw = el.clientWidth - pad * 2;
      const ch = el.clientHeight - pad * 2;
      const ratio = doc.width / doc.height;
      const w = Math.max(100, Math.min(cw, ch * ratio));
      setSize({ w, h: w / ratio });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [doc.width, doc.height]);

  useEffect(() => warmSamplers(doc), [doc]);

  const point = (event) => {
    const rect = frame.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  };

  const sel = doc.layers.find((layer) => layer.id === selected) || null;

  const onPointerDown = (event) => {
    if (event.button !== 0 || editing) return;
    const p = point(event);
    const hit = layerAt(doc, p.x, p.y);
    onSelect(hit?.id || '');
    if (!hit || hit.locked) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { kind: 'move', id: hit.id, start: p, x: hit.x, y: hit.y };
  };

  const startHandle = (event, kind, sx = 0, sy = 0) => {
    event.stopPropagation();
    if (!sel || sel.locked) return;
    frame.current.setPointerCapture(event.pointerId);
    gesture.current = { kind, id: sel.id, sx, sy, layer: { ...sel } };
  };

  const onPointerMove = (event) => {
    const g = gesture.current;
    if (!g) return;
    const p = point(event);
    if (g.kind === 'move') {
      const layer = doc.layers.find((item) => item.id === g.id);
      let x = g.x + (p.x - g.start.x);
      let y = g.y + (p.y - g.start.y);
      const cx = x + layer.w / 2;
      const cy = y + layer.h / 2;
      const v = Math.abs(cx - 0.5) < SNAP;
      const h = Math.abs(cy - 0.5) < SNAP;
      if (v) x = 0.5 - layer.w / 2;
      if (h) y = 0.5 - layer.h / 2;
      setGuides({ v, h });
      patchLayer(g.id, { x, y }, { transient: true });
      return;
    }

    const W = size.w;
    const H = size.h;
    const L = g.layer;
    const theta = ((L.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const c = { x: (L.x + L.w / 2) * W, y: (L.y + L.h / 2) * H };
    const P = { x: p.x * W, y: p.y * H };

    if (g.kind === 'rotate') {
      let angle = deg(Math.atan2(P.y - c.y, P.x - c.x)) + 90;
      if (event.shiftKey) angle = Math.round(angle / 15) * 15;
      else if (Math.abs(((angle % 90) + 90) % 90) < 3) angle = Math.round(angle / 90) * 90;
      patchLayer(g.id, { rotation: Math.round(angle * 10) / 10 }, { transient: true });
      return;
    }

    // Resize from a corner, the opposite corner held still.
    const w0 = L.w * W;
    const h0 = L.h * H;
    const ax = c.x + cos * (-g.sx * w0) / 2 - sin * (-g.sy * h0) / 2;
    const ay = c.y + sin * (-g.sx * w0) / 2 + cos * (-g.sy * h0) / 2;
    const dx = P.x - ax;
    const dy = P.y - ay;
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;
    let w = Math.max(16, g.sx * lx);
    let h = Math.max(16, g.sy * ly);
    const keep = L.type !== 'text' ? !event.shiftKey : event.shiftKey;
    if (keep) {
      const s = Math.max(w / w0, h / h0);
      w = w0 * s;
      h = h0 * s;
    }
    const ncx = ax + cos * (g.sx * w) / 2 - sin * (g.sy * h) / 2;
    const ncy = ay + sin * (g.sx * w) / 2 + cos * (g.sy * h) / 2;
    const patch = { w: w / W, h: h / H, x: (ncx - w / 2) / W, y: (ncy - h / 2) / H };
    if (L.type === 'text' && keep) patch.size = (L.size || 0.08) * (w / w0);
    patchLayer(g.id, patch, { transient: true });
  };

  const onPointerUp = () => {
    if (gesture.current) endGesture();
    gesture.current = null;
    setGuides({ v: false, h: false });
  };

  const onDoubleClick = (event) => {
    const p = point(event);
    const hit = layerAt(doc, p.x, p.y);
    if (hit?.type === 'text' || hit?.type === 'text3d') {
      onSelect(hit.id);
      setEditing(hit.id);
    }
  };

  const editingLayer = doc.layers.find((layer) => layer.id === editing);

  return (
    <div
      ref={wrap}
      className="editor-canvas relative h-full w-full overflow-hidden"
      onPointerDown={(event) => {
        if (event.target === wrap.current) onSelect('');
      }}
    >
      <div
        ref={frame}
        className="editor-frame absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden bg-black"
        style={{ width: size.w, height: size.h }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
      >
        {doc.layers.map((layer) => (
          <Fragment key={layer.id}>
            <LayerNode layer={layer} frameW={size.w} frameH={size.h} />
            {/* A change that just landed: the old pixels, in the layer's own place
                in the stack, wipe away to reveal the new ones. */}
            {wipe?.id === layer.id && wipe.before ? (
              <div
                key={wipe.at}
                className="pointer-events-none absolute"
                style={{
                  left: layer.x * size.w,
                  top: layer.y * size.h,
                  width: layer.w * size.w,
                  height: layer.h * size.h,
                  transform: `rotate(${layer.rotation || 0}deg)`,
                  opacity: layer.opacity ?? 1,
                }}
              >
                <img src={wipe.before} alt="" className="layerfx-wipe h-full w-full object-cover" />
              </div>
            ) : null}
          </Fragment>
        ))}

        {guides.v ? <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-coral" /> : null}
        {guides.h ? <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-coral" /> : null}

        {/* What the models are doing to the frame, drawn over it (LayerFx.jsx). */}
        {fx || (busy ? <div className="studio-scan pointer-events-none absolute inset-0 bg-black/20" /> : null)}
      </div>

      {/* Selection chrome sits outside the clipped frame so handles stay visible. */}
      {sel && sel.visible && size.w && !fx ? (
        <div
          className="pointer-events-none absolute left-1/2 top-1/2"
          style={{ width: size.w, height: size.h, transform: 'translate(-50%, -50%)' }}
        >
          <div
            className="absolute"
            style={{
              left: sel.x * size.w,
              top: sel.y * size.h,
              width: sel.w * size.w,
              height: sel.h * size.h,
              transform: `rotate(${sel.rotation || 0}deg)`,
            }}
          >
            <div className={`absolute inset-0 border ${sel.locked ? 'border-dashed border-white/40' : 'border-[#7d97ff]'} shadow-[0_0_0_1px_rgba(0,0,0,.4)]`} />
            {!sel.locked
              ? [
                  [-1, -1, 'left-0 top-0 cursor-nwse-resize'],
                  [1, -1, 'right-0 top-0 cursor-nesw-resize'],
                  [-1, 1, 'left-0 bottom-0 cursor-nesw-resize'],
                  [1, 1, 'right-0 bottom-0 cursor-nwse-resize'],
                ].map(([sx, sy, pos]) => (
                  <span
                    key={pos}
                    onPointerDown={(event) => startHandle(event, 'resize', sx, sy)}
                    className={`pointer-events-auto absolute h-3 w-3 rounded-[3px] border border-[#2f5bff] bg-white ${pos}`}
                    style={{ transform: `translate(${sx * 50}%, ${sy * 50}%)` }}
                  />
                ))
              : null}
            {!sel.locked ? (
              <span
                onPointerDown={(event) => startHandle(event, 'rotate')}
                className="pointer-events-auto absolute left-1/2 top-0 grid h-6 w-6 -translate-x-1/2 -translate-y-9 cursor-grab place-items-center rounded-full border border-white/20 bg-[#16161f] text-white shadow-overlay"
              >
                <RotateCw size={12} />
              </span>
            ) : null}
            <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-[#2f5bff] px-1.5 py-0.5 font-mono text-[10px] text-white">
              {sel.name}
            </span>
          </div>
        </div>
      ) : null}

      {editingLayer ? (
        <div
          className="absolute left-1/2 top-1/2"
          style={{ width: size.w, height: size.h, transform: 'translate(-50%, -50%)' }}
        >
          <textarea
            autoFocus
            defaultValue={editingLayer.text}
            onBlur={(event) => {
              patchLayer(editingLayer.id, { text: event.target.value });
              setEditing('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') event.currentTarget.blur();
            }}
            className="absolute resize-none rounded-[6px] border border-[#7d97ff] bg-black/70 p-2 text-white outline-none backdrop-blur"
            style={{
              left: editingLayer.x * size.w,
              top: editingLayer.y * size.h,
              width: Math.max(160, editingLayer.w * size.w),
              height: Math.max(60, editingLayer.h * size.h),
              fontFamily: editingLayer.font,
              fontSize: Math.max(14, Math.min(48, (editingLayer.size || 0.05) * size.w)),
              fontWeight: editingLayer.weight,
              lineHeight: 1.1,
            }}
          />
        </div>
      ) : null}
      {children}
    </div>
  );
}
