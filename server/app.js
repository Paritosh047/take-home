import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { filterRows, servicesMatching, summarize } from './analyze.js';
import { isValidDate } from './clean.js';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));

class BadRequest extends Error {}

// Reads ?service, ?q, ?from, ?to; fills in the data's own date span when missing.
// A repeated parameter (?q=a&q=b) arrives as an array; use the first value.
const one = (v) => (Array.isArray(v) ? v[0] : v);

function parseFilters(query, meta) {
  const service = one(query.service);
  const q = one(query.q);
  const from = one(query.from) || meta.dates.min;
  const to = one(query.to) || meta.dates.max;
  for (const [name, value] of Object.entries({ from, to })) {
    if (!isValidDate(value)) {
      throw new BadRequest(`"${name}" must be a date like 2026-10-01, got "${value}".`);
    }
  }
  if (from > to) throw new BadRequest(`"from" (${from}) is after "to" (${to}).`);
  if (service && !meta.services.some((s) => s.service === service)) {
    throw new BadRequest(`Unknown service "${service}".`);
  }
  return { service: service || undefined, q: q || undefined, from, to };
}

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 500;

// ?page and ?pageSize are optional; without either, every row is returned.
function parsePaging(query) {
  const rawPage = one(query.page);
  const rawSize = one(query.pageSize);
  if (rawPage === undefined && rawSize === undefined) return null;
  const toInt = (name, value, fallback, max) => {
    if (value === undefined) return fallback;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > max) {
      throw new BadRequest(`"${name}" must be a whole number from 1 to ${max}, got "${value}".`);
    }
    return n;
  };
  return {
    page: toInt('page', rawPage, 1, Number.MAX_SAFE_INTEGER),
    pageSize: toInt('pageSize', rawSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

export function createApp({ rows, issues }) {
  const dates = rows.map((r) => r.date);
  const meta = {
    services: [...new Map(rows.map((r) => [r.service, { service: r.service, region: r.region }])).values()].sort((a, b) =>
      a.service.localeCompare(b.service),
    ),
    dates: { min: dates.reduce((a, b) => (a < b ? a : b)), max: dates.reduce((a, b) => (a > b ? a : b)) },
  };

  const app = express();

  app.get('/api/meta', (req, res) => res.json(meta));

  app.get('/api/usage', (req, res) => {
    const f = parseFilters(req.query, meta);
    const paging = parsePaging(req.query);
    const matched = filterRows(rows, f);
    if (!paging) return res.json({ rows: matched, total: matched.length });
    const { page, pageSize } = paging;
    res.json({
      rows: matched.slice((page - 1) * pageSize, page * pageSize),
      total: matched.length,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(matched.length / pageSize)),
    });
  });

  // Summary needs history before "from" for the week-over-week baseline, so
  // dates are applied inside summarize(); search picks services, not rows.
  app.get('/api/summary', (req, res) => {
    const f = parseFilters(req.query, meta);
    const scoped = servicesMatching(filterRows(rows, { service: f.service }), f.q);
    res.json(summarize(scoped, { from: f.from, to: f.to }));
  });

  app.get('/api/data-quality', (req, res) => res.json({ issues }));

  app.use('/api', (req, res) => res.status(404).json({ error: `No such endpoint: ${req.path}` }));

  // The built React page, when present.
  if (existsSync(DIST)) {
    app.use(express.static(DIST));
    app.use((req, res) => res.sendFile('index.html', { root: DIST }));
  }

  app.use((err, req, res, next) => {
    if (err instanceof BadRequest) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side.' });
  });

  return app;
}
