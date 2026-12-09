import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanUsage } from '../server/clean.js';
import { createApp } from '../server/app.js';

let server;
let base;

beforeAll(async () => {
  const raw = JSON.parse(readFileSync(new URL('../service-usage.json', import.meta.url), 'utf8'));
  const app = createApp(cleanUsage(raw));
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

const get = async (path) => {
  const res = await fetch(base + path);
  return { status: res.status, body: await res.json() };
};

describe('API', () => {
  it('GET /api/meta lists the 8 clean services and the date span', async () => {
    const { status, body } = await get('/api/meta');
    expect(status).toBe(200);
    expect(body.services.map((s) => s.service)).toHaveLength(8);
    expect(body.services.map((s) => s.service)).not.toContain('Payments-API');
    expect(body.dates).toEqual({ min: '2026-10-01', max: '2026-10-30' });
  });

  it('GET /api/usage filters by service and date range', async () => {
    const { body } = await get('/api/usage?service=search&from=2026-10-20&to=2026-10-22');
    expect(body.rows.map((r) => r.date)).toEqual(['2026-10-20', '2026-10-21', '2026-10-22']);
  });

  it('GET /api/summary defaults to the full range and flags search', async () => {
    const { body } = await get('/api/summary');
    expect(body.range).toMatchObject({ from: '2026-10-01', to: '2026-10-30' });
    expect(body.kpis.attention.services).toEqual(['search']);
  });

  it('GET /api/data-quality lists every fix', async () => {
    const { body } = await get('/api/data-quality');
    expect(body.issues.map((i) => i.type)).toContain('relabeled');
    expect(body.issues.map((i) => i.type)).toContain('negative-cost');
  });

  it('rejects a malformed date with 400', async () => {
    const { status, body } = await get('/api/summary?from=yesterday');
    expect(status).toBe(400);
    expect(body.error).toMatch(/from/);
  });

  it('rejects a range that ends before it starts', async () => {
    const { status } = await get('/api/usage?from=2026-10-20&to=2026-10-10');
    expect(status).toBe(400);
  });

  it('rejects an unknown service with 400', async () => {
    const { status, body } = await get('/api/summary?service=nope');
    expect(status).toBe(400);
    expect(body.error).toMatch(/nope/);
  });

  it('returns 404 JSON for unknown API paths', async () => {
    const { status } = await get('/api/nothing-here');
    expect(status).toBe(404);
  });
});

describe('API search', () => {
  it('applies ?q and tolerates it being repeated', async () => {
    const { status, body } = await get('/api/usage?q=eu-west&q=ignored');
    expect(status).toBe(200);
    expect(new Set(body.rows.map((r) => r.service))).toEqual(new Set(['reports']));
  });
});

describe('API search keeps week-over-week comparisons intact', () => {
  it('a date search narrows daily rows but keeps every service, with full history, in the summary', async () => {
    const usage = await get('/api/usage?q=10-19');
    expect(usage.body.rows).toHaveLength(8);
    const summary = await get('/api/summary?q=10-19');
    expect(summary.body.services).toHaveLength(8);
    expect(summary.body.kpis.attention.services).toEqual(['search']);
  });

  it('a region search narrows the summary to the services in it', async () => {
    const { body } = await get('/api/summary?q=eu-west');
    expect(body.services.map((s) => s.service)).toEqual(['reports']);
  });
});

describe('API pagination of daily rows', () => {
  it('returns everything, with a total, when no page is asked for', async () => {
    const { body } = await get('/api/usage');
    expect(body.rows).toHaveLength(240);
    expect(body.total).toBe(240);
  });

  it('returns one page and the paging details', async () => {
    const all = (await get('/api/usage')).body.rows;
    const { body } = await get('/api/usage?page=2&pageSize=20');
    expect(body).toMatchObject({ total: 240, page: 2, pageSize: 20, pages: 12 });
    expect(body.rows).toEqual(all.slice(20, 40));
  });

  it('pages after filtering, and the last page can be short', async () => {
    const { body } = await get('/api/usage?service=search&page=2&pageSize=25');
    expect(body).toMatchObject({ total: 30, pages: 2 });
    expect(body.rows).toHaveLength(5);
  });

  it('returns an empty page, not an error, past the end', async () => {
    const { status, body } = await get('/api/usage?page=99&pageSize=20');
    expect(status).toBe(200);
    expect(body.rows).toEqual([]);
    expect(body.pages).toBe(12);
  });

  it('rejects a page or page size that is not a sensible whole number', async () => {
    for (const qs of ['page=0', 'page=abc', 'pageSize=0', 'pageSize=1000', 'page=1.5']) {
      const { status } = await get(`/api/usage?${qs}`);
      expect(status, qs).toBe(400);
    }
  });
});
