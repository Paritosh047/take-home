import { pct, shortDate } from '../format.js';

// Daily error rate, gray for earlier days and blue for "this week".
export default function Sparkline({ daily, recentFrom, width = 128, height = 30 }) {
  const pts = daily.filter((d) => d.errorRate != null);
  if (pts.length < 2) return <span className="muted">—</span>;
  const max = Math.max(...pts.map((d) => d.errorRate));
  const x = (i) => 2 + (i / (pts.length - 1)) * (width - 4);
  const y = (v) => height - 3 - (max ? v / max : 0) * (height - 6);
  const path = (subset) => subset.map((d) => `${x(pts.indexOf(d))},${y(d.errorRate)}`).join(' ');
  const splitAt = pts.findIndex((d) => d.date >= recentFrom);
  const before = splitAt === -1 ? pts : pts.slice(0, splitAt + 1);
  const recent = splitAt === -1 ? [] : pts.slice(splitAt);
  const last = pts[pts.length - 1];
  const label = `Daily error rate from ${shortDate(pts[0].date)} (${pct(pts[0].errorRate)}) to ${shortDate(last.date)} (${pct(last.errorRate)}); peak ${pct(max)}.`;
  return (
    <svg className="spark" width={width} height={height} role="img" aria-label={label}>
      <title>{label}</title>
      <polyline points={path(before)} className="spark-before" />
      {recent.length > 1 && <polyline points={path(recent)} className="spark-recent" />}
      <circle cx={x(pts.length - 1)} cy={y(last.errorRate)} r="2.5" className="spark-dot" />
    </svg>
  );
}
