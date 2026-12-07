import { useEffect, useRef, useState } from 'react';
import { useData } from '../lib/data.js';
import { prefersReducedMotion } from '../lib/hooks.js';
import { FACTS } from '../lib/facts.js';

// The first-visit intro: the Headway mark draws in, the wordmark resolves, and a thin line fills while the
// year's data loads. It stays at least MIN ms and at most MAX ms, lifts away, and never shows again.
// It is decoration only: hidden from screen readers, it never takes focus, and any click or key skips it.

const KEY = 'headway.intro.seen.v1';
const MIN = 2200;
const MAX = 3200;
const LIFT = 650;

function shouldShow() {
  if (prefersReducedMotion()) return false;
  if (/^#\/print/.test(window.location.hash)) return false;
  if (typeof matchMedia === 'function' && matchMedia('print').matches) return false;
  try {
    return !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export default function Intro() {
  const [phase, setPhase] = useState(() => (shouldShow() ? 'on' : 'off'));
  const data = useData();
  const t0 = useRef(performance.now());
  const loaded = data.status !== 'loading';

  // Pause page entrances underneath while the overlay is up.
  useEffect(() => {
    const root = document.documentElement;
    if (phase === 'on') root.classList.add('intro-on');
    if (phase !== 'on') {
      root.classList.remove('intro-on');
      window.dispatchEvent(new Event('intro-done'));
    }
    if (phase === 'lift') {
      try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ }
      const id = setTimeout(() => setPhase('off'), LIFT);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [phase]);

  // Lift once the data is in (no sooner than MIN), or at MAX whatever happens.
  useEffect(() => {
    if (phase !== 'on') return undefined;
    const elapsed = performance.now() - t0.current;
    const wait = loaded ? Math.max(0, MIN - elapsed) : Math.max(0, MAX - elapsed);
    const id = setTimeout(() => setPhase('lift'), wait);
    return () => clearTimeout(id);
  }, [loaded, phase]);

  // Any key or click skips it.
  useEffect(() => {
    if (phase !== 'on') return undefined;
    const skip = () => setPhase('lift');
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [phase]);

  if (phase === 'off') return null;
  const range = data.status === 'ready'
    ? `${data.model.start.getUTCFullYear()}–${data.model.end.getUTCFullYear()}`
    : `${FACTS.window.start.slice(0, 4)}–${FACTS.window.end.slice(0, 4)}`;
  return (
    <div className={`intro${phase === 'lift' ? ' lift' : ''}${loaded ? ' loaded' : ''}`} aria-hidden="true" onClick={() => setPhase('lift')}>
      <div className="intro-in">
        <span className="intro-mark"><i /><i /><i /></span>
        <div className="intro-word">HEADWAY</div>
        <div className="intro-sub">A YEAR OF BOSTON SUBWAY SERVICE · {range}</div>
        <div className="intro-bar"><i /></div>
      </div>
    </div>
  );
}
