import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { int, ms, pct, shortDate } from '../format.js';

const INK_2 = '#6b6b6b';
const GRID = '#ebe8e1';
const SERIES = '#257de0';

function ChartTooltip({ active, payload, label, fmt, name }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="chart-tip">
      <div className="chart-tip-date">{shortDate(label)}</div>
      <div>
        {name}: <strong>{fmt(payload[0].value)}</strong>
      </div>
      <div className="muted">
        {int(d.requests)} requests · {int(d.errors)} errors
      </div>
    </div>
  );
}

function OneChart({ title, data, dataKey, fmt, tickFmt, baseline, recentFrom, recentTo, note }) {
  const x1 = data.find((d) => d.date >= recentFrom)?.date;
  const x2 = [...data].reverse().find((d) => d.date <= recentTo)?.date;
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 16, right: 16, bottom: 0, left: 4 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          {x1 && x2 && (
            <ReferenceArea x1={x1} x2={x2} fill="#257de0" fillOpacity={0.06} ifOverflow="extendDomain"
              label={{ value: 'this week', position: 'insideTopLeft', fill: INK_2, fontSize: 11 }} />
          )}
          {baseline != null && (
            <ReferenceLine y={baseline} stroke={INK_2} strokeDasharray="4 4"
              label={{ value: `week before avg ${fmt(baseline)}`, position: 'insideBottomLeft', fill: INK_2, fontSize: 11 }} />
          )}
          <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: INK_2, fontSize: 11 }} tickLine={false}
            axisLine={{ stroke: GRID }} minTickGap={24} />
          <YAxis tickFormatter={tickFmt} tick={{ fill: INK_2, fontSize: 11 }} tickLine={false} axisLine={false} width={56} />
          <Tooltip content={<ChartTooltip fmt={fmt} name={title} />} cursor={{ stroke: INK_2, strokeDasharray: '2 2' }} />
          <Line type="linear" dataKey={dataKey} stroke={SERIES} strokeWidth={2} dot={false}
            activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      {note && <p className="chart-note">{note}</p>}
    </figure>
  );
}

export default function TrendCharts({ service, window, services, onPick, locked }) {
  const missing = service.daily.filter((d) => d.p95 == null);
  return (
    <section className="card" aria-labelledby="trend-title">
      <div className="card-head row">
        <h2 id="trend-title">
          Trend for{' '}
          {locked ? (
            <em>{service.service}</em>
          ) : (
            <select className="select inline-select" value={service.service} onChange={(e) => onPick(e.target.value)}
              aria-label="Service shown in the trend charts">
              {services.map((s) => (
                <option key={s.service} value={s.service}>{s.service}</option>
              ))}
            </select>
          )}
        </h2>
        <p className="legend muted">
          <span className="key key-area" aria-hidden="true" /> this week
          <span className="key key-dash" aria-hidden="true" /> last week's average
        </p>
      </div>
      <div className="charts">
        <OneChart title="Error rate" data={service.daily} dataKey="errorRate" fmt={(v) => pct(v)}
          tickFmt={(v) => pct(v, 1)} baseline={service.baseline.errorRate}
          recentFrom={window.recent.from} recentTo={window.recent.to} />
        <OneChart title="p95 latency" data={service.daily} dataKey="p95" fmt={ms} tickFmt={(v) => int(v)}
          baseline={service.baseline.p95} recentFrom={window.recent.from} recentTo={window.recent.to}
          note={missing.length ? `No p95 on ${missing.map((d) => shortDate(d.date)).join(', ')}: shown as a gap.` : null} />
      </div>
    </section>
  );
}
