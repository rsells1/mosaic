import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Clapperboard,
  Download,
  LayoutDashboard,
  Layers3,
  Loader2,
  Redo2,
  Save,
  Undo2,
  Wand2,
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { errorMessage, invoke } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import {
  canvasBlob,
  composeDoc,
  docFromCreative,
  imageLayer,
  loadFonts,
  registerFonts,
  mentionKey,
  shape3dLayer,
  text3dLayer,
  textLayer,
} from '@/lib/layers';
import { fileSafe } from '@/lib/studio';
import { useDoc } from '@/components/editor/useDoc';
import Stage from '@/components/editor/Stage';
import LayersPanel from '@/components/editor/LayersPanel';
import Inspector, { DIRECTOR } from '@/components/editor/Inspector';
import PromptBar from '@/components/editor/PromptBar';
import AddMenu from '@/components/editor/AddMenu';
import BackgroundLibrary, { keepBackground } from '@/components/editor/BackgroundLibrary';
import CreatorDialog from '@/components/editor/CreatorDialog';
import { EditFocus, FinalizeCanvas, SplitCanvas, SplitSteps } from '@/components/editor/LayerFx';
import { fetchCampaign } from '@/lib/studio';
import { extractFromLayer, faithfulDoc } from '@/lib/faithful';

const POLL_MS = 2500;
// The frame's shape, as a ratio label ("4:5", "9:16", "1:1").
const aspectOf = (doc) => {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const w = Math.round(doc?.width || 1080);
  const h = Math.round(doc?.height || 1080);
  const d = gcd(w, h) || 1;
  return `${w / d}:${h / d}`;
};
const JOB_LABEL = {
  decompose: 'Splitting into layers',
  creator: 'Casting the creator',
  edit: 'Re-imagining the layer',
  element: 'Making the element',
  extract: 'Lifting the object out',
  backdrop: 'Making the background',
};

const LAYER_PATCH_SCHEMA = {
  type: 'object',
  properties: {
    text: { type: 'string' },
    color: { type: 'string', description: 'hex colour' },
    font: { type: 'string' },
    size: { type: 'number', description: 'text size as a fraction of the frame width, 0.02-0.25' },
    uppercase: { type: 'boolean' },
    italic: { type: 'boolean' },
    align: { type: 'string', enum: ['left', 'center', 'right'] },
    bg: { type: 'string', description: 'hex colour of a pill behind the text, or empty' },
    material: { type: 'string', enum: ['chrome', 'gold', 'glass', 'clay', 'matte', 'pearl', 'neon'] },
    shape: { type: 'string', enum: ['sphere', 'torus', 'knot', 'blob', 'coin', 'badge', 'cube', 'capsule', 'ring', 'cone'] },
    spin: { type: 'boolean' },
    rotation: { type: 'number', description: 'degrees' },
    opacity: { type: 'number' },
  },
};

// Text and 3D layers are live, so the director changes them directly instead
// of re-rendering pixels: the answer is a patch of the layer's settings.
async function directLayer(layer, prompt) {
  const settings = Object.fromEntries(
    Object.entries(layer).filter(([key]) => !['id', 'src', 'x', 'y', 'w', 'h', 'visible', 'locked'].includes(key))
  );
  const ask = (model) =>
    base44.integrations.Core.InvokeLLM({
      prompt: `You are the art director of a paid social ad. Change this ${layer.type === 'text' ? 'text' : '3D'} layer as asked.
Current settings: ${JSON.stringify(settings)}
Request: ${prompt}
Return only the settings that should change. Keep copy short and conversion-focused.`,
      response_json_schema: LAYER_PATCH_SCHEMA,
      ...(model ? { model } : {}),
    });
  const result = await ask(DIRECTOR).catch(() => ask());
  const patch = typeof result === 'string' ? JSON.parse(result) : result || {};
  return Object.fromEntries(Object.entries(patch).filter(([key, value]) => key in LAYER_PATCH_SCHEMA.properties && value !== null && value !== undefined));
}

const plain = (prompt, layers) =>
  layers.reduce((text, layer) => text.split(mentionKey(layer)).join(`the ${layer.name}`), prompt).trim();

