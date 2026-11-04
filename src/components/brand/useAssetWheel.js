import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * All the motion logic for the spinning asset wheel.
 *
 * `pos` is a float position measured in ITEMS (pos = 3 means item 3 is in front).
 * It is unbounded (can go negative or past N) so spinning wraps smoothly;
 * `active` is pos rounded and wrapped into 0..N-1.
 *
 * `intro` drives the "pulling in" load animation: it counts from 0 up past N while
 * cards pop onto the wheel one by one, then settles at INTRO_DONE.
 *
 * The intro plays on mount. Remount with a new key to replay it for a new set of assets.
 */
export const INTRO_DONE = 999;

// A kit can hold far more assets than fit around the wheel, so only this many
// sit on the orbit at once. The rest wait out of sight and rotate in as it spins.
const MAX_SLOTS = 16;
const slotsFor = (count) => Math.min(Math.max(1, count), MAX_SLOTS);

const easeOut = (k) => 1 - Math.pow(1 - k, 3);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function useAssetWheel(
  count,
  {
    autoSpinMs = 2800,
    introMs = 1900,
    introFrom = -5, // wheel starts this many items back and spins into place
    stepMs = 560, // duration of a snap / next / prev
    flingFactor = 260, // how far a fast drag carries
    maxFling = 4, // max extra items a fling can add
    paused = false, // e.g. true while the grid view is showing
  } = {}
) {
  const reduced = useRef(prefersReducedMotion());
  const [pos, setPos] = useState(reduced.current ? 0 : introFrom);
  const [intro, setIntro] = useState(reduced.current ? INTRO_DONE : 0);
  const [dragging, setDragging] = useState(false);
  const [auto, setAuto] = useState(!reduced.current);
  const [stageWidth, setStageWidth] = useState(820);

  const posRef = useRef(pos);
  const introRef = useRef(intro);
  const raf = useRef(0);
  const busy = useRef(false);
  const drag = useRef(null);
  const moved = useRef(false);
  const hover = useRef(false);
  const observer = useRef(null);

  const setPosBoth = (p) => {
    posRef.current = p;
    setPos(p);
  };
  const setIntroBoth = (v) => {
    introRef.current = v;
    setIntro(v);
  };

  const N = Math.max(1, count);
  const radius = Math.max(130, Math.min(360, stageWidth * 0.33));
  const pxPerItem = Math.max(60, ((2 * Math.PI * radius) / slotsFor(N)) * 0.9);
  const active = ((Math.round(pos) % N) + N) % N;

  /* ---------- animation primitives ---------- */
  const goTo = useCallback(
    (target) => {
      cancelAnimationFrame(raf.current);
      if (reduced.current) {
        busy.current = false;
        setPosBoth(target);
        return;
      }
      const from = posRef.current;
      const t0 = performance.now();
      busy.current = true;
      const step = (t) => {
        const k = Math.min(1, (t - t0) / stepMs);
        setPosBoth(from + (target - from) * easeOut(k));
        if (k < 1) raf.current = requestAnimationFrame(step);
        else busy.current = false;
      };
      raf.current = requestAnimationFrame(step);
    },
    [stepMs]
  );

  const playIntro = useCallback(() => {
    cancelAnimationFrame(raf.current);
    if (reduced.current) {
      busy.current = false;
      setIntroBoth(INTRO_DONE);
      setPosBoth(0);
      return;
    }
    const t0 = performance.now();
    busy.current = true;
    setIntroBoth(0);
    const step = (t) => {
      const k = Math.min(1, (t - t0) / introMs);
      if (k < 1) {
        setIntroBoth(k * (N + 1.5));
        setPosBoth(introFrom * (1 - easeOut(k)));
        raf.current = requestAnimationFrame(step);
      } else {
        busy.current = false;
        setIntroBoth(INTRO_DONE);
        setPosBoth(0);
      }
    };
    raf.current = requestAnimationFrame(step);
  }, [N, introMs, introFrom]);

  const nearest = useCallback(
    (i) => {
      const p = posRef.current;
      let d = (((i - p) % N) + N) % N;
      if (d > N / 2) d -= N;
      return Math.round(p + d);
    },
    [N]
  );

  const next = () => goTo(Math.round(posRef.current) + 1);
  const prev = () => goTo(Math.round(posRef.current) - 1);
  const select = (i) => {
    if (!moved.current) goTo(nearest(i));
  };
  const jumpTo = (i) => {
    cancelAnimationFrame(raf.current);
    busy.current = false;
    setPosBoth(i);
  };

  /* ---------- lifecycle ---------- */
  useEffect(() => {
    playIntro();
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Callback ref: measures the stage whenever it mounts (e.g. switching back from grid view)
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

  useEffect(() => {
    const iv = setInterval(() => {
      if (
        auto &&
        !paused &&
        !drag.current &&
        !hover.current &&
        !busy.current &&
        introRef.current >= INTRO_DONE
      ) {
        goTo(Math.round(posRef.current) + 1);
      }
    }, autoSpinMs);
    return () => clearInterval(iv);
  }, [auto, paused, autoSpinMs, goTo]);

  /* ---------- pointer (drag to spin) ---------- */
  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    const fling = Math.max(-maxFling, Math.min(maxFling, (-d.v * flingFactor) / pxPerItem));
    goTo(Math.round(posRef.current + fling));
    setTimeout(() => {
      moved.current = false;
    }, 30); // let the card's click see `moved`
  };

  const stageHandlers = {
    onPointerDown: (e) => {
      if (e.button != null && e.button !== 0) return;
      if (introRef.current < INTRO_DONE) return;
      cancelAnimationFrame(raf.current);
      busy.current = false;
      const now = performance.now();
      drag.current = { x: e.clientX, pos: posRef.current, lastX: e.clientX, lastT: now, v: 0 };
      moved.current = false;
      setDragging(true);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      if (Math.abs(dx) > 5) moved.current = true;
      const now = performance.now();
      const dt = now - d.lastT;
      if (dt > 0) {
        d.v = 0.7 * d.v + 0.3 * ((e.clientX - d.lastX) / dt);
        d.lastX = e.clientX;
        d.lastT = now;
      }
      setPosBoth(d.pos - dx / pxPerItem);
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onPointerEnter: () => {
      hover.current = true;
    },
    onPointerLeave: () => {
      hover.current = false;
      endDrag();
    },
    onKeyDown: (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      }
    },
  };

  return {
    pos,
    intro,
    active,
    radius,
    dragging,
    auto,
    stageWidth,
    introDone: intro >= INTRO_DONE,
    stageRef,
    stageHandlers,
    setAuto,
    next,
    prev,
    select,
    jumpTo,
    goTo,
  };
}

/**
 * Projects item i onto the wheel. Pure math, no React.
 * Returns CSS transform, z-index, opacity and helpers for the orbit ticks.
 *
 * Geometry (px, relative to the stage's center line `CY`):
 *  - items ride an ellipse with horizontal radius `radius` and vertical radius ERY,
 *    centered ECY below CY; the front is the bottom of the ellipse.
 *  - each card's bottom edge sits on the ellipse; cards shrink toward the back.
 */
export const WHEEL = { CY: 290, ECY: 60, ERY: 92, CARD_W: 210, CARD_H: 280 };

export function projectItem(i, { pos, count, radius, intro, small }) {
  const N = Math.max(1, count);
  const slots = slotsFor(N);
  let d = (((i - pos) % N) + N) % N;
  if (d > N / 2) d -= N;
  const onWheel = N <= MAX_SLOTS || Math.abs(d) < slots / 2;
  const ang = (d * 2 * Math.PI) / slots;
  const z = Math.cos(ang);
  const x = Math.sin(ang) * radius;
  const depth = (z + 1) / 2; // 1 = front, 0 = back

  let appear = Math.max(0, Math.min(1, intro - Math.min(i, slots)));
  appear = easeOut(appear);

  const cardScale = small ? 0.7 : 1;
  const scale = (0.48 + 0.52 * depth) * cardScale * (0.35 + 0.65 * appear);
  const bottom = WHEEL.ECY + z * WHEEL.ERY;
  const y = bottom - (WHEEL.CARD_H / 2) * scale - (1 - appear) * 80;
  const tilt = -Math.sin(ang) * 26;

  return {
    onWheel,
    depth,
    x,
    z,
    transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) perspective(900px) rotateY(${tilt.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
    zIndex: Math.round(depth * 1000) + 1,
    opacity: (0.16 + 0.84 * Math.pow(depth, 1.6)) * appear,
    clickable: depth > 0.35,
    tickTop: WHEEL.CY + WHEEL.ECY + z * WHEEL.ERY,
  };
}
