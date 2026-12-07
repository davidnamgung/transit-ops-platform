import { useCallback, useEffect, useMemo, useRef } from 'react';
import { LINE_BY_ID } from '../lib/constants.js';
import { FACTS } from '../lib/facts.js';
import { fmtDayShort, n0, n1, pct0, pct1, times } from '../lib/format.js';
import { prefersReducedMotion, tiltHandlers, useCountUp, useInView, useTheme } from '../lib/hooks.js';
import { href, navigate } from '../lib/router.js';
import { overviewFacts } from '../lib/overview.js';
import { countsByLine, hourlyCurves, rhythmFacts, weatherBars } from '../lib/story.js';
import { Bullet } from '../components/Bullet.jsx';
import Barcode from '../components/Barcode.jsx';
import City from '../components/City.jsx';

// The Overview: a hero with the headline number, the year as a 3D city and as a flat barcode, four key
// figures, the story in seven stops, and the pipeline board. Every number is computed from the data or
// comes from the recorded pipeline numbers in facts.js.

const KINDS = [
  { id: 'planned_closure', label: 'Planned closure', css: 'closure' },
  { id: 'disruption', label: 'Disruption', css: 'disruption' },
  { id: 'schedule_matching_gap', label: 'Schedule gap', css: 'gap' },
];
const KIND_PLURAL = { planned_closure: 'planned closures', disruption: 'disruptions', schedule_matching_gap: 'schedule gaps' };
const WEATHER = [
  { id: 'dry', label: 'Dry' },
  { id: 'rain', label: 'Rain' },
  { id: 'heavy_rain', label: 'Heavy rain' },
  { id: 'snow', label: 'Snow' },
];
const STOP_COLORS = ['red', 'orange', 'blue', 'green', 'green', 'mattapan', 'mattapan'];
const wholeMillions = (v) => Math.floor(v / 1e6);
const withYear = (d) => `${fmtDayShort(d)}, ${d.getUTCFullYear()}`;

// "Aug 20–30" or "Aug 28–Sep 3".
function shortRange(a, b) {
  const x = fmtDayShort(a);
  const y = fmtDayShort(b);
  return x.split(' ')[0] === y.split(' ')[0] ? `${x}–${y.split(' ')[1]}` : `${x}–${y}`;
}

function scrollToStop(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  el.classList.remove('pulse');
  void el.offsetWidth; // restart the animation if it already ran
  el.classList.add('pulse');
  el.addEventListener('animationend', () => el.classList.remove('pulse'), { once: true });
}

// A number that counts up once it is on screen.
function Count({ value, format, run }) {
  const v = useCountUp(value ?? 0, run && value != null);
  return value == null ? format(null) : format(v);
}

function Tilt({ className = '', children, ...rest }) {
  return (
    <div className={`glass tilt ${className}`} {...tiltHandlers()} {...rest}>
      <span className="shine" aria-hidden="true" />
      {children}
    </div>
  );
}

// Fades and lifts a block in when it scrolls into view.
function Reveal({ as: Tag = 'section', className = '', delay, children, ...rest }) {
  const ref = useRef(null);
  const inView = useInView(ref);
  return (
    <Tag ref={ref} className={`rv${inView ? ' in' : ''} ${className}`} style={delay ? { '--d': delay } : undefined} {...rest}>
      {typeof children === 'function' ? children(inView) : children}
    </Tag>
  );
}

// The closure line: the closed line's service level against the average of every other line.
function closureLines(model, closure) {
  const hero = closure.series.find((s) => s.hero)?.points || [];
  const others = [];
  for (let i = closure.a; i <= closure.b; i++) {
    const vals = model.routes
      .filter((id) => id !== closure.ep.route_id)
      .map((id) => model.byLine.get(id)[i]?.volume_vs_typical)
      .filter((v) => v != null);
    if (vals.length) others.push({ x: i, y: vals.reduce((s, v) => s + v, 0) / vals.length });
  }
  return { hero, others };
}