// The composed frame, dimmed, with every layer's box outlined and numbered
// (back to front, as the director's list numbers them).
function layerMap(frame, doc) {
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(frame, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const W = canvas.width;
  const H = canvas.height;
  const hues = ['#ff4d4d', '#ffd23f', '#3fd2ff', '#7dff6b', '#ff7ad9', '#ffa14d', '#a58bff', '#4dffc3'];
  doc.layers.forEach((layer, index) => {
    if (!layer.visible) return;
    const color = hues[index % hues.length];
    const x = layer.x * W;
    const y = layer.y * H;
    const w = layer.w * W;
    const h = layer.h * H;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, W * 0.004);
    ctx.setLineDash(layer.role === 'background' ? [W * 0.02, W * 0.012] : []);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    const label = String(index + 1);
    const size = Math.max(16, Math.round(W * 0.03));
    ctx.font = `700 ${size}px sans-serif`;
    const lx = Math.min(Math.max(x + 4, 4), W - size * 1.6);
    const ly = Math.min(Math.max(y + 4, 4), H - size * 1.4);
    ctx.fillStyle = color;
    ctx.fillRect(lx, ly, ctx.measureText(label).width + size * 0.6, size * 1.25);
    ctx.fillStyle = '#000';
    ctx.fillText(label, lx + size * 0.3, ly + size);
  });
  return canvas;
}

async function upload(file) {
  const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
  return file_url;
}

export default function StudioEditor() {
  const { id: campaignId, creativeId } = useParams();
  const { data: creative, isLoading, refetch } = useQuery({
    queryKey: ['studio-creative', creativeId],
    queryFn: () => base44.entities.AdCreative.get(creativeId),
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    loadFonts();
  }, []);

  if (isLoading) {
    return (
      <div data-theme="dark" className="editor-shell fixed inset-0 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-white/50" />
      </div>
    );
  }
  if (!creative) {
    return (
      <div data-theme="dark" className="editor-shell fixed inset-0 flex flex-col items-center justify-center gap-3 text-white">
        <p>That ad could not be found.</p>
        <Link to={`/studio/${campaignId}`} className="text-[#9fb4ff] underline">
          Back to the campaign
        </Link>
      </div>
    );
  }
  return <Editor key={creative.id} creative={creative} campaignId={campaignId} refetch={refetch} />;
}

