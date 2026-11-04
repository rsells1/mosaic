import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage, invoke } from '@/lib/api';
import { formatDuration } from '@/lib/format';

export const AUDITION = { CHAR_MS: 42, HOLD_MS: 1400, MAX_CHARS: 120 };
const ENERGY_SPEED = { calm: 1.35, natural: 1, hype: 0.7 };

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * The audition. `typeOut` runs the karaoke caption silently, so landing on a creator costs
 * nothing. `speak` asks fal for that creator's voice saying the line and drives the caption
 * from the audio's position. Spoken takes are remembered, so replays are free.
 */
export function useAudition(initialLine = '') {
  const [line, setLineState] = useState(initialLine);
  const [chars, setChars] = useState(initialLine.length);
  const [playing, setPlaying] = useState(false);
  const [activeId, setActiveId] = useState('');
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const lineRef = useRef(line);
  const timer = useRef(0);
  const hold = useRef(0);
  const audio = useRef(null);
  const pending = useRef(null);
  const token = useRef(0);
  const voices = useRef(new Map());

  const stop = useCallback(() => {
    token.current += 1;
    clearInterval(timer.current);
    clearTimeout(hold.current);
    if (audio.current) {
      audio.current.onended = null;
      audio.current.onerror = null;
      audio.current.pause();
      audio.current = null;
    }
    pending.current?.(false);
    pending.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const typeOut = useCallback(
    (id, energy = 'natural') => {
      stop();
      setBusyId('');
      setError('');
      setActiveId(id);
      const len = lineRef.current.length;
      if (prefersReducedMotion() || len === 0) {
        setChars(len);
        setPlaying(false);
        return;
      }
      let c = 0;
      setChars(0);
      setPlaying(true);
      timer.current = setInterval(() => {
        c += 1;
        if (c >= len) {
          clearInterval(timer.current);
          setChars(len);
          hold.current = setTimeout(() => setPlaying(false), AUDITION.HOLD_MS);
        } else {
          setChars(c);
        }
      }, AUDITION.CHAR_MS * (ENERGY_SPEED[energy] || 1));
    },
    [stop]
  );

  /** Resolves true when the take finished, false if it failed or something else took over. */
  const speak = useCallback(
    async (id, energy = 'natural') => {
      stop();
      const mine = token.current;
      const text = lineRef.current.trim();
      setError('');
      if (!text) {
        setError('Give them a line first.');
        return false;
      }

      setPlaying(false);
      setBusyId(id);
      const key = `${id}|${energy}|${text}`;
      let url = voices.current.get(key);
      if (!url) {
        try {
          const result = await invoke('previewCreatorVoice', { creator_id: id, text, energy });
          url = result?.url;
          if (!url) throw new Error('');
          voices.current.set(key, url);
        } catch (err) {
          if (mine === token.current) {
            setBusyId('');
            setError(errorMessage(err, 'That voice did not come back. Try again.'));
          }
          return false;
        }
      }
      if (mine !== token.current) return false;

      setBusyId('');
      setActiveId(id);
      setChars(0);
      setPlaying(true);

      return new Promise((resolve) => {
        pending.current = resolve;
        const clip = new Audio(url);
        audio.current = clip;
        const len = lineRef.current.length;
        const finish = (ok) => {
          clearInterval(timer.current);
          setChars(len);
          pending.current = null;
          audio.current = null;
          hold.current = setTimeout(() => {
            setPlaying(false);
            resolve(ok);
          }, 500);
        };
        timer.current = setInterval(() => {
          if (clip.duration > 0) setChars(Math.round((clip.currentTime / clip.duration) * len));
        }, 50);
        clip.onended = () => finish(true);
        clip.onerror = () => {
          setError('That voice would not play. Try again.');
          finish(false);
        };
        clip.play().catch(() => {
          setError('Your browser blocked the sound. Press play again.');
          finish(false);
        });
      });
    },
    [stop]
  );

  const setLine = (value) => {
    stop();
    const next = value.slice(0, AUDITION.MAX_CHARS);
    lineRef.current = next;
    setLineState(next);
    setChars(next.length);
    setPlaying(false);
    setBusyId('');
    setError('');
  };

  /** Caption parts for a creator's tile. The newest word carries the coral highlight. */
  const captionFor = (id) => {
    const shown = playing && activeId === id ? line.slice(0, chars) : line;
    const words = shown.trim().split(/\s+/).filter(Boolean);
    return {
      pre: words.slice(0, -1).join(' '),
      hl: words.length ? words[words.length - 1] : '…',
    };
  };

  return {
    line,
    setLine,
    typeOut,
    speak,
    stop,
    captionFor,
    playing,
    activeId,
    busyId,
    error,
    duration: formatDuration(Math.max(3, Math.round(line.length / 13))),
    charsLeft: AUDITION.MAX_CHARS - line.length,
  };
}
