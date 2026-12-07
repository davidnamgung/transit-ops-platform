import { useRef } from 'react';
import { LINE_BY_ID } from '../lib/constants.js';
import { fmtMonth, n0, pct0 } from '../lib/format.js';
import { useInView } from '../lib/hooks.js';
import { Bullet } from './Bullet.jsx';
import { tip } from './Tooltip.jsx';
import { dayTip } from './DayTip.jsx';

// One row per line, one thin cell per day. Ordinary days wear the line's color, faded; exceptions are
// colored by kind; a day with no data is hatched. Rows sweep in once; two call-outs sit in a lane above.

const LANE = 34;
const ROW = 20;
const GAP = 7;

export default function Barcode({ model, byLine, notes = [], onSelect }) {
  const ref = useRef(null);
  const inView = useInView(ref);
  const N = model.nDays;
  const months = model.calendar.map((d, i) => [d, i]).filter(([d]) => d.getUTCDate() === 1);
  const at = (i) => `${(100 * i) / N}%`;
  const cellAt = (e) => {
    const b = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - b.left) / b.width) * N)));
  };

  return (
    <div ref={ref} className={`bc${inView ? ' in' : ''}`} style={{ gridTemplateRows: `${LANE}px repeat(${model.routes.length}, ${ROW}px) 18px`, rowGap: GAP }}>
      <svg width="0" height="0" className="bc-defs" aria-hidden="true">
        <defs>
          <pattern id="hw-hatch" width="1.2" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <rect width="1.2" height="4" className="bc-hatch-bg" />
            <rect width="0.5" height="4" className="bc-hatch-fg" />
          </pattern>
        </defs>
      </svg>
      <div className="bc-lane" style={{ gridRow: `1 / span ${model.routes.length + 1}` }} aria-hidden="true">
        {notes.map((n) => {
          const mid = (n.from + n.to + 1) / 2;
          const right = mid / N > 0.6;
          if (n.row == null) {
            return (
              <div key={n.label}>
                <div className="bc-rule" style={{ left: at(n.from + 0.4), top: 18, bottom: 0 }} />
                <div className={`bc-note${right ? ' flip' : ''}`} style={right ? { right: `calc(100% - ${at(n.from)} + 7px)` } : { left: `calc(${at(n.from)} + 7px)` }}>{n.label} <span>· {n.sub}</span></div>
              </div>
            );
          }
          const top = LANE + GAP + n.row * (ROW + GAP);
          return (
            <div key={n.label}>
              <div className="bc-box" style={{ left: `calc(${at(n.from)} - 3px)`, width: `calc(${at(n.to - n.from + 1)} + 6px)`, top: top - 2, height: ROW + 4 }} />
              <div className="bc-lead" style={{ left: at(mid), top: 18, height: top - 20 }} />
              <div className={`bc-note${right ? ' flip' : ''}`} style={right ? { right: `calc(100% - ${at(mid)} + 7px)` } : { left: `calc(${at(mid)} + 7px)` }}>{n.label} <span>· {n.sub}</span></div>
            </div>
          );
        })}
      </div>
      {model.routes.map((id, r) => {
        const l = LINE_BY_ID[id];
        const c = byLine.find((x) => x.id === id);
        const rows = model.byLine.get(id);
        return [
          <div key={`${id}-n`} className="bc-ln" style={{ gridRow: r + 2 }}><Bullet line={l} size="sm" />{l.name}</div>,
          <svg
            key={`${id}-s`}
            className="bc-row"
            style={{ gridRow: r + 2, '--r': r, '--c': `var(--line-${l.css})` }}
            viewBox={`0 0 ${N} ${ROW}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`${l.label}: ${n0(c.counts.normal)} normal days, ${n0(c.counts.planned_closure)} planned closure, ${n0(c.counts.disruption)} disruption, ${n0(c.counts.schedule_matching_gap)} schedule gap, ${n0(c.nodata)} with no data.`}
            onPointerMove={(e) => tip.show(e, dayTip(model, id, cellAt(e)))}
            onPointerLeave={() => tip.hide()}
            onClick={(e) => onSelect?.(cellAt(e), id)}
          >
            {rows.map((row, i) => (
              <rect key={i} x={i} width="0.78" height={ROW} rx="0.25" className={row ? `k-${row.type}` : 'k-none'} />
            ))}
          </svg>,
          <div key={`${id}-p`} className="bc-pct" style={{ gridRow: r + 2 }} title={`${n0(c.unusual)} of ${n0(c.total)} days were exceptions`}>{pct0(c.total ? (100 * c.unusual) / c.total : null)}</div>,
        ];
      })}
      <div className="bc-months" style={{ gridRow: model.routes.length + 2 }} aria-hidden="true">
        {months.map(([d, i]) => <span key={i} style={{ left: at(i) }}>{fmtMonth(d)}</span>)}
      </div>
      <div className="bc-pct bc-pct-h" style={{ gridRow: model.routes.length + 2 }}>exceptions</div>
    </div>
  );
}
