import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * The casting field: an endlessly wrapping honeycomb of creators seen through a fisheye lens.
 *
 * World: creators sit on a hex grid (FIELD.COLS columns, rows offset by half a cell).
 * Pan:   `pan = {x, y}` is unbounded. Each creator's offset from the center is wrapped into
 *        [-W/2, W/2) x [-H/2, H/2), so the field never ends.
 * Lens:  offsets compress with R*tanh(d/R) and scale with a Gaussian falloff, so creators near
 *        the center swell and the rest shrink toward the rim. Tiles fade before the wrap edge.
 * Focus: the matching creator closest to the center is "in frame". On release the field snaps
 *        them to the exact center and `onFocusSettled(index)` fires for a new creator.
 */
export const FIELD = {
  COLS: 6,
  CELL_W: 124,
  CELL_H: 108,
  LENS_R: 330,
  FALLOFF: 220,
  MIN_SCALE: 0.3,
  MAX_EXTRA: 0.92,
  EDGE_FADE: 0.22,
  TILE: 112,
  STAGE_H: 660,
  STAGE_H_SMALL: 500,
  SNAP_MS: 700,
  CLICK_MS: 650,
  SHUFFLE_MS: 1100,
  INTRO_MS: 1500,
  FLING: 160,
  MAX_FLING: 260,
};

const easeOut = (k) => 1 - Math.pow(1 - k, 3);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function gridPositions(count) {
  return Array.from({ length: count }, (_, k) => {
    const col = k % FIELD.COLS;
    const row = Math.floor(k / FIELD.COLS);
    return {
      gx: (col - (FIELD.COLS - 1) / 2) * FIELD.CELL_W + (row % 2 ? FIELD.CELL_W / 2 : 0),
      gy: (row - (Math.ceil(count / FIELD.COLS) - 1) / 2) * FIELD.CELL_H,
    };
  });
}

/** Pure layout for one pan position. `matches[k]` means creator k passes the filters. */
export function layoutField(grid, pan, matches) {
  const rows = Math.ceil(grid.length / FIELD.COLS);
  const W = FIELD.COLS * FIELD.CELL_W;
  const H = rows * FIELD.CELL_H;
  const R = FIELD.LENS_R;
  return grid.map((g, k) => {
    const rx = ((((g.gx + pan.x + W / 2) % W) + W) % W) - W / 2;
    const ry = ((((g.gy + pan.y + H / 2) % H) + H) % H) - H / 2;
    const d = Math.hypot(rx, ry);
    const lens = d > 0.001 ? (R * Math.tanh(d / R)) / d : 1;
    const edge = Math.max(Math.abs(rx) / (W / 2), Math.abs(ry) / (H / 2));
    return {
      k,
      rx,
      ry,
      d,
      px: rx * lens,
      py: ry * lens * 0.96,
      scale: FIELD.MIN_SCALE + FIELD.MAX_EXTRA * Math.exp(-Math.pow(d / FIELD.FALLOFF, 2)),
      fade: Math.max(0, Math.min(1, (1 - edge) / FIELD.EDGE_FADE)),
      match: matches[k],
    };
  });
}

function nearest(layout) {
  let best = -1;
  let bd = Infinity;
  layout.forEach((p) => {
    if (p.match && p.d < bd) {
      bd = p.d;
      best = p.k;
    }
  });
  return best;
}

