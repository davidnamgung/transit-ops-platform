import { useEffect, useRef } from 'react';
import { LINE_BY_ID } from '../lib/constants.js';
import { fmtMonth } from '../lib/format.js';
import { prefersReducedMotion, useInView } from '../lib/hooks.js';
import { tip } from './Tooltip.jsx';
import { dayTip } from './DayTip.jsx';

// "The year as a city": every line-day is a block in an oblique 3D projection drawn on a canvas.
// Height is the share of long gaps between trains, color is the kind of day, and a missing day is a hole.
// A day with a row but no gap measure is drawn as an outline at ground level, so it never reads as zero.
// The flat one-cell-per-day chart below it shows the same data and is the accessible equivalent.

const KIND_VAR = { planned_closure: '--t-closure', disruption: '--t-disruption', schedule_matching_gap: '--t-gap' };
const BASE_W = 1240; // the drawing is laid out at this width and scaled down to fit narrower screens
const MIN_W = 900;
const BASE_H = 640;

const shade = (hex, k) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const f = (v) => Math.round(Math.min(255, v * k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

export default function City({ model, theme, pins = [], onSelect }) {
  const wrapRef = useRef(null);
  const cvRef = useRef(null);
  const api = useRef(null);
  const inView = useInView(wrapRef, 0.25);
  const inViewRef = useRef(inView);
  inViewRef.current = inView;
  const played = useRef(false); // once the wave has played, redraws (theme, resize) show the city settled

  useEffect(() => {
    const cv = cvRef.current;
    const ctx = cv.getContext('2d');
    const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const still = prefersReducedMotion();
    const lineColor = model.routes.map((id) => css(`--line-${LINE_BY_ID[id].css}`));
    const kindColor = Object.fromEntries(Object.entries(KIND_VAR).map(([k, v]) => [k, css(v)]));
    const text = css('--text');
    const muted = css('--muted');
    const faint = css('--faint');
    const panel = css('--surface');
    const N = model.nDays;
    const R = model.routes.length;

    const bars = [];
    model.routes.forEach((id, r) => {
      model.byLine.get(id).forEach((row, d) => {
        if (row) bars.push({ d, r, id, g: row.pct_headways_over_1_5x, k: row.type, box: null });
      });
    });

    let W = 0, H = 0, LW = BASE_W, s = 1;
    let view = { ay: 0.5, by: 34 };
    let target = { ...view };
    let t0 = performance.now();
    let started = still || played.current;
    let done = started;
    let running = false;
    let raf = 0;

    const size = () => {
      const dpr = window.devicePixelRatio || 1;
      W = cv.clientWidth;
      LW = Math.max(W, MIN_W);
      s = W / LW;
      H = Math.round(BASE_H * Math.min(1, s * 1.15));
      cv.style.height = `${H}px`;
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    };

    const geom = () => {
      const ax = (Math.min(LW, BASE_W * 1.25) - 380) / N;
      const O = { x: 330, y: 150 };
      return (d, r, h) => [O.x + d * ax + r * -30, O.y + d * view.ay + r * view.by - h];
    };

    const draw = (now) => {
      const P = geom();
      ctx.clearRect(0, 0, LW, H / s);
      ctx.beginPath();
      [[0, 0], [N, 0], [N, R], [0, R]].forEach(([d, r], i) => { const [x, y] = P(d, r, 0); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.closePath();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = shade(panel, 1.25);
      ctx.fill();
      ctx.globalAlpha = 1;
      const T = started ? (now - t0) / 1000 : 0;
      bars.sort((a, b) => (a.d * view.ay + a.r * view.by) - (b.d * view.ay + b.r * view.by));
      for (const b of bars) {
        b.box = null;
        const k = done ? 1 : Math.max(0, Math.min(1, (T - (b.d / N) * 1.3 - b.r * 0.05) / 0.7));
        if (!k) continue;
        const ease = 1 - Math.pow(1 - k, 3);
        const measured = b.g != null;
        const h = measured ? (2 + b.g * 0.95) * ease : 0;
        const kind = kindColor[b.k];
        const base = kind || lineColor[b.r];
        const w = 0.78, dep = 0.72, d = b.d, r = b.r + 0.14;
        const q = [P(d, r, h), P(d + w, r, h), P(d + w, r + dep, h), P(d, r + dep, h)];
        const f1 = P(d, r + dep, 0), f2 = P(d + w, r + dep, 0), s1 = P(d + w, r, 0);
        b.box = [Math.min(q[3][0], q[0][0]) - 0.5, q[0][1] - 1, Math.max(q[1][0], s1[0]) + 0.5, f2[1] + 1];
        if (!measured) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = base;
          ctx.lineWidth = 1;
          ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.stroke();
          continue;
        }
        ctx.globalAlpha = kind ? 1 : 0.55;
        ctx.fillStyle = shade(base, 0.62); ctx.beginPath(); ctx.moveTo(...q[3]); ctx.lineTo(...q[2]); ctx.lineTo(...f2); ctx.lineTo(...f1); ctx.fill();
        ctx.fillStyle = shade(base, 0.8); ctx.beginPath(); ctx.moveTo(...q[1]); ctx.lineTo(...q[2]); ctx.lineTo(...f2); ctx.lineTo(...s1); ctx.fill();
        ctx.fillStyle = kind ? shade(base, 1.12) : base; ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Line labels go on last, each on its own pill, so no block can hide one.
      ctx.font = '600 12.5px "Archivo Variable", Archivo, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      model.routes.forEach((id, r) => {
        const name = LINE_BY_ID[id].name;
        const [x0, y] = P(0, r + 0.5, 0);
        const x = x0 - 12;
        const tw = ctx.measureText(name).width;
        ctx.fillStyle = panel; ctx.globalAlpha = 0.86;
        ctx.beginPath(); ctx.roundRect(x - tw - 30, y - 10, tw + 38, 20, 10); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = lineColor[r]; ctx.beginPath(); ctx.arc(x - 6, y, 4.5, 0, 7); ctx.fill();
        ctx.fillStyle = muted; ctx.fillText(name, x - 17, y + 0.5);
      });
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'center'; ctx.font = '500 11.5px "Archivo Variable", Archivo, sans-serif'; ctx.fillStyle = faint;
      model.calendar.forEach((dd, i) => {
        if (dd.getUTCDate() !== 1) return;
        const [x, y] = P(i, R + 0.4, 0);
        ctx.fillText(fmtMonth(dd), x, y + 12);
      });

      // Pinned call-outs, each on the tallest block of its event.
      const a = done ? 1 : Math.min(1, T / 2.5);
      for (const p of pins) {
        const [x, y] = P(p.d + 0.4, p.r + 0.5, 2 + (p.g ?? 0) * 0.95);
        const ty = Math.min(y - 30, 46);
        ctx.strokeStyle = text; ctx.globalAlpha = 0.7 * a; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, ty + 6); ctx.stroke();
        ctx.globalAlpha = a; ctx.textAlign = p.flip ? 'right' : 'left';
        const tx = p.flip ? x - 6 : x + 6;
        ctx.fillStyle = text; ctx.font = '700 12.5px "Archivo Variable", Archivo, sans-serif'; ctx.fillText(p.label, tx, ty);
        ctx.fillStyle = muted; ctx.font = '500 12px "Archivo Variable", Archivo, sans-serif'; ctx.fillText(p.sub, tx, ty + 15);
        ctx.globalAlpha = 1;
      }
      if (!done && T > 1.3 + R * 0.05 + 0.8) { done = true; played.current = true; }
    };

    const loop = (now) => {
      view.ay += (target.ay - view.ay) * 0.08;
      view.by += (target.by - view.by) * 0.08;
      draw(now);
      if ((started && !done) || Math.abs(target.ay - view.ay) + Math.abs(target.by - view.by) > 0.01) raf = requestAnimationFrame(loop);
      else running = false;
    };
    const kick = () => { if (!running) { running = true; raf = requestAnimationFrame(loop); } };

    const hit = (e) => {
      const b = cv.getBoundingClientRect();
      const x = (e.clientX - b.left) / s, y = (e.clientY - b.top) / s;
      for (let i = bars.length - 1; i >= 0; i--) {
        const bb = bars[i].box;
        if (bb && x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3]) return bars[i];
      }
      return null;
    };

    size();
    draw(performance.now());
    const ro = new ResizeObserver(() => { size(); draw(performance.now()); });
    ro.observe(cv);
    api.current = {
      start() { if (started) return; started = true; t0 = performance.now(); kick(); },
      move(e) {
        if (!still) {
          const b = cv.getBoundingClientRect();
          const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
          target = { ay: 0.5 + x * 0.3, by: 34 - y * 8 };
          kick();
        }
        const h = done ? hit(e) : null;
        cv.style.cursor = h ? 'pointer' : 'default';
        if (h) tip.show(e, dayTip(model, h.id, h.d));
        else tip.hide();
      },
      click(e) { const h = done ? hit(e) : null; if (h && onSelect) onSelect(h.d, h.id); },
    };
    if (inViewRef.current) api.current.start();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); tip.hide(); };
  }, [model, theme, pins, onSelect]);

  useEffect(() => { if (inView) api.current?.start(); }, [inView]);

  return (
    <div ref={wrapRef} className="city-wrap" onPointerMove={(e) => api.current?.move(e)} onPointerLeave={() => tip.hide()} onClick={(e) => api.current?.click(e)}>
      <canvas
        ref={cvRef}
        className="city-canvas"
        role="img"
        aria-label={`A 3D view of every line-day: ${model.routes.length} lines across ${model.nDays} days, block height is the share of long gaps between trains and color is the kind of day. The flat chart below shows the same data.`}
      />
    </div>
  );
}
