// Turns clean rows into the numbers the page shows, and decides which services
// need a look.
//
// "Getting worse" compares the 7 days ending on the selected end date with the
// 7 days before. Week against week means weekends line up with weekends:
// traffic drops ~40% every Saturday and Sunday, so a day-to-day comparison
// would raise false alarms.

export const WINDOW_DAYS = 7;
const MIN_DAYS_TO_COMPARE = 5;

// A service "needs a look" if either ratio (this week / last week) reaches the
// attention level, and goes on "keep an eye on" at the watch level.
export const THRESHOLDS = {
  attention: { errorRate: 1.5, p95: 1.3 },
  watch: { errorRate: 1.2, p95: 1.15 },
};

const STATUS_ORDER = { attention: 0, watch: 1, ok: 2, unknown: 3 };

export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function filterRows(rows, { service, q, from, to } = {}) {
  const needle = q?.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!service || r.service === service) &&
      (!from || r.date >= from) &&
      (!to || r.date <= to) &&
      (!needle || [r.service, r.region, r.date].some((v) => String(v).toLowerCase().includes(needle))),
  );
}

// Search narrows which services the summary covers: a service stays if any of
// its rows match. Each kept service keeps its full history, so searching for a
// date ("10-19") does not wipe out the week-over-week comparison.
export function servicesMatching(rows, q) {
  if (!q?.trim()) return rows;
  const keep = new Set(filterRows(rows, { q }).map((r) => r.service));
  return rows.filter((r) => keep.has(r.service));
}

const sum = (rows, field) => rows.reduce((acc, r) => acc + (r[field] ?? 0), 0);
const ratio = (a, b) => (a === null || b === null || b === 0 ? null : a / b);

function aggregate(rows) {
  const requests = sum(rows, 'requests');
  const errors = sum(rows, 'errors');
  const p95s = rows.map((r) => r.p95_ms).filter((v) => v !== null);
  return {
    days: new Set(rows.map((r) => r.date)).size,
    requests,
    errors,
    errorRate: requests > 0 ? errors / requests : null,
    p95: p95s.length ? p95s.reduce((a, b) => a + b, 0) / p95s.length : null,
    p95MissingDays: rows.length - p95s.length,
    cost: sum(rows, 'cost_usd'),
    negativeCostDays: rows.filter((r) => r.cost_usd < 0).length,
  };
}

function judge(recent, baseline) {
  if (recent.days < MIN_DAYS_TO_COMPARE || baseline.days < MIN_DAYS_TO_COMPARE) {
    return { status: 'unknown', reasons: [] };
  }
  const reasons = [];
  for (const metric of ['errorRate', 'p95']) {
    const r = ratio(recent[metric], baseline[metric]);
    if (r === null) continue;
    const level = r >= THRESHOLDS.attention[metric] ? 'attention' : r >= THRESHOLDS.watch[metric] ? 'watch' : null;
    if (level) reasons.push({ metric, level, ratio: r, recent: recent[metric], baseline: baseline[metric] });
  }
  const status = reasons.some((r) => r.level === 'attention') ? 'attention' : reasons.length ? 'watch' : 'ok';
  return { status, reasons };
}

/**
 * @param rows  clean rows, already filtered by service/search but NOT by date,
 *              so the week before the range can still be used as a baseline.
 * @param range { from, to } inclusive YYYY-MM-DD.
 */
export function summarize(rows, { from, to }) {
  const window = {
    recent: { from: addDays(to, -(WINDOW_DAYS - 1)), to },
    baseline: { from: addDays(to, -(2 * WINDOW_DAYS - 1)), to: addDays(to, -WINDOW_DAYS) },
  };
  const inRange = filterRows(rows, { from, to });
  const inWindow = (w) => filterRows(rows, w);

  const services = [...new Set(inRange.map((r) => r.service))].map((service) => {
    const own = rows.filter((r) => r.service === service);
    const ownInRange = inRange.filter((r) => r.service === service);
    const recent = aggregate(filterRows(own, window.recent));
    const baseline = aggregate(filterRows(own, window.baseline));
    const { status, reasons } = judge(recent, baseline);
    const { days, ...totals } = aggregate(ownInRange);
    return {
      service,
      region: ownInRange[0].region,
      ...totals,
      status,
      reasons,
      recent: { errorRate: recent.errorRate, p95: recent.p95 },
      baseline: { errorRate: baseline.errorRate, p95: baseline.p95 },
      ratios: { errorRate: ratio(recent.errorRate, baseline.errorRate), p95: ratio(recent.p95, baseline.p95) },
      daily: ownInRange.map((r) => ({
        date: r.date,
        requests: r.requests,
        errors: r.errors,
        errorRate: r.requests > 0 ? r.errors / r.requests : null,
        p95: r.p95_ms,
        cost: r.cost_usd,
      })),
    };
  });
  services.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.service.localeCompare(b.service));

  const recentAll = aggregate(inWindow(window.recent));
  const baselineAll = aggregate(inWindow(window.baseline));
  const comparable = services.filter((s) => s.status !== 'unknown' && s.ratios.p95 !== null);
  const worst = comparable.sort((a, b) => b.ratios.p95 - a.ratios.p95)[0];
  const named = (status) => services.filter((s) => s.status === status).map((s) => s.service);
  const { days, ...totals } = aggregate(inRange);

  return {
    range: { from, to, days },
    window,
    totals,
    kpis: {
      attention: { count: named('attention').length, services: named('attention'), watch: named('watch') },
      errorRate: {
        recent: recentAll.errorRate,
        baseline: baselineAll.errorRate,
        change: baselineAll.days >= MIN_DAYS_TO_COMPARE ? ratio(recentAll.errorRate, baselineAll.errorRate) : null,
      },
      worstP95: worst
        ? { service: worst.service, recent: worst.recent.p95, baseline: worst.baseline.p95, ratio: worst.ratios.p95 }
        : null,
    },
    services,
  };
}