export function useCastingField(count, matches, { onFocusSettled, startIndex = 0 } = {}) {
  const grid = useMemo(() => gridPositions(count), [count]);
  const reduced = useRef(prefersReducedMotion());
  const start = grid[startIndex] || { gx: 0, gy: 0 };
  const target0 = { x: -start.gx, y: -start.gy };

  const [pan, setPanState] = useState(
    reduced.current ? target0 : { x: target0.x + 300, y: target0.y + 200 }
  );
  const [intro, setIntro] = useState(reduced.current ? 1 : 0);
  const [dragging, setDragging] = useState(false);
  const [stageWidth, setStageWidth] = useState(760);

  const panRef = useRef(pan);
  const introRef = useRef(intro);
  const raf = useRef(0);
  const drag = useRef(null);
  const moved = useRef(false);
  const lastFocus = useRef(-1);
  const observer = useRef(null);
  const matchesRef = useRef(matches);
  matchesRef.current = matches;
  const settledCb = useRef(onFocusSettled);
  settledCb.current = onFocusSettled;

  const setPan = (p) => {
    panRef.current = p;
    setPanState(p);
  };
  const finishIntro = () => {
    if (introRef.current < 1) {
      introRef.current = 1;
      setIntro(1);
    }
  };
  const layoutAt = useCallback((p) => layoutField(grid, p, matchesRef.current), [grid]);

  const tween = useCallback((to, ms, onFrame, done) => {
    cancelAnimationFrame(raf.current);
    if (reduced.current) {
      setPan(to);
      onFrame?.(1);
      done?.();
      return;
    }
    const from = panRef.current;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = easeOut(k);
      setPan({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      onFrame?.(k);
      if (k < 1) raf.current = requestAnimationFrame(step);
      else done?.();
    };
    raf.current = requestAnimationFrame(step);
  }, []);

  /** Glide so creator k sits in the lens, then report them if they are new. */
  const settleOn = useCallback(
    (k, from, ms) => {
      if (k < 0) return;
      finishIntro();
      const p = layoutAt(from)[k];
      tween({ x: from.x - p.rx, y: from.y - p.ry }, ms, null, () => {
        if (lastFocus.current !== k) {
          lastFocus.current = k;
          settledCb.current?.(k);
        }
      });
    },
    [layoutAt, tween]
  );

  useEffect(() => {
    tween(
      target0,
      FIELD.INTRO_MS,
      (k) => {
        introRef.current = k;
        setIntro(k);
      },
      () => {
        lastFocus.current = startIndex;
        settledCb.current?.(startIndex);
      }
    );
    return () => cancelAnimationFrame(raf.current);
     
  }, []);

  const stageRef = useCallback((el) => {
    if (observer.current) {
      observer.current.disconnect();
      observer.current = null;
    }
    if (!el) return;
    const measure = () => setStageWidth(el.offsetWidth);
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      observer.current = new ResizeObserver(measure);
      observer.current.observe(el);
    }
  }, []);

  const small = stageWidth < 560;
  // The field is the page's focal point: on a wide stage the lens opens up so the
  // creators in frame stay the biggest thing on screen.
  const fieldScale = small ? 0.72 : Math.min(1.45, Math.max(1, stageWidth / 1150));

  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    const clamp = (v) => Math.max(-FIELD.MAX_FLING, Math.min(FIELD.MAX_FLING, v));
    const from = {
      x: panRef.current.x + clamp(d.vx * FIELD.FLING),
      y: panRef.current.y + clamp(d.vy * FIELD.FLING),
    };
    // Choose whoever is nearest the flung position, then glide from there to center them.
    settleOn(nearest(layoutAt(from)), from, FIELD.SNAP_MS);
    setTimeout(() => {
      moved.current = false;
    }, 30);
  };

  /** One grid step in a direction, landing on the matching creator nearest that point. */
  const step = (dx, dy) => {
    const from = {
      x: panRef.current.x - dx * FIELD.CELL_W,
      y: panRef.current.y - dy * FIELD.CELL_H,
    };
    settleOn(nearest(layoutAt(from)), from, FIELD.CLICK_MS);
  };

  const handlers = {
    onPointerDown: (e) => {
      if (e.button != null && e.button !== 0) return;
      if (introRef.current < 1) return;
      cancelAnimationFrame(raf.current);
      const now = performance.now();
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        pan: panRef.current,
        lx: e.clientX,
        ly: e.clientY,
        lt: now,
        vx: 0,
        vy: 0,
      };
      moved.current = false;
      setDragging(true);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved.current = true;
      const now = performance.now();
      const dt = now - d.lt;
      if (dt > 0) {
        d.vx = 0.7 * d.vx + 0.3 * ((e.clientX - d.lx) / dt);
        d.vy = 0.7 * d.vy + 0.3 * ((e.clientY - d.ly) / dt);
        d.lx = e.clientX;
        d.ly = e.clientY;
        d.lt = now;
      }
      setPan({ x: d.pan.x + dx / fieldScale, y: d.pan.y + dy / fieldScale });
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onPointerLeave: endDrag,
    onKeyDown: (e) => {
      const move = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[e.key];
      if (!move) return;
      e.preventDefault();
      step(...move);
    },
  };

  const layout = layoutField(grid, pan, matches);
  const found = nearest(layout);
  const focus = found < 0 ? 0 : found;

  return {
    layout,
    focus,
    hasMatch: found >= 0,
    intro,
    dragging,
    small,
    fieldScale,
    stageRef,
    handlers,
    select: (k) => {
      if (!moved.current) settleOn(k, panRef.current, FIELD.CLICK_MS);
    },
    centerOn: (k) => settleOn(k, panRef.current, FIELD.CLICK_MS),
    recenter: () => settleOn(nearest(layoutAt(panRef.current)), panRef.current, 500),
    shuffle: () => {
      const options = layout.filter((p) => p.match && p.k !== focus).map((p) => p.k);
      if (!options.length) return;
      settleOn(options[Math.floor(Math.random() * options.length)], panRef.current, FIELD.SHUFFLE_MS);
    },
  };
}