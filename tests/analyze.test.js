import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanUsage } from '../server/clean.js';
import { filterRows, summarize, THRESHOLDS } from '../server/analyze.js';

const raw = JSON.parse(readFileSync(new URL('../service-usage.json', import.meta.url), 'utf8'));
const { rows } = cleanUsage(raw);

describe('filterRows', () => {
  it('filters by exact service', () => {
    const out = filterRows(rows, { service: 'ledger' });
    expect(out).toHaveLength(30);
    expect(new Set(out.map((r) => r.service))).toEqual(new Set(['ledger']));
  });

  it('searches service, region and date, case-insensitively', () => {
    expect(new Set(filterRows(rows, { q: 'EU-WEST' }).map((r) => r.service))).toEqual(new Set(['reports']));
    expect(filterRows(rows, { q: '2026-10-19' })).toHaveLength(8);
  });

  it('filters by date range, inclusive', () => {
    expect(filterRows(rows, { from: '2026-10-20', to: '2026-10-22' })).toHaveLength(24);
  });
});

describe('summarize on the real data', () => {
  const s = summarize(rows, { from: '2026-10-01', to: '2026-10-30' });
  const svc = (name) => s.services.find((x) => x.service === name);

  it('compares the 7 days ending on the range end with the 7 days before', () => {
    expect(s.window).toEqual({
      recent: { from: '2026-10-24', to: '2026-10-30' },
      baseline: { from: '2026-10-17', to: '2026-10-23' },
    });
  });

  it('flags search, and only search, as needing a look', () => {
    expect(s.kpis.attention.services).toEqual(['search']);
    expect(svc('search').status).toBe('attention');
    expect(svc('search').reasons.map((r) => r.metric)).toEqual(['errorRate', 'p95']);
  });

  it('names search as the slowest service against its usual p95', () => {
    expect(s.kpis.worstP95.service).toBe('search');
    expect(s.kpis.worstP95.ratio).toBeGreaterThan(THRESHOLDS.attention.p95);
  });

  it('computes error rate as errors / requests over the window', () => {
    const recent = rows.filter((r) => r.date >= '2026-10-24');
    const expected = recent.reduce((a, r) => a + r.errors, 0) / recent.reduce((a, r) => a + r.requests, 0);
    expect(s.kpis.errorRate.recent).toBeCloseTo(expected, 10);
  });

  it('keeps the negative cost in the search total and says so', () => {
    const total = rows.filter((r) => r.service === 'search').reduce((a, r) => a + r.cost_usd, 0);
    expect(svc('search').cost).toBeCloseTo(total, 6);
    expect(svc('search').negativeCostDays).toBe(1);
  });

  it('leaves missing p95 days out of the latency average', () => {
    const ma = rows.filter((r) => r.service === 'media-resize' && r.p95_ms !== null);
    expect(svc('media-resize').p95).toBeCloseTo(ma.reduce((a, r) => a + r.p95_ms, 0) / ma.length, 6);
    expect(svc('media-resize').p95MissingDays).toBe(1);
  });
});

describe('summarize edge cases', () => {
  const day = (i) => `2026-10-${String(i).padStart(2, '0')}`;
  const isWeekend = (i) => [3, 4, 10, 11, 17, 18, 24, 25].includes(i);

  it('does not flag a service whose traffic just dips on weekends', () => {
    const steady = Array.from({ length: 28 }, (_, k) => {
      const i = k + 1;
      const requests = isWeekend(i) ? 50000 : 100000;
      return { date: day(i), service: 'steady', region: 'r', requests, errors: requests / 100, p95_ms: 100, cost_usd: 10, notes: [] };
    });
    const s = summarize(steady, { from: day(1), to: day(28) });
    expect(s.services[0].status).toBe('ok');
  });

  it('says "unknown" when there is no earlier week to compare against', () => {
    const s = summarize(rows, { from: '2026-10-01', to: '2026-10-06' });
    expect(s.services.every((x) => x.status === 'unknown')).toBe(true);
    expect(s.kpis.worstP95).toBeNull();
    expect(s.kpis.attention.count).toBe(0);
  });

  it('handles an empty selection without throwing', () => {
    const s = summarize([], { from: '2026-10-01', to: '2026-10-30' });
    expect(s.services).toEqual([]);
    expect(s.totals.errorRate).toBeNull();
  });
});