function ClosureChart({ model, closure, lines, w, h, mini = false, label }) {
  const pad = mini ? { l: 2, r: 2, t: 4, b: 4 } : { l: 36, r: 82, t: 26, b: 26 };
  const n = closure.b - closure.a;
  const X = (i) => pad.l + ((i - closure.a) / n) * (w - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - Math.min(v, 1.2) / 1.2) * (h - pad.t - pad.b);
  // Missing days break the line instead of being bridged.
  const path = (pts) => pts.map((p, k) => `${k && pts[k - 1].x === p.x - 1 ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const { ep } = closure;
  const avg = ep.avg_volume_vs_typical;
  const name = LINE_BY_ID[ep.route_id].name;
  const lastH = lines.hero[lines.hero.length - 1];
  const lastO = lines.others[lines.others.length - 1];
  let yo = lastO ? Y(lastO.y) : 0;
  let yr = lastH ? Y(lastH.y) : 0;
  if (Math.abs(yo - yr) < 16) { const m = (yo + yr) / 2; yo = m - 9; yr = m + 9; }
  const ticks = [];
  for (let i = closure.a; i <= closure.b; i += 7) ticks.push(i);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" className="cc" role={mini ? undefined : 'img'} aria-hidden={mini ? 'true' : undefined} aria-label={label}>
      <rect x={X(ep.startIdx)} y={pad.t} width={X(ep.endIdx) - X(ep.startIdx)} height={h - pad.t - pad.b} rx="4" className={mini ? 'cc-band in-static' : 'cc-band'} />
      {!mini && [0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={w - pad.r} y1={Y(v)} y2={Y(v)} className="grid-line" />
          <text x={pad.l - 8} y={Y(v) + 4} textAnchor="end" className="cc-ax">{v}x</text>
        </g>
      ))}
      {!mini && ticks.map((i) => <text key={i} x={X(i)} y={h - 6} textAnchor="middle" className="cc-ax">{fmtDayShort(model.calendar[i])}</text>)}
      {!mini && <text x={(X(ep.startIdx) + X(ep.endIdx)) / 2} y={pad.t - 9} textAnchor="middle" className="cc-band-label">Planned closure · {n0(ep.n_days)} days</text>}
      <path d={path(lines.others)} className="cc-others" strokeWidth={mini ? 1.5 : 2} />
      <path d={path(lines.hero)} className={mini ? 'cc-hero' : 'cc-hero draw'} pathLength="1" strokeWidth={mini ? 2 : 2.5} style={{ stroke: `var(--line-${LINE_BY_ID[ep.route_id].css})` }} />
      {!mini && avg != null && (
        <g className="cc-avg">
          <line x1={X(ep.startIdx)} x2={X(ep.endIdx)} y1={Y(avg)} y2={Y(avg)} />
          <text x={(X(ep.startIdx) + X(ep.endIdx)) / 2} y={Y(avg) + 18} textAnchor="middle"><tspan fontWeight="700">{times(avg)}</tspan> of a usual day, on average</text>
        </g>
      )}
      {!mini && lastO && <text x={X(lastO.x) + 8} y={yo + 4} className="cc-end">Other lines</text>}
      {!mini && lastH && <text x={X(lastH.x) + 8} y={yr + 4} className="cc-end cc-end-hero">{name}</text>}
    </svg>
  );
}

function Bars({ rows, max }) {
  return (
    <div className="mbars">
      {rows.map((r) => (
        <div key={r.label} className="mbar">
          <span>{r.label}</span>
          <span className="mbar-t"><i style={{ width: `${r.value == null ? 0 : Math.min(100, (r.value / max) * 100)}%`, background: r.color }} /></span>
          <span>{r.text}</span>
        </div>
      ))}
    </div>
  );
}

export default function Story({ model }) {
  const { theme } = useTheme();
  const byLine = useMemo(() => countsByLine(model), [model]);
  const f = useMemo(() => overviewFacts(model), [model]);
  const rhythm = useMemo(() => rhythmFacts(hourlyCurves(model)), [model]);
  const wb = useMemo(() => weatherBars(model), [model]);
  const { all, closure, storm } = f;
  const closureLn = useMemo(() => (closure ? closureLines(model, closure) : null), [model, closure]);
  const open = useCallback((idx, line) => navigate(['explore'], { line, day: model.dayIso[idx] }), [model]);

  const noDataLineDays = byLine.reduce((s, l) => s + l.nodata, 0);
  const top = [...KINDS].sort((a, b) => f.share(b.id) - f.share(a.id))[0];
  const most = f.mostExceptions;
  const fewest = f.fewestExceptions;
  const slowest = storm?.affected.filter((a) => a.daysToRecover != null).sort((a, b) => b.daysToRecover - a.daysToRecover)[0];
  const stormHit = storm?.affected[0];
  const wRows = WEATHER.map((w) => ({ ...w, value: wb[w.id] ? wb[w.id].sum / wb[w.id].n : null }));
  const ordinary = all.total ? (100 * all.counts.normal) / all.total : null;

  // Call-outs on the city, each pinned to the tallest block of its event.
  const pins = useMemo(() => {
    const out = [];
    if (storm && stormHit) {
      const r = model.routes.indexOf(stormHit.id);
      const same = stormHit.peakIdx === storm.stormIdx;
      out.push({
        d: stormHit.peakIdx, r, g: stormHit.peak,
        label: `Heaviest snow, ${fmtDayShort(model.calendar[storm.stormIdx])}`,
        sub: `${LINE_BY_ID[stormHit.id].name}: ${pct0(stormHit.peak)} of gaps ran long${same ? '' : ` on ${fmtDayShort(model.calendar[stormHit.peakIdx])}`}`,
        flip: stormHit.peakIdx / model.nDays > 0.85,
      });
    }
    if (closure) {
      const { ep } = closure;
      const arr = model.byLine.get(ep.route_id);
      let best = ep.startIdx;
      for (let i = ep.startIdx; i <= ep.endIdx; i++) if ((arr[i]?.pct_headways_over_1_5x ?? -1) > (arr[best]?.pct_headways_over_1_5x ?? -1)) best = i;
      out.push({
        d: best, r: model.routes.indexOf(ep.route_id), g: arr[best]?.pct_headways_over_1_5x,
        label: `${LINE_BY_ID[ep.route_id].name} closure, ${shortRange(model.calendar[ep.startIdx], model.calendar[ep.endIdx])}`,
        sub: `service at ${times(ep.avg_volume_vs_typical)} of a usual day`,
        flip: best / model.nDays > 0.85,
      });
    }
    return out;
  }, [model, storm, stormHit, closure]);

  const notes = [
    storm && { label: 'Heaviest snow', sub: `${fmtDayShort(model.calendar[storm.stormIdx])} · ${n1(storm.snow)} cm`, from: storm.stormIdx, to: storm.stormIdx, row: null },
    closure && {
      label: 'Longest closure',
      sub: `${LINE_BY_ID[closure.ep.route_id].name} · ${shortRange(model.calendar[closure.ep.startIdx], model.calendar[closure.ep.endIdx])}`,
      from: closure.ep.startIdx, to: closure.ep.endIdx, row: model.routes.indexOf(closure.ep.route_id),
    },
  ].filter(Boolean);

  // The story rail fills as you scroll; each station lights up as it passes the middle of the screen.
  const railRef = useRef(null);
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return undefined;
    if (prefersReducedMotion()) {
      rail.style.setProperty('--p', 1);
      return undefined;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = rail.getBoundingClientRect();
      const mid = window.innerHeight * 0.55;
      rail.style.setProperty('--p', Math.max(0, Math.min(1, (mid - r.top) / r.height)).toFixed(3));
      rail.querySelectorAll('.stop').forEach((s) => s.classList.toggle('lit', s.getBoundingClientRect().top < mid));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, []);

  const headline = 'What happened on Boston’s subway this year, and why';
  const stops = [
    storm && {
      id: 'storms', title: 'Snow and recovery', to: stormHit ? href(['explore'], { line: stormHit.id, day: model.dayIso[storm.stormIdx] }) : href(['weather']), cta: 'Open the day',
      text: `${n1(storm.snow)} cm fell on ${fmtDayShort(model.calendar[storm.stormIdx])}. ${storm.affected.length === 0 ? 'No line broke down.' : `${storm.affected.length === 1 ? 'One line' : `${n0(storm.affected.length)} lines`} broke down${slowest ? `; the ${LINE_BY_ID[slowest.id].name} took ${n0(slowest.daysToRecover)} days to recover` : ''}.`}`,
      num: slowest ? `${n0(slowest.daysToRecover)} days` : `${n1(storm.snow)} cm`,
    },
    { id: 'gaps', title: 'Trips outside the schedule', to: href(['method']), cta: 'How trips are matched', text: `${pct0(f.unmatchedStops)} of recorded stops belong to trips the timetable never listed.`, num: pct0(f.unmatchedStops) },
    rhythm && (() => {
      const lo = rhythm.overnight && rhythm.dayLo ? rhythm.dayLo : rhythm.lo;
      const hi = rhythm.overnight && rhythm.dayHi ? rhythm.dayHi : rhythm.hi;
      return { id: 'rhythm', title: 'A normal day', to: href(['weather']), cta: 'Hour by hour', text: `On dry weekdays${rhythm.overnight ? ' between 6 am and 10 pm' : ''}, long gaps on the ${rhythm.c.label} swing from ${pct0(lo.y)} to ${pct0(hi.y)} through the day.`, num: `${Math.round(lo.y)}–${pct0(hi.y)}` };
    })(),
    f.worst && { id: 'weather', title: 'Weather', to: href(['weather']), cta: 'See the weather grid', text: `${f.worst.label[0].toUpperCase()}${f.worst.label.slice(1)} hours had ${pct0(f.worst.value)} long gaps against ${pct0(f.dry)} when dry.`, num: `${f.worst.value >= f.dry ? '+' : '−'}${n0(Math.abs(f.worst.value - f.dry))} pts` },
    { id: 'trust', title: 'How far to trust it', to: href(['method']), cta: 'Read the limits', text: `${n0(model.gaps.length)} days have no data at all. They show as hatched squares, never zeros.`, num: `${n0(model.gaps.length)} days` },
  ].filter(Boolean);
  const jumps = [{ id: 'normal' }, closure && { id: 'closures' }, ...stops].filter(Boolean);
  const kpiMax = Math.max(...(storm?.affected.map((a) => a.daysToRecover || 0) || [0]), 1);
  const wMax = Math.max(30, ...wRows.map((r) => r.value || 0));

  return (
    <div className="page ovw">
      <section className="hw-hero">
        <div className="hw-hero-text">
          <p className="hw-eyebrow"><span className="live-dot" aria-hidden="true" />{withYear(model.start)} to {withYear(model.end)} · {n0(model.routes.length)} lines · data through {fmtDayShort(model.end)}</p>
          <h1 className="hw-h1" aria-label={headline}>
            {headline.split(' ').map((w, i) => <span key={i} className="w" style={{ '--i': i }} aria-hidden="true">{w} </span>)}
          </h1>
          <p className="hw-dek">
            <b>{pct0(ordinary)} of line-days were ordinary.</b> Of the {n0(all.unusual)} exceptions, {pct0(f.share(top.id))} were {KIND_PLURAL[top.id]}
            {top.id === 'planned_closure' ? ': the trouble was mostly scheduled, not sudden.' : '.'}
          </p>
          <div className="hw-actions">
            <button type="button" className="btn btn-primary hw-btn" onClick={() => scrollToStop('normal')}>Start the story <span aria-hidden="true">↓</span></button>
            <a className="btn hw-btn" href={href(['explore'])}>Explore every day</a>
          </div>
        </div>
        <Reveal as="div" delay="0.35s">
          {(inView) => (
            <Tilt className="hstat">
              <div className="hstat-k"><span>Line-days with nothing unusual</span><span>{n0(all.total)} line-days</span></div>
              <div className="hstat-big"><Count value={ordinary == null ? null : Math.round(ordinary)} run={inView} format={(v) => (v == null ? 'no data' : Math.round(v))} /><small>%</small></div>
              <p>{n0(all.counts.normal)} of {n0(all.total)} line-days ran in their usual range.</p>
              <div className="share" role="img" aria-label={`Normal ${n0(all.counts.normal)}, ${KINDS.map((k) => `${k.label.toLowerCase()} ${n0(all.counts[k.id])}`).join(', ')}`}>
                <i style={{ flex: all.counts.normal }} className="share-normal" />
                {KINDS.map((k) => <i key={k.id} style={{ flex: all.counts[k.id] }} className={`swatch-${k.css}`} />)}
              </div>
              <div className="hstat-legend">
                {KINDS.map((k) => (
                  <div key={k.id} style={{ borderColor: `var(--t-${k.css})` }}>
                    <b><Count value={all.counts[k.id]} run={inView} format={(v) => n0(Math.round(v))} /></b>
                    <span>{k.label}</span>
                  </div>
                ))}
              </div>
              <div className="hstat-note"><span className="hatch" aria-hidden="true" />{n0(noDataLineDays)} line-days had no data. They are drawn hatched, never as zero.</div>
            </Tilt>
          )}
        </Reveal>
      </section>

      <Reveal className="hw-sec" aria-labelledby="city-title">
        <div className="glass hw-card">
          <div className="chead">
            <div>
              <h2 id="city-title" className="hw-h2">The year as a city</h2>
              <p className="hw-sub">Every block is one line on one day. <b>Height</b> is the share of gaps between trains that ran long; <b>color</b> is what kind of day it was. Holes are days with no data; an outline is a day with no gap measure. Move your pointer to shift the view, and point at a block to read it.</p>
            </div>
            <div className="keys">
              {KINDS.map((k) => <span key={k.id}><i className={`swatch-${k.css}`} />{k.label}</span>)}
              <span><i className="key-normal" />Normal (line color)</span>
            </div>
          </div>
          <City model={model} theme={theme} pins={pins} onSelect={open} />
        </div>
      </Reveal>

      <Reveal className="hw-sec" aria-labelledby="bc-title">
        <div className="glass hw-card">
          <div className="chead">
            <div>
              <h2 id="bc-title" className="hw-h2">The whole year, one cell per day</h2>
              <p className="hw-sub">Each row is a line. Ordinary days wear the line’s own color, faded; exceptions are colored by what kind of day it was. Point at any day to read it; click to open it.</p>
            </div>
            <div className="keys">
              {KINDS.map((k) => <span key={k.id}><i className={`swatch-${k.css}`} />{k.label}</span>)}
              <span><i className="hatch" />No data</span>
            </div>
          </div>
          <Barcode model={model} byLine={byLine} notes={notes} onSelect={open} />
        </div>
      </Reveal>

      <Reveal className="hw-sec" aria-label="Key figures">
        {(inView) => (
          <div className="hw-kpis">
            {closure && (
              <Tilt className="hw-kpi">
                <div className="k">Longest closure</div>
                <div className="v"><Count value={closure.ep.avg_volume_vs_typical} run={inView} format={times} /><small>of usual service</small></div>
                <p>{LINE_BY_ID[closure.ep.route_id].label} over {n0(closure.ep.n_days)} days{f.closureOthers != null && <>, against {times(f.closureOthers)} on the other lines</>}.</p>
                <div className="viz"><ClosureChart model={model} closure={closure} lines={closureLn} w={260} h={54} mini /></div>
              </Tilt>
            )}
            {storm && (
              <Tilt className="hw-kpi">
                <div className="k">Heaviest snow</div>
                <div className="v"><Count value={storm.snow} run={inView} format={n1} /><small>cm in a day</small></div>
                <p>{storm.affected.length === 1 ? 'One line' : `${n0(storm.affected.length)} lines`} crossed the disruption threshold.{storm.affected.length > 0 && ' Days to get back to normal:'}</p>
                <div className="viz">
                  <Bars max={kpiMax} rows={storm.affected.map((a) => ({ label: LINE_BY_ID[a.id].name, value: a.daysToRecover, color: `var(--line-${LINE_BY_ID[a.id].css})`, text: a.daysToRecover == null ? 'not yet' : `${n0(a.daysToRecover)} d` }))} />
                </div>
              </Tilt>
            )}
            {f.worst && (
              <Tilt className="hw-kpi">
                <div className="k">Long gaps between trains</div>
                <div className="v"><Count value={f.worst.value} run={inView} format={pct0} /><small>in {f.worst.label} hours</small></div>
                <p>Against {pct0(f.dry)} when it was dry. A pattern the data cannot tie to a cause.</p>
                <div className="viz">
                  <Bars max={wMax} rows={wRows.map((r) => ({ label: r.label, value: r.value, color: r.id === f.worst.id ? 'var(--text)' : 'var(--faint)', text: pct0(r.value) }))} />
                </div>
              </Tilt>
            )}
            <Tilt className="hw-kpi">
              <div className="k">Stops outside the schedule</div>
              <div className="v"><Count value={f.unmatchedStops} run={inView} format={pct0} /><small>of recorded stops</small></div>
              <p>They belong to trips with no published timetable, so lateness can’t be judged for them.</p>
              <div className="viz">
                <div className="share share-sm"><i className="swatch-gap" style={{ flex: f.unmatchedStops }} /><i className="share-normal" style={{ flex: 100 - f.unmatchedStops }} /></div>
                <div className="share-key"><span>Unmatched {pct0(f.unmatchedStops)}</span><span>Matched {pct0(100 - f.unmatchedStops)}</span></div>
              </div>
            </Tilt>
          </div>
        )}
      </Reveal>

      <section className="hw-sec hw-story" aria-labelledby="story-title">
        <div className="chead">
          <div>
            <h2 id="story-title" className="hw-h2 hw-h2-l">The story in seven stops</h2>
            <p className="hw-sub">Read top to bottom, or jump to any stop. Every number is computed from the data, never typed in.</p>
          </div>
          <nav className="jumps" aria-label="Jump to a stop">
            {jumps.map((j, k) => <button key={j.id} type="button" onClick={() => scrollToStop(j.id)} aria-label={`Stop ${k + 1}`} style={{ '--c': `var(--line-${STOP_COLORS[k]})` }}>{k + 1}</button>)}
          </nav>
        </div>
        <div className="rail" ref={railRef}>
          <Reveal as="article" id="normal" className="stop glass full" style={{ '--c': 'var(--line-red)' }}>
            <div className="n" aria-hidden="true">1</div>
            <div>
              <div className="stop-tag">Stop 1 · The baseline</div>
              <h3 className="hw-h3">Most days were ordinary. The exceptions are the story.</h3>
              <p>Counting one line on one day as a line-day, the year holds <b>{n0(all.total)}</b>. {pct0(ordinary)} were normal: trains ran at their usual volume, with gaps and arrival times in their usual range.</p>
              <p>The other <b>{n0(all.unusual)}</b> are exceptions: a planned closure, a disruption, or a schedule gap.{most && fewest && <> {LINE_BY_ID[most.id].label} had the most; {LINE_BY_ID[fewest.id].label} the fewest.</>}</p>
              {most && <div className="find"><b>{pct0(f.exceptionRate(most) * 100)}</b><span>of {LINE_BY_ID[most.id].label}’s days were exceptions, the most of any line</span></div>}
              <a className="link stop-link" href={href(['explore'])}>Explore every day</a>
            </div>
            <div className="fig">
              <h4>How each line’s year split</h4>
              <p className="q">Share of days by kind. The number on the right is the share that were not normal.</p>
              <div className="lsplit">
                {byLine.map((l) => {
                  const line = LINE_BY_ID[l.id];
                  return [
                    <div key={`${l.id}-n`} className="bc-ln"><Bullet line={line} size="sm" />{line.name}</div>,
                    <div key={`${l.id}-b`} className="lsplit-bar" role="img" aria-label={`${line.label}: ${n0(l.counts.normal)} normal, ${KINDS.map((k) => `${n0(l.counts[k.id])} ${k.label.toLowerCase()}`).join(', ')}`}>
                      <i style={{ flex: l.counts.normal, background: `color-mix(in oklab, var(--line-${line.css}) 40%, transparent)` }} />
                      {KINDS.filter((k) => l.counts[k.id]).map((k) => <i key={k.id} className={`swatch-${k.css}`} style={{ flex: l.counts[k.id] }} />)}
                    </div>,
                    <div key={`${l.id}-e`} className="lsplit-e">{pct0(f.exceptionRate(l) * 100)}</div>,
                  ];
                })}
              </div>
            </div>
          </Reveal>

          {closure && (
            <Reveal as="article" id="closures" className="stop glass full" style={{ '--c': 'var(--line-orange)' }}>
              <div className="n" aria-hidden="true">2</div>
              <div>
                <div className="stop-tag">Stop 2 · Planned work</div>
                <h3 className="hw-h3">{top.id === 'planned_closure' ? 'Planned work was the largest kind of exception' : 'Planned work shaped the year'}</h3>
                <p>{n0(closure.closureEpisodes)} planned closures add up to <b>{n0(closure.totalDays)} line-days</b>. The longest shut part of the {LINE_BY_ID[closure.ep.route_id].label} from {fmtDayShort(model.calendar[closure.ep.startIdx])} to {fmtDayShort(model.calendar[closure.ep.endIdx])}.</p>
                <p>A service-change alert of 12 hours or more covers {pct0((FACTS.alertOverlap.withLongAlert / FACTS.alertOverlap.addedHeavyDays) * 100)} of the days when most trips were missing from the schedule, against {pct1((FACTS.alertOverlap.normalWithLongAlert / FACTS.alertOverlap.normalDays) * 100)} of normal days: the closures are real, not a quirk of the records.</p>
                <div className="find"><b>{pct0(f.share('planned_closure'))}</b><span>of all exceptions were planned closures</span></div>
                <a className="link stop-link" href={href(['episodes'], { ep: closure.ep.key })}>Read the closure episode</a>
              </div>
              <div className="fig">
                <h4>{LINE_BY_ID[closure.ep.route_id].label}: trains run, compared with a usual day</h4>
                <p className="q">1.0x is a usual day for that line. The gray line averages the other lines.</p>
                <ClosureChart model={model} closure={closure} lines={closureLn} w={620} h={260} label={`Service level of the ${LINE_BY_ID[closure.ep.route_id].label} against the other lines around its longest planned closure`} />
              </div>
            </Reveal>
          )}

          <Reveal as="div" className="mini">
            {stops.map((s, k) => (
              <article key={s.id} id={s.id} className="stop glass stopchip" style={{ '--c': `var(--line-${STOP_COLORS[k + 2]})` }}>
                <div className="sn" aria-hidden="true">{k + 3}</div>
                <h3 className="chip-h">{s.title}</h3>
                <span>{s.text}</span>
                <div className="chip-num">{s.num}</div>
                <a className="link stop-link" href={s.to}>{s.cta}</a>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      <Reveal className="hw-sec" aria-label="How the project is built">
        <div className="board">
          <div><div className="lab">Built end to end</div><h3 className="hw-h3 board-h">One pipeline, rebuilt every day</h3><span>Train records, alerts and hourly weather, joined in DuckDB.</span></div>
          <div><div className="lab">Stop events</div><div className="big">{wholeMillions(FACTS.raw.stopEvents)}M+</div><span>processed</span></div>
          <div><div className="lab">Tables</div><div className="big">{n0(FACTS.build.tables)}</div><span>rebuilt daily</span></div>
          <div><div className="lab">Data checks</div><div className="big">{n0(f.checks)}</div><span>on every build</span></div>
          <div><div className="lab">Tests</div><div className="big">{n0(FACTS.project.tests)}</div><span>automated</span></div>
        </div>
      </Reveal>
    </div>
  );
}
