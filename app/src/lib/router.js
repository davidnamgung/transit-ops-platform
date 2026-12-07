import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

// A tiny hash router: "#/lines/Red?metric=gaps" becomes segs ['lines','Red'] and params {metric:'gaps'}.
// Hash routing means the site works on any static host without server settings, and
// every view has a link you can share.

const readHash = () => window.location.hash.replace(/^#/, '') || '/';
const pageOf = (h) => h.split('?')[0].split('/').filter(Boolean)[0] || '';

// One store for the whole app, so a page change is one update. When the page itself changes (not just
// its query string, which arrow keys and filters change), the update runs inside a view transition:
// the old page fades out and the new one rises in. Browsers without the API just swap instantly.
let current = readHash();
const listeners = new Set();
const getHash = () => current;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
window.addEventListener('hashchange', () => {
  const next = readHash();
  if (next === current) return;
  const pageChanged = pageOf(next) !== pageOf(current);
  const apply = () => {
    current = next;
    listeners.forEach((l) => l());
  };
  if (!pageChanged || !document.startViewTransition || reduced() || document.hidden) return apply();
  const root = document.documentElement;
  root.classList.add('vt-route');
  const t = document.startViewTransition(() => flushSync(apply));
  t.finished.finally(() => root.classList.remove('vt-route'));
});
const subscribe = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export function parseHash(hash) {
  const [path, query = ''] = hash.split('?');
  const segs = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { segs, params: new URLSearchParams(query) };
}

export function href(segs = [], params = {}) {
  const entries = Object.entries(params).filter(([, v]) => v != null && v !== '');
  const q = new URLSearchParams(entries).toString();
  return '#/' + segs.map(encodeURIComponent).join('/') + (q ? `?${q}` : '');
}

export function navigate(segs, params, { replace = false } = {}) {
  const h = href(segs, params);
  if (replace) {
    history.replaceState(null, '', h);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = h.slice(1);
  }
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, getHash, () => '/');
  return useMemo(() => parseHash(hash), [hash]);
}

// Read and update the query-string state of the current page without adding history entries.
export function useQueryState() {
  const { segs, params } = useRoute();
  const update = useCallback(
    (changes) => {
      const now = parseHash(readHash());
      const next = Object.fromEntries(now.params.entries());
      for (const [k, v] of Object.entries(changes)) {
        if (v == null || v === '') delete next[k];
        else next[k] = v;
      }
      navigate(now.segs, next, { replace: true });
    },
    [],
  );
  return [params, update, segs];
}
