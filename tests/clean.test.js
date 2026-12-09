import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanUsage } from '../server/clean.js';

const row = (date, service, requests, extra = {}) => ({
  date,
  service,
  region: 'r1',
  requests,
  errors: 10,
  p95_ms: 100,
  cost_usd: 1,
  ...extra,
});

const byType = (issues, type) => issues.filter((i) => i.type === type);

describe('cleanUsage', () => {
  it('removes exact duplicate rows and reports them', () => {
    const { rows, issues } = cleanUsage([row('2026-10-01', 'a', 100), row('2026-10-01', 'a', 100)]);
    expect(rows).toHaveLength(1);
    expect(byType(issues, 'duplicate')).toHaveLength(1);
  });

  it('normalizes service-name case and whitespace', () => {
    const { rows, issues } = cleanUsage([row('2026-10-01', ' Auth-API ', 100)]);
    expect(rows[0].service).toBe('auth-api');
    expect(byType(issues, 'renamed')).toHaveLength(1);
  });

  it('relabels a mislabeled row to the missing service whose numbers it matches', () => {
    const raw = [
      row('2026-10-01', 'a', 100),
      row('2026-10-01', 'b', 1000),
      row('2026-10-02', 'a', 110),
      row('2026-10-02', 'b', 1050),
      row('2026-10-03', 'a', 105),
      row('2026-10-03', 'A', 990), // b's volume, a's name; b has no row this day
    ];
    const { rows, issues } = cleanUsage(raw);
    const day3 = rows.filter((r) => r.date === '2026-10-03');
    expect(day3.map((r) => r.service).sort()).toEqual(['a', 'b']);
    expect(day3.find((r) => r.service === 'b').requests).toBe(990);
    expect(day3.find((r) => r.service === 'b').notes).toContain('relabeled');
    const relabel = byType(issues, 'relabeled');
    expect(relabel).toHaveLength(1);
    expect(relabel[0].message).toMatch(/"A"/);
  });

  it('drops (and reports) a same-day conflict it cannot explain', () => {
    const raw = [row('2026-10-01', 'a', 100), row('2026-10-01', 'a', 120)];
    const { rows, issues } = cleanUsage(raw);
    expect(rows).toHaveLength(1);
    expect(byType(issues, 'conflict')).toHaveLength(1);
  });

  it('keeps a negative cost as-is and reports it as a possible refund', () => {
    const { rows, issues } = cleanUsage([row('2026-10-01', 'a', 100, { cost_usd: -130.28 })]);
    expect(rows[0].cost_usd).toBe(-130.28);
    expect(rows[0].notes).toContain('negative-cost');
    expect(byType(issues, 'negative-cost')[0].message).toMatch(/refund/i);
  });

  it('keeps a missing p95 as null and reports it', () => {
    const { rows, issues } = cleanUsage([row('2026-10-01', 'a', 100, { p95_ms: null })]);
    expect(rows[0].p95_ms).toBeNull();
    expect(byType(issues, 'missing-p95')).toHaveLength(1);
  });

  it('sorts rows by date then service and reports out-of-order input', () => {
    const { rows, issues } = cleanUsage([
      row('2026-10-02', 'a', 100),
      row('2026-10-01', 'b', 100),
      row('2026-10-01', 'a', 100),
    ]);
    expect(rows.map((r) => `${r.date}/${r.service}`)).toEqual([
      '2026-10-01/a',
      '2026-10-01/b',
      '2026-10-02/a',
    ]);
    expect(byType(issues, 'unsorted')).toHaveLength(1);
  });

  it('drops rows with an unusable date or request count', () => {
    const { rows, issues } = cleanUsage([
      row('2026-13-45', 'a', 100),
      row('2026-10-01', 'a', 'lots'),
      row('2026-10-01', 'b', 100),
    ]);
    expect(rows).toHaveLength(1);
    expect(byType(issues, 'invalid')).toHaveLength(2);
  });
});

describe('cleanUsage on the real file', () => {
  const raw = JSON.parse(readFileSync(new URL('../service-usage.json', import.meta.url), 'utf8'));
  const { rows, issues } = cleanUsage(raw);

  it('ends with exactly one row per service per day', () => {
    const services = new Set(rows.map((r) => r.service));
    const dates = new Set(rows.map((r) => r.date));
    expect(services.size).toBe(8);
    expect(dates.size).toBe(30);
    expect(rows).toHaveLength(240);
  });

  it('moves the 2026-10-19 "Payments-API" row to web-gateway', () => {
    const wg = rows.find((r) => r.date === '2026-10-19' && r.service === 'web-gateway');
    expect(wg.requests).toBe(588035);
    const pay = rows.find((r) => r.date === '2026-10-19' && r.service === 'payments-api');
    expect(pay.requests).toBe(95398);
  });

  it('reports each rough edge it found', () => {
    const counts = Object.fromEntries(
      ['duplicate', 'relabeled', 'negative-cost', 'missing-p95', 'unsorted'].map((t) => [t, byType(issues, t).length]),
    );
    expect(counts).toEqual({ duplicate: 1, relabeled: 1, 'negative-cost': 1, 'missing-p95': 2, unsorted: 1 });
  });
});
