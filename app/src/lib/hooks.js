import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

export const ThemeContext = createContext({ theme: 'night', toggle: () => {} });
export const useTheme = () => useContext(ThemeContext);

export function useThemeState() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'day');
  // Pass the click event to reveal the new colors in a circle that grows from the button.
  const toggle = useCallback((e) => {
    const root = document.documentElement;
    const next = root.dataset.theme === 'night' ? 'day' : 'night';
    const apply = () => {
      root.dataset.theme = next;
      flushSync(() => setTheme(next));
      try {
        localStorage.setItem('theme', next);
      } catch {
        /* private mode: the choice just will not persist */
      }
    };
    if (!document.startViewTransition || prefersReducedMotion()) return apply();
    const b = e?.currentTarget?.getBoundingClientRect?.();
    const x = b ? b.left + b.width / 2 : innerWidth - 40;
    const y = b ? b.top + b.height / 2 : 32;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('vt-theme');
    const t = document.startViewTransition(apply);
    t.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
    t.finished.finally(() => root.classList.remove('vt-theme'));
  }, []);
  return { theme, toggle };
}

// Tracks the width of an element (for charts that draw to fit).
export function useElementWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Adds "in" to an element once it scrolls into view (and once the first-visit intro has lifted).
export function useInView(ref, threshold = 0.18) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') { setInView(true); return undefined; }
    let seen = false;
    const go = () => !document.documentElement.classList.contains('intro-on') && setInView(true);
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      seen = true;
      go();
      io.disconnect();
    }, { threshold });
    io.observe(el);
    const onIntro = () => seen && setInView(true);
    window.addEventListener('intro-done', onIntro);
    return () => { io.disconnect(); window.removeEventListener('intro-done', onIntro); };
  }, [ref, threshold]);
  return inView;
}

// Counts a number up from zero once "run" turns true. Returns the value to show.
export function useCountUp(end, run, dur = 1400) {
  const [v, setV] = useState(() => (prefersReducedMotion() ? end : 0));
  const raf = useRef(0);
  useEffect(() => {
    if (!run || prefersReducedMotion()) { if (run || prefersReducedMotion()) setV(end); return undefined; }
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      setV(end * (1 - Math.pow(1 - k, 4)));
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [end, run, dur]);
  return v;
}

// Cards that lean toward the pointer, with a soft light where it is.
export function tiltHandlers() {
  if (prefersReducedMotion()) return {};
  return {
    onPointerMove(e) {
      const el = e.currentTarget;
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width;
      const y = (e.clientY - b.top) / b.height;
      el.style.setProperty('--ry', `${(x - 0.5) * 9}deg`);
      el.style.setProperty('--rx', `${(0.5 - y) * 7}deg`);
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
    },
    onPointerLeave(e) {
      e.currentTarget.style.setProperty('--ry', '0deg');
      e.currentTarget.style.setProperty('--rx', '0deg');
    },
  };
}
