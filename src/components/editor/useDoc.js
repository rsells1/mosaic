import { useCallback, useRef, useState } from 'react';
import { restyles } from '@/lib/faithful';

const LIMIT = 80;
const clone = (doc) => JSON.parse(JSON.stringify(doc));

// The layer document with undo and redo. Drags and slider moves are
// "transient": they update the picture live and land in history once, when
// the gesture ends.
export function useDoc(initial) {
  const [doc, setDocState] = useState(initial);
  const [selected, setSelected] = useState('');
  const past = useRef([]);
  const future = useRef([]);
  const pending = useRef(null);
  const [, bump] = useState(0);
  const current = useRef(initial);
  current.current = doc;

  const record = useCallback(() => {
    past.current = [...past.current, clone(current.current)].slice(-LIMIT);
    future.current = [];
  }, []);

  const commit = useCallback(
    (next, { transient = false } = {}) => {
      if (transient) {
        if (!pending.current) pending.current = clone(current.current);
      } else if (pending.current) {
        past.current = [...past.current, pending.current].slice(-LIMIT);
        future.current = [];
        pending.current = null;
      } else {
        record();
      }
      current.current = next;
      setDocState(next);
      bump((n) => n + 1);
    },
    [record]
  );

  const endGesture = useCallback(() => {
    if (!pending.current) return;
    past.current = [...past.current, pending.current].slice(-LIMIT);
    future.current = [];
    pending.current = null;
    bump((n) => n + 1);
  }, []);

  const replace = useCallback((next) => {
    past.current = [];
    future.current = [];
    pending.current = null;
    current.current = next;
    setDocState(next);
  }, []);

  const patchLayer = useCallback(
    (id, patch, options) => {
      const doc0 = current.current;
      commit(
        {
          ...doc0,
          layers: doc0.layers.map((layer) =>
            layer.id !== id
              ? layer
              : // Re-setting the words drops the original pixels they were shown with.
                { ...layer, ...patch, ...(layer.raster && !('raster' in patch) && restyles(patch) ? { raster: '' } : {}) }
          ),
        },
        options
      );
    },
    [commit]
  );

  const addLayer = useCallback(
    (layer, { below } = {}) => {
      const doc0 = current.current;
      const layers = [...doc0.layers];
      if (below) {
        const index = layers.findIndex((item) => item.id === below);
        layers.splice(Math.max(0, index), 0, layer);
      } else {
        layers.push(layer);
      }
      commit({ ...doc0, flat: false, layers });
      setSelected(layer.id);
    },
    [commit]
  );

  const removeLayer = useCallback(
    (id) => {
      const doc0 = current.current;
      commit({ ...doc0, layers: doc0.layers.filter((layer) => layer.id !== id) });
      setSelected((sel) => (sel === id ? '' : sel));
    },
    [commit]
  );

  const duplicateLayer = useCallback(
    (id) => {
      const doc0 = current.current;
      const index = doc0.layers.findIndex((layer) => layer.id === id);
      if (index < 0) return;
      const copy = {
        ...clone(doc0.layers[index]),
        id: `${doc0.layers[index].type}-${Math.random().toString(36).slice(2, 9)}`,
        name: `${doc0.layers[index].name} copy`,
        x: Math.min(0.95, doc0.layers[index].x + 0.03),
        y: Math.min(0.95, doc0.layers[index].y + 0.03),
      };
      const layers = [...doc0.layers];
      layers.splice(index + 1, 0, copy);
      commit({ ...doc0, layers });
      setSelected(copy.id);
    },
    [commit]
  );

  const moveLayer = useCallback(
    (from, to) => {
      const doc0 = current.current;
      const layers = [...doc0.layers];
      const [item] = layers.splice(from, 1);
      layers.splice(to, 0, item);
      commit({ ...doc0, layers });
    },
    [commit]
  );

  // Moves a layer in the stack: 'front', 'forward', 'backward' or 'back'.
  const orderLayer = useCallback(
    (id, where) => {
      const layers = current.current.layers;
      const from = layers.findIndex((layer) => layer.id === id);
      if (from < 0) return;
      const last = layers.length - 1;
      const to = { front: last, forward: Math.min(last, from + 1), backward: Math.max(0, from - 1), back: 0 }[where] ?? from;
      if (to !== from) moveLayer(from, to);
    },
    [moveLayer]
  );

  const undo = useCallback(() => {
    if (!past.current.length) return;
    future.current = [clone(current.current), ...future.current];
    const prev = past.current[past.current.length - 1];
    past.current = past.current.slice(0, -1);
    current.current = prev;
    setDocState(prev);
  }, []);

  const redo = useCallback(() => {
    if (!future.current.length) return;
    past.current = [...past.current, clone(current.current)];
    const [next, ...rest] = future.current;
    future.current = rest;
    current.current = next;
    setDocState(next);
  }, []);

  return {
    doc,
    getDoc: () => current.current,
    selected,
    setSelected,
    commit,
    replace,
    endGesture,
    patchLayer,
    addLayer,
    removeLayer,
    duplicateLayer,
    moveLayer,
    orderLayer,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