function Editor({ creative, campaignId, refetch }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const initial = useMemo(
    () => (creative.layers?.layers?.length ? creative.layers : docFromCreative(creative)),
    []
  );
  const editor = useDoc(initial);
  const { doc, selected, setSelected, addLayer, patchLayer, removeLayer, duplicateLayer, undo, redo, replace, commit, getDoc } = editor;

  const [job, setJob] = useState(creative.layer_job?.status === 'running' ? creative.layer_job : null);
  const [saving, setSaving] = useState('');
  const [autosaved, setAutosaved] = useState(true);
  const busy = Boolean(job && job.status === 'running');
  const [thinking, setThinking] = useState('');
  const [casting, setCasting] = useState(false);
  const [library, setLibrary] = useState(false);
  const queryClient = useQueryClient();
  // A change asked for but not yet started on the server ({ op, layer_id }),
  // and the after-effect of one that just landed ({ kind: 'finalize' | 'applied' }).
  const [pending, setPending] = useState(null);
  const [fx, setFx] = useState(null);

  // The product this ad sells (its campaign's, for ads made before product
  // sets), so a creator can be added holding it — never another product.
  const { data: product } = useQuery({
    queryKey: ['studio-editor-product', campaignId, creative.product_id || ''],
    queryFn: async () => {
      const id = creative.product_id || (await fetchCampaign(campaignId))?.product_id;
      return id ? base44.entities.Product.get(id) : null;
    },
    staleTime: 600000,
  });

  const fail = useCallback(
    (error, fallback) => toast({ title: fallback, description: errorMessage(error, ''), variant: 'destructive' }),
    [toast]
  );

  // --- Autosave of the layer document ----------------------------------------
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    setAutosaved(false);
    const timer = setTimeout(async () => {
      try {
        await base44.entities.AdCreative.update(creative.id, { layers: doc });
        setAutosaved(true);
      } catch {
        // The next change tries again.
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [doc, creative.id]);

  // --- Faithful split ----------------------------------------------------------
  // A split is rebuilt from the original pixels before it is shown, so the ad
  // looks exactly as it did. If that cannot be done here (an image that will
  // not load), the split stays as the server made it.
  const rebuild = useCallback(
    async (next) => {
      registerFonts(next?.fonts);
      if (!next?.fidelity || next.fidelity.done) return next;
      try {
        return await faithfulDoc(next, upload, creative.id);
      } catch {
        return next;
      }
    },
    [creative.id]
  );

  // A version picked from the director's work (?base=) becomes the starting
  // point: one picture, like an ad not split yet. Undo returns to what was here.
  const [params, setParams] = useSearchParams();
  const baseUrl = params.get('base') || '';
  useEffect(() => {
    if (!/^(https?:\/\/|data:image\/)/.test(baseUrl)) return undefined;
    let live = true;
    (async () => {
      // A copy in the app's own storage, so the picture outlives the model's link.
      let src = baseUrl;
      try {
        const res = await fetch(baseUrl);
        if (res.ok) {
          const blob = await res.blob();
          src = await upload(new File([blob], `${creative.id}-version-${Date.now()}.png`, { type: blob.type || 'image/png' }));
        }
      } catch {
        // Kept as the model's own link.
      }
      if (!live) return;
      const current = getDoc();
      commit({
        ...current,
        source: src,
        flat: true,
        fidelity: undefined,
        objects: [],
        layers: [imageLayer({ src, name: 'Director version', role: 'background' })],
      });
      setSelected('');
      setParams({}, { replace: true });
      toast({ title: 'Building on the director\'s version', description: 'Split it into layers or edit it. Undo to go back to the ad as it was.' });
    })();
    return () => {
      live = false;
    };
  }, [baseUrl]);

  // A split that finished while the editor was closed is rebuilt on opening.
  useEffect(() => {
    registerFonts(doc.fonts);
    if (baseUrl || !doc.fidelity || doc.fidelity.done) return;
    let live = true;
    rebuild(doc).then((next) => {
      if (live && next !== doc && next.fidelity?.done) replace(next);
    });
    return () => {
      live = false;
    };
    // Once, for the document the editor opened with.
  }, []);

  // --- Backgrounds ------------------------------------------------------------
  // The picture behind everything: the layer the split called the background,
  // else a full-frame picture at the bottom of the stack. A new one replaces
  // its picture in place, so every layer above keeps its spot.
  const backgroundOf = (current) =>
    current.layers.find((layer) => layer.role === 'background' && layer.type === 'image') ||
    (current.layers[0]?.type === 'image' && current.layers[0].w >= 0.98 && current.layers[0].h >= 0.98 ? current.layers[0] : null);
  const placeBackground = useCallback(
    (src) => {
      const current = getDoc();
      const behind = backgroundOf(current);
      const layers = behind
        ? current.layers.map((layer) => (layer.id === behind.id ? { ...layer, src, hidden: false } : layer))
        : [imageLayer({ src, name: 'Background', role: 'background' }), ...current.layers];
      commit({ ...current, layers });
    },
    [commit, getDoc]
  );
  const flatWarning = () =>
    toast({ title: 'Split into layers first', description: 'This ad is one flat picture, so a new background would cover the copy and the product. Split it, then pick a background.' });
  const chooseBackground = (src) => {
    if (doc.flat) {
      flatWarning();
      return;
    }
    placeBackground(src);
    setLibrary(false);
  };

  // --- Layer jobs ------------------------------------------------------------
  const apply = useCallback(
    async (done, layersDoc) => {
      const result = done.result || {};
      const current = getDoc();
      if (done.op === 'decompose') {
        let next = layersDoc?.layers?.length ? layersDoc : result.doc;
        if (next) {
          next = await rebuild(next);
          replace(next);
          setSelected('');
          setFx({ kind: 'finalize', ids: next.layers.map((layer) => layer.id), job: done, at: Date.now() });
          toast({ title: 'Split into layers', description: `${next.layers.length} layers, ready to edit.` });
        }
      } else if (done.op === 'edit' && result.src) {
        const before = current.layers.find((layer) => layer.id === result.layer_id);
        if (before) {
          patchLayer(result.layer_id, { src: result.src });
          setSelected(result.layer_id);
          setFx({ kind: 'applied', id: result.layer_id, before: before.src, at: Date.now() });
        }
      } else if (done.op === 'element' && result.src && result.person) {
        // A creator stands in the lower part of the frame, cut out at 3:4.
        const ratio = current.width / current.height;
        let h = 0.72;
        let w = (0.75 * h) / ratio;
        if (w > 0.95) {
          w = 0.95;
          h = (w * ratio) / 0.75;
        }
        const made = imageLayer({ src: result.src, name: String(result.name || 'Creator').slice(0, 24), role: 'element', x: 0.5 - w / 2, y: 1 - h, w, h });
        addLayer(made);
        setFx({ kind: 'applied', id: made.id, fresh: true, at: Date.now() });
      } else if (done.op === 'element' && result.src) {
        const w = 0.5;
        const h = w * (current.width / current.height);
        const name = String(result.name || 'Element').split(/\s+/).slice(0, 3).join(' ');
        const made = imageLayer({ src: result.src, name: name.replace(/^\w/, (c) => c.toUpperCase()), role: 'element', x: 0.25, y: 0.5 - h / 2, w, h });
        addLayer(made);
        setFx({ kind: 'applied', id: made.id, fresh: true, at: Date.now() });
      } else if (done.op === 'backdrop' && result.src) {
        placeBackground(result.src);
        await keepBackground({ kind: 'generated', url: result.src, prompt: String(result.prompt || '').slice(0, 400), name: 'Generated', aspect: aspectOf(current), campaign_id: campaignId });
        queryClient.invalidateQueries({ queryKey: ['background-library'] });
        toast({ title: 'New background in', description: 'Saved to your library too. Undo to go back.' });
      } else if (done.op === 'extract' && (result.mask || result.src)) {
        const source = current.layers.find((layer) => layer.id === result.layer_id);
        let lifted;
        let healed = result.heal || '';
        if (result.mask && source?.src) {
          // The object's own pixels, cut with its outline; the layer it came
          // from is healed only where the object was.
          try {
            const cut = await extractFromLayer(source, result.mask, result.heal, upload, creative.id, Array.isArray(result.masks) ? result.masks : []);
            lifted = imageLayer({ src: cut.src, name: String(result.name || 'Object').slice(0, 24), role: 'extract', x: cut.x, y: cut.y, w: cut.w, h: cut.h });
            healed = cut.healed;
          } catch (error) {
            toast({ title: 'Nothing to extract', description: errorMessage(error, 'That object was not found in the layer.'), variant: 'destructive' });
          }
        } else if (result.src) {
          const box = source ? { x: source.x, y: source.y, w: source.w, h: source.h } : { x: 0, y: 0, w: 1, h: 1 };
          lifted = imageLayer({ src: result.src, name: String(result.name || 'Object').slice(0, 24), role: 'extract', ...box });
        }
        if (lifted) {
          const layers = current.layers.map((layer) => (source && healed && layer.id === source.id ? { ...layer, src: healed } : layer));
          const at = source ? layers.findIndex((layer) => layer.id === source.id) + 1 : layers.length;
          layers.splice(at, 0, lifted);
          commit({ ...current, flat: false, layers });
          setSelected(lifted.id);
          setFx({ kind: 'applied', id: lifted.id, fresh: true, at: Date.now() });
        }
      }
      await base44.entities.AdCreative.update(creative.id, { layer_job: { ...done, applied: true } }).catch(() => {});
    },
    [addLayer, campaignId, commit, creative.id, getDoc, patchLayer, placeBackground, queryClient, rebuild, replace, setSelected, toast]
  );

  // An after-effect plays once, then clears.
  useEffect(() => {
    if (!fx) return undefined;
    const ms = fx.kind === 'finalize' ? 2400 + fx.ids.length * 220 : 1800;
    const timer = setTimeout(() => setFx((now) => (now === fx ? null : now)), ms);
    return () => clearTimeout(timer);
  }, [fx]);

  useEffect(() => {
    if (!busy) return undefined;
    let live = true;
    const tick = async () => {
      try {
        const res = await invoke('studioLayers', { action: 'poll', creative_id: creative.id });
        if (!live) return;
        const next = res?.job;
        if (!next || next.status === 'running') {
          setJob(next || null);
          if (next) timer = setTimeout(tick, POLL_MS);
          return;
        }
        setJob(null);
        if (next.status === 'done') await apply(next, res.layers);
        else toast({ title: `${JOB_LABEL[next.op] || 'Layer edit'} failed`, description: next.error || 'Credits were returned.', variant: 'destructive' });
      } catch {
        if (live) timer = setTimeout(tick, POLL_MS * 2);
      }
    };
    let timer = setTimeout(tick, 600);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The loop restarts only when a new job begins.
  }, [busy, job?.id]);

  const start = async (payload) => {
    setFx(null);
    setPending({ op: payload.op, layer_id: payload.layer_id || '' });
    try {
      const res = await invoke('studioLayers', { action: 'start', creative_id: creative.id, ...payload });
      if (res?.error) throw new Error(res.error);
      if (res.job?.status === 'done') {
        await apply(res.job, res.layers);
      } else if (res.job?.status === 'failed') {
        throw new Error(res.job.error || 'The models could not do that.');
      } else {
        setJob(res.job);
      }
    } catch (error) {
      fail(error, 'That did not start');
    } finally {
      setPending(null);
    }
  };

  const decompose = () => {
    const background = doc.layers.find((layer) => layer.role === 'background') || doc.layers[0];
    // A re-split starts again from the original frame, not from a background
    // that already had its words and subject lifted off it.
    const src = doc.flat ? background?.src : doc.fidelity?.source || doc.source;
    start({ op: 'decompose', src: src || creative.image_url });
  };

  // --- Make it fit ---------------------------------------------------------------
  // The director sees the ad as composed (and a numbered map of its layers)
  // and returns setting changes — place, scale, flip, light, shadow, order —
  // applied as one undoable step. No layer is redrawn.
  const arrange = async ({ layerId = '', prompt = '' } = {}) => {
    const current = getDoc();
    if (current.flat || current.layers.length < 2) {
      toast({ title: 'Split into layers first', description: 'There is nothing to arrange in a flat picture.' });
      return;
    }
    const focus = current.layers.find((layer) => layer.id === layerId);
    setThinking(focus ? `Fitting ${focus.name} into the scene` : 'Arranging the layers');
    setFx(null);
    setPending({ op: 'arrange', layer_id: layerId });
    try {
      const scale = Math.min(1, 1080 / Math.max(current.width, current.height));
      const frame = await composeDoc(current, { scale });
      const map = layerMap(frame, current);
      const [frameUrl, mapUrl] = await Promise.all(
        [frame, map].map(async (canvas, index) => upload(new File([await canvasBlob(canvas, 'image/jpeg')], `${creative.id}-${index ? 'map' : 'frame'}.jpg`, { type: 'image/jpeg' })))
      );
      const res = await invoke('studioLayers', {
        action: 'arrange',
        creative_id: creative.id,
        frame_url: frameUrl,
        map_url: mapUrl,
        width: current.width,
        height: current.height,
        layer_id: layerId,
        prompt,
        layers: current.layers.map((layer) => Object.fromEntries(Object.entries(layer).filter(([key]) => !['src', 'raster', 'mask', 'focus'].includes(key)))),
      });
      if (res?.error) throw new Error(res.error);
      const { changes = [], order = null, verdict = '' } = res.arrange || {};
      const latest = getDoc();
      if (!changes.length && !order) {
        toast({ title: 'It already fits', description: verdict || 'The director would not change anything.' });
        return;
      }
      const byId = new Map(changes.map((change) => [change.id, change.patch]));
      let layers = latest.layers.map((layer) => (byId.has(layer.id) ? { ...layer, ...byId.get(layer.id) } : layer));
      if (order) layers = order.map((id) => layers.find((layer) => layer.id === id)).filter(Boolean);
      commit({ ...latest, layers });
      if (focus) {
        setSelected(focus.id);
        setFx({ kind: 'applied', id: focus.id, at: Date.now() });
      }
      toast({ title: `${changes.length} layer${changes.length === 1 ? '' : 's'} adjusted`, description: `${verdict} Undo to go back.`.trim() });
    } catch (error) {
      fail(error, 'The director could not arrange the layers');
    } finally {
      setThinking('');
      setPending(null);
    }
  };

  // --- The prompt bar ----------------------------------------------------------
  const run = async ({ mode, prompt, target, refs, mentioned }) => {
    const words = plain(prompt, mentioned);
    if (mode === 'element') {
      start({ op: 'element', prompt: words, refs: refs.map((layer) => layer.src) });
      return;
    }
    if (mode === 'arrange') {
      // One layer when the prompt names exactly one; otherwise the whole frame.
      await arrange({ layerId: mentioned.length === 1 ? mentioned[0].id : '', prompt: words });
      return;
    }
    if (!target) {
      toast({ title: 'Pick a layer', description: 'Select a layer or @mention one in the prompt.' });
      return;
    }
    if (mode === 'extract') {
      if (target.type !== 'image') {
        toast({ title: 'Extract works on pictures', description: 'Mention an image layer to lift an object out of.' });
        return;
      }
      const object = plain(prompt.split(mentionKey(target)).join(''), mentioned).replace(/\b(from|out of|in|on)\s*$/i, '').trim();
      start({ op: 'extract', src: target.src, layer_id: target.id, role: target.role, object: object || words });
      return;
    }
    if (target.type === 'image') {
      start({ op: 'edit', src: target.src, layer_id: target.id, role: target.role, prompt: words, refs: refs.map((layer) => layer.src) });
      return;
    }
    setThinking(`Directing ${target.name}`);
    setFx(null);
    setPending({ op: 'direct', layer_id: target.id });
    try {
      const patch = await directLayer(target, words);
      if (Object.keys(patch).length) {
        patchLayer(target.id, patch);
        setFx({ kind: 'applied', id: target.id, at: Date.now() });
      }
      setSelected(target.id);
    } catch (error) {
      fail(error, 'The director could not change that layer');
    } finally {
      setThinking('');
      setPending(null);
    }
  };

  // --- Adding layers -----------------------------------------------------------
  const uploadLayer = async (file) => {
    try {
      const src = await upload(file);
      const w = 0.6;
      addLayer(imageLayer({ src, name: file.name.replace(/\.\w+$/, '').slice(0, 24) || 'Image', x: 0.2, y: 0.25, w, h: w * (doc.width / doc.height) }));
    } catch (error) {
      fail(error, 'Upload failed');
    }
  };

  const promptRef = useRef(null);
  const focusElement = () => {
    const box = document.querySelector('.studio-prompt textarea');
    promptRef.current?.('element');
    box?.focus();
  };

  // --- Export and save ---------------------------------------------------------
  const render = async () => {
    setSelected('');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return canvasBlob(await composeDoc(getDoc()));
  };

  const download = async () => {
    setSaving('download');
    try {
      const blob = await render();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileSafe(creative.title || creative.headline || 'ad')}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (error) {
      fail(error, 'Export failed');
    } finally {
      setSaving('');
    }
  };

  const save = async ({ refilm = false } = {}) => {
    setSaving(refilm ? 'refilm' : 'save');
    try {
      const blob = await render();
      const url = await upload(new File([blob], `${creative.id}-${Date.now()}.png`, { type: 'image/png' }));
      const versions = [...(creative.versions || [])];
      if (creative.image_url && !versions.includes(creative.image_url)) versions.push(creative.image_url);
      await base44.entities.AdCreative.update(creative.id, {
        image_url: url,
        versions: versions.slice(-20),
        layers: getDoc(),
        ...(refilm ? { render: { ...(creative.render || {}), from_still: true } } : {}),
      });
      if (refilm) {
        const res = await invoke('renderAdCampaign', { campaign_id: campaignId, creative_ids: [creative.id] });
        if (res?.error) throw new Error(res.error);
        toast({ title: 'Re-filming from your edit', description: 'The video renders from the frame you just designed.' });
        navigate(`/studio/${campaignId}`);
        return;
      }
      toast({ title: 'Saved to the ad', description: 'The campaign now uses this version. The old one is kept.' });
      refetch();
    } catch (error) {
      fail(error, refilm ? 'Could not re-film' : 'Could not save');
    } finally {
      setSaving('');
    }
  };

  // --- Keyboard ----------------------------------------------------------------
  useEffect(() => {
    const onKey = (event) => {
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
      const mod = event.metaKey || event.ctrlKey;
      const current = getDoc();
      const layer = current.layers.find((item) => item.id === selected);
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      } else if (mod && event.key.toLowerCase() === 'd' && layer) {
        event.preventDefault();
        duplicateLayer(layer.id);
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && layer && !layer.locked) {
        event.preventDefault();
        removeLayer(layer.id);
      } else if (mod && layer && (event.code === 'BracketRight' || event.code === 'BracketLeft')) {
        // ⌘] forward, ⌘[ backward; with ⇧, all the way to the front or back.
        event.preventDefault();
        const up = event.code === 'BracketRight';
        editor.orderLayer(layer.id, event.shiftKey ? (up ? 'front' : 'back') : up ? 'forward' : 'backward');
      } else if (event.key === 'Escape') {
        setSelected('');
      } else if (layer && !layer.locked && event.key.startsWith('Arrow')) {
        event.preventDefault();
        const step = (event.shiftKey ? 10 : 1) / current.width;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        patchLayer(layer.id, { x: layer.x + dx, y: layer.y + dy * (current.width / current.height) });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duplicateLayer, editor, getDoc, patchLayer, redo, removeLayer, selected, setSelected, undo]);

  const status = busy ? (job.params?.person ? JOB_LABEL.creator : JOB_LABEL[job.op]) || 'Working' : thinking || (pending ? 'Initializing' : '');

  // What the canvas shows of the work: the split coming apart, its layers being
  // finalized, or a spotlight on the layer being changed.
  const running = busy ? job : null;
  const splitting = pending?.op === 'decompose' || running?.op === 'decompose';
  const focusId = pending?.layer_id || running?.params?.layer_id || '';
  const focusLayer = focusId ? doc.layers.find((layer) => layer.id === focusId) : null;
  const landed = fx?.kind === 'applied' ? doc.layers.find((layer) => layer.id === fx.id) : null;
  let stageFx = null;
  if (splitting) stageFx = <SplitCanvas job={running} />;
  else if (focusLayer) {
    stageFx = (
      <EditFocus layer={focusLayer} phase={pending?.op === 'direct' || pending?.op === 'arrange' ? 'direct' : running ? 'running' : 'init'} job={running} label={focusLayer.name} />
    );
  } else if (fx?.kind === 'finalize') stageFx = <FinalizeCanvas key={fx.at} layers={doc.layers.filter((layer) => fx.ids.includes(layer.id))} />;
  else if (landed) stageFx = <EditFocus key={fx.at} layer={landed} phase="applied" label={landed.name} />;
  const activity = {
    busy: focusLayer?.id || '',
    fresh: fx?.kind === 'finalize' ? fx.ids : fx?.fresh ? [fx.id] : [],
  };
  const isVideo = creative.kind === 'video';

  return (
    <div data-theme="dark" className="editor-shell fixed inset-0 z-40 flex flex-col text-white">
      {/* Top bar */}
      <header className="relative z-20 flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.06] bg-[#08080d]/80 px-3 backdrop-blur-xl">
        <Link to={`/studio/${campaignId}`} className="rounded-lg p-2 text-white/60 hover:bg-white/5 hover:text-white" aria-label="Back">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="studio-glow-text hidden text-[13px] font-black tracking-tight sm:inline">STUDIO</span>
          <span className="h-4 w-px bg-white/10" />
          <span className="truncate text-[13px] font-medium text-white/85">{creative.title || creative.headline || 'Untitled ad'}</span>
          <span className="hidden rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-white/45 md:inline">
            {doc.aspect} · {doc.width}×{doc.height}
          </span>
          <span className="hidden items-center gap-1 text-[11px] text-white/35 md:flex">
            {autosaved ? <Check className="h-3 w-3" /> : <Loader2 className="h-3 w-3 animate-spin" />}
            {autosaved ? 'Layers saved' : 'Saving'}
          </span>
        </div>

        <div className="mx-auto flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
          <button type="button" onClick={undo} disabled={!editor.canUndo} title="Undo (⌘Z)" className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 disabled:opacity-30">
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={redo} disabled={!editor.canRedo} title="Redo (⇧⌘Z)" className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 disabled:opacity-30">
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {doc.flat || doc.layers.length <= 1 ? (
            <button
              type="button"
              onClick={decompose}
              disabled={busy || Boolean(pending)}
              className="studio-cta flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
            >
              <Layers3 className="h-3.5 w-3.5" /> Split into layers
            </button>
          ) : (
            <button
              type="button"
              onClick={decompose}
              disabled={busy || Boolean(pending)}
              title="Split the original frame again"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] text-white/60 hover:bg-white/5 hover:text-white disabled:opacity-40"
            >
              <Wand2 className="h-3.5 w-3.5" /> Re-split
            </button>
          )}
          {doc.flat || doc.layers.length <= 1 ? null : (
            <button
              type="button"
              onClick={() => arrange()}
              disabled={busy || Boolean(pending)}
              title="The director moves, scales, flips and re-lights the layers so the ad reads as one scene · 1 credit"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] text-white/60 hover:bg-white/5 hover:text-white disabled:opacity-40"
            >
              {pending?.op === 'arrange' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LayoutDashboard className="h-3.5 w-3.5" />} Make it fit
            </button>
          )}
          <button
            type="button"
            onClick={download}
            disabled={Boolean(saving)}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[12px] text-white/80 hover:bg-white/5 disabled:opacity-50"
          >
            {saving === 'download' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} PNG
          </button>
          {isVideo ? (
            <button
              type="button"
              onClick={() => save({ refilm: true })}
              disabled={Boolean(saving) || busy}
              className="flex items-center gap-1.5 rounded-lg border border-[#7c3aed]/50 bg-[#7c3aed]/15 px-2.5 py-1.5 text-[12px] text-white hover:bg-[#7c3aed]/25 disabled:opacity-50"
            >
              {saving === 'refilm' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clapperboard className="h-3.5 w-3.5" />} Save & re-film
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => save()}
            disabled={Boolean(saving) || busy}
            className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[12px] font-semibold text-black hover:bg-white/90 disabled:opacity-50"
          >
            {saving === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save to ad
          </button>
        </div>
      </header>

      <CreatorDialog
        open={casting}
        busy={busy}
        onClose={() => setCasting(false)}
        productImage={(product?.images || []).find(Boolean) || ''}
        productName={product?.title || ''}
        onAdd={async ({ name, refs, prompt }) => {
          setCasting(false);
          await start({ op: 'element', person: true, name, refs, prompt });
        }}
      />

      <BackgroundLibrary
        open={library}
        busy={busy}
        onClose={() => setLibrary(false)}
        doc={doc}
        creative={creative}
        campaignId={campaignId}
        current={backgroundOf(doc)?.src || ''}
        onApply={chooseBackground}
        onUpload={async (file) => {
          try {
            const url = await upload(file);
            await keepBackground({ kind: 'upload', url, name: file.name.replace(/\.\w+$/, '').slice(0, 40) || 'Upload', aspect: aspectOf(doc), campaign_id: campaignId });
            queryClient.invalidateQueries({ queryKey: ['background-library'] });
            chooseBackground(url);
          } catch (error) {
            fail(error, 'Upload failed');
          }
        }}
        onGenerate={async (prompt) => {
          if (doc.flat) {
            flatWarning();
            return;
          }
          setLibrary(false);
          await start({ op: 'backdrop', prompt });
        }}
        onSaveCurrent={async () => {
          const url = backgroundOf(doc)?.src;
          if (!url) return;
          const kept = await keepBackground({ kind: 'ad', url, name: (creative.headline || 'From an ad').slice(0, 40), aspect: aspectOf(doc), campaign_id: campaignId });
          queryClient.invalidateQueries({ queryKey: ['background-library'] });
          toast({ title: kept ? 'Kept in your library' : 'Could not keep it', description: kept ? 'Pick it for any ad from Backgrounds.' : 'Try again in a moment.' });
        }}
      />

      <div className="flex min-h-0 flex-1">
        {/* Left rail */}
        <aside className="relative z-10 flex w-[272px] shrink-0 flex-col border-r border-white/[0.06] bg-[#0a0a10]/80 backdrop-blur-xl">
          <AddMenu
            onText={() => addLayer(textLayer(doc, { y: 0.4, text: creative.headline || 'Your headline here', name: 'Headline' }))}
            onText3d={() => addLayer(text3dLayer(doc, { text: (creative.cta || 'NEW').toUpperCase().slice(0, 12) }))}
            onShape={(shape, label) => addLayer(shape3dLayer(doc, { shape, name: label }))}
            onElement={focusElement}
            onUpload={uploadLayer}
            onCreator={() => setCasting(true)}
            onBackgrounds={() => setLibrary(true)}
          />
          <LayersPanel editor={editor} activity={activity} />
          {doc.flat ? (
            <div className="m-3 rounded-xl border border-[#7d97ff]/25 bg-[#2f5bff]/10 p-3 text-[12px] leading-relaxed text-white/70">
              This ad is one flat picture. <strong className="text-white">Split into layers</strong> to pull out the background, the subject and every line of copy as live, editable layers.
            </div>
          ) : null}
        </aside>

        {/* Stage */}
        <main className="editor-canvas relative min-w-0 flex-1">
          <div className="absolute inset-x-0 bottom-[104px] top-0">
            <Stage
              doc={doc}
              selected={selected}
              onSelect={setSelected}
              patchLayer={patchLayer}
              endGesture={editor.endGesture}
              busy={busy}
              fx={stageFx}
              wipe={landed && fx.before ? fx : null}
            />
            {splitting || fx?.kind === 'finalize' ? (
              <div className="absolute right-4 top-4 z-10">
                <SplitSteps job={running || fx?.job} finalizing={fx?.kind === 'finalize'} />
              </div>
            ) : null}
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-6 pb-5">
            <PromptBar doc={doc} selected={selected} busy={busy || Boolean(thinking) || Boolean(pending)} status={status} onRun={run} modeRef={promptRef} />
          </div>
        </main>

        {/* Inspector */}
        <aside className="relative z-10 w-[300px] shrink-0 overflow-y-auto border-l border-white/[0.06] bg-[#0a0a10]/80 backdrop-blur-xl">
          <Inspector
            editor={editor}
            creative={creative}
            onUpload={upload}
            onFit={(id) => arrange({ layerId: id })}
            fitting={pending?.op === 'arrange'}
          />
        </aside>
      </div>
    </div>
  );
}
