import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Motion logic for the project reel, a linear 3D coverflow.
 *
 * `pos` is a float measured in projects (pos = 2 means project 2 is in front). It settles
 * within 0..N-1 and stretches with a rubber band past either end while dragging.
 *
 * `intro` goes 0 to 1 once on mount. Remount with a key to replay it after a filter change.
 */
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const REEL = {
  START_POS: -3.5,
  INTRO_MS: 1500,
  STEP_MS: 620,
  PX_PER_PROJECT: 330,
  MAX_FLING: 3,
  RUBBER: 0.35,
  TILE_W: 220,
  TILE_H: 391,
  STAGE_H: 700,
  ANCHOR_TOP: 300,
};

export function useReel(count) {
  const N = Math.max(1, count);
  const reduced = useRef(prefersReducedMotion());
  const [pos, setPos] = useState(reduced.current ? 0 : REEL.START_POS);
  const [intro, setIntro] = useState(reduced.current ? 1 : 0);
  const [dragging, setDragging] = useState(false);
  const [stageWidth, setStageWidth] = useState(1100);

  const posRef = useRef(pos);
  const introRef = useRef(intro);
  const countRef = useRef(N);
  countRef.current = N;
  const raf = useRef(0);
  const drag = useRef(null);
  const moved = useRef(false);
  const wheelTimer = useRef(0);
  const scrub = useRef(null);
  const observer = useRef(null);

  const setP = (p) => {
    posRef.current = p;
    setPos(p);
  };
  const setI = (v) => {
    introRef.current = v;
    setIntro(v);
  };

  const kx = Math.max(0.5, Math.min(1, stageWidth / 1150));

  const tween = useCallback((to, ms, onFrame) => {
    cancelAnimationFrame(raf.current);
    if (reduced.current) {
      setP(to);
      onFrame?.(1);
      return;
    }
    const from = posRef.current;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      setP(from + (to - from) * easeOut(k));
      onFrame?.(k);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, []);

  const goTo = useCallback(
    (i) => {
      // Moving during the fly-in ends it, so drag and fade logic never sees a stuck intro.
      if (introRef.current < 1) setI(1);
      tween(Math.max(0, Math.min(countRef.current - 1, i)), REEL.STEP_MS);
    },
    [tween]
  );

  useEffect(() => {
    if (!reduced.current) tween(0, REEL.INTRO_MS, (k) => setI(k));
    return () => {
      cancelAnimationFrame(raf.current);
      clearTimeout(wheelTimer.current);
    };
  }, [tween]);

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

  const next = () => goTo(Math.round(posRef.current) + 1);
  const prev = () => goTo(Math.round(posRef.current) - 1);

  /* ---------- drag on the stage ---------- */
  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    const fling = Math.max(
      -REEL.MAX_FLING,
      Math.min(REEL.MAX_FLING, (-d.v * 180) / REEL.PX_PER_PROJECT)
    );
    goTo(Math.round(posRef.current + fling));
    setTimeout(() => {
      moved.current = false;
    }, 30); // the click that follows a drag still sees `moved`
  };

  const stageHandlers = {
    onPointerDown: (e) => {
      if (e.button != null && e.button !== 0) return;
      if (introRef.current < 1) return;
      cancelAnimationFrame(raf.current);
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
      setP(d.pos - dx / (REEL.PX_PER_PROJECT * kx));
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onPointerLeave: endDrag,
    onWheel: (e) => {
      // Horizontal only, so vertical page scroll is never taken over.
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || introRef.current < 1) return;
      cancelAnimationFrame(raf.current);
      setP(Math.max(-0.6, Math.min(countRef.current - 0.4, posRef.current + e.deltaX / 320)));
      clearTimeout(wheelTimer.current);
      wheelTimer.current = setTimeout(() => goTo(Math.round(posRef.current)), 140);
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

  /* ---------- timeline scrubbing ---------- */
  const scrubTo = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.max(0, Math.min(0.9999, (e.clientX - r.left) / r.width));
    cancelAnimationFrame(raf.current);
    if (introRef.current < 1) setI(1);
    setP(Math.max(0, Math.min(countRef.current - 1, f * countRef.current - 0.5)));
  };
  const endScrub = () => {
    if (!scrub.current) return;
    scrub.current = null;
    goTo(Math.round(posRef.current));
  };
  const scrubHandlers = {
    onPointerDown: (e) => {
      // Touch swipes scroll the strip. Tapping a segment still selects it.
      if (e.pointerType === 'touch' || (e.button != null && e.button !== 0)) return;
      scrub.current = { x: e.clientX };
      scrubTo(e);
    },
    onPointerMove: (e) => {
      if (scrub.current) scrubTo(e);
    },
    onPointerUp: endScrub,
    onPointerLeave: endScrub,
  };

  const displayPos =
    pos < 0
      ? pos * (intro >= 1 ? REEL.RUBBER : 1)
      : pos > N - 1
        ? N - 1 + (pos - (N - 1)) * REEL.RUBBER
        : pos;
  const active = Math.max(0, Math.min(N - 1, Math.round(pos)));

  return {
    pos: displayPos,
    active,
    intro,
    dragging,
    stageWidth,
    kx,
    reducedMotion: reduced.current,
    stageRef,
    stageHandlers,
    scrubHandlers,
    next,
    prev,
    goTo,
    wasDragged: () => moved.current,
    select: (i) => {
      if (!moved.current) goTo(i);
    },
  };
}

/** Where project i sits in the reel. Pure math. Returns null when it is out of range. */
export function projectStack(i, { pos, intro, kx, small }) {
  const d = i - pos;
  const ad = Math.abs(d);
  const sg = d < 0 ? -1 : 1;
  if (ad > 3.4) return null;
  const x = sg * (ad <= 1 ? ad * 400 : 400 + (ad - 1) * 215) * kx;
  const rot = -sg * Math.min(ad, 1) * 42;
  const sc = (1 - Math.min(ad, 3) * 0.13) * (small ? 0.72 : 1);
  const y = Math.min(ad, 3) * 14;
  // The stagger is capped so projects far down the list are fully visible after the fly-in.
  const appear = intro >= 1 ? 1 : Math.max(0, Math.min(1, intro * 2.2 - Math.min(i, 6) * 0.18));
  const opacity = (ad > 2.6 ? Math.max(0, (3.4 - ad) / 0.8) : 1) * appear;
  const fanRaw = Math.max(0, 1 - ad * 1.4);
  const fan = 1 - Math.pow(1 - fanRaw, 2);
  return {
    ad,
    fan,
    opacity,
    center: ad < 0.5,
    clickable: ad < 2.6,
    zIndex: 100 - Math.round(ad * 10),
    transform: `translate(${x.toFixed(1)}px, ${(y + (1 - appear) * 60).toFixed(1)}px) perspective(1300px) rotateY(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`,
  };
}

/** Transform for take j (0 = front, 1 = left back, 2 = right back) in a stack with fan 0..1. */
export function takeTransform(j, fan, small = false) {
  if (j === 0) {
    return {
      transform: `translate(0px, ${(-fan * 10).toFixed(1)}px)`,
      zIndex: 3,
      dim: 0,
      shadow: 'var(--reel-shadow-front)',
    };
  }
  const side = j === 1 ? -1 : 1;
  const spread = small ? 96 : 168;
  const dx = side * (12 + fan * spread);
  const dy = 8 - fan * 2;
  const r = side * (3 + fan * 7);
  const s = 0.93 - fan * 0.03;
  return {
    transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(3)})`,
    zIndex: j === 1 ? 2 : 1,
    dim: 0.45 - fan * 0.35,
    shadow: 'var(--reel-shadow-back)',
  };
}
