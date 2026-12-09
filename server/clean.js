// Turns the raw usage rows into one trustworthy row per service per day.
// Every change is recorded as an "issue" so the page can show what was done.
//
// Row shape out: { date, service, region, requests, errors, p95_ms, cost_usd, notes: string[] }
// Issue shape:   { type, date, service, message }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const isCount = (n) => Number.isFinite(n) && n >= 0;
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
const keyOf = (r) => `${r.date}|${r.service}`;
const fingerprint = (r) => JSON.stringify([r.date, r.service, r.region, r.requests, r.errors, r.p95_ms, r.cost_usd]);

function median(values) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function mostCommon(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function makeIssueLog() {
  const issues = [];
  const note = (type, r, message) => issues.push({ type, date: r?.date ?? null, service: r?.service ?? null, message });
  return { issues, note };
}

// Step 1: drop rows we cannot use; lowercase/trim service names.
function validateAndNormalize(raw, note) {
  const out = [];
  for (const r of raw) {
    const usable =
      r && isValidDate(r.date) && typeof r.service === 'string' && r.service.trim() && isCount(r.requests) && isCount(r.errors);
    if (!usable) {
      note('invalid', r, `Dropped a row with an unusable date, service or count: ${JSON.stringify(r)}`);
      continue;
    }
    out.push({
      date: r.date,
      service: r.service.trim().toLowerCase(),
      originalService: r.service,
      region: r.region,
      requests: r.requests,
      errors: r.errors,
      p95_ms: Number.isFinite(r.p95_ms) ? r.p95_ms : null,
      cost_usd: Number.isFinite(r.cost_usd) ? r.cost_usd : null,
      notes: [],
    });
  }
  return out;
}

// Step 2: identical rows are copies; keep one.
function dropExactDuplicates(rows, note) {
  const seen = new Set();
  return rows.filter((r) => {
    const fp = fingerprint(r);
    if (seen.has(fp)) {
      note('duplicate', r, `Removed an exact duplicate row for ${r.service} on ${r.date}.`);
      return false;
    }
    seen.add(fp);
    return true;
  });
}

// Step 3: a service with two different rows on one day. If another service is
// missing that day, in the same region, and one row's volume fits it better
// than its own label, the row was mislabeled: move it. Otherwise keep the row
// closest to the service's usual volume.
function resolveConflicts(rows, note) {
  const groups = new Map();
  for (const r of rows) groups.set(keyOf(r), [...(groups.get(keyOf(r)) || []), r]);

  const services = [...new Set(rows.map((r) => r.service))];
  const typical = {};
  const homeRegion = {};
  for (const s of services) {
    const unambiguous = rows.filter((r) => r.service === s && groups.get(keyOf(r)).length === 1);
    typical[s] = median(unambiguous.map((r) => r.requests));
    homeRegion[s] = mostCommon(unambiguous.map((r) => r.region));
  }
  const misfit = (r, s) => (typical[s] ? Math.abs(Math.log(Math.max(r.requests, 1) / typical[s])) : Infinity);

  const out = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.push(group[0]);
      continue;
    }
    const { date, service } = group[0];
    const present = new Set(rows.filter((r) => r.date === date).map((r) => r.service));
    let rest = [...group];
    for (const missing of services.filter((s) => !present.has(s))) {
      if (rest.length < 2) break;
      const best = rest
        .filter((r) => r.region === homeRegion[missing] && misfit(r, missing) < misfit(r, service))
        .sort((a, b) => misfit(a, missing) - misfit(b, missing))[0];
      if (!best) continue;
      rest = rest.filter((r) => r !== best);
      const moved = { ...best, service: missing, notes: [...best.notes, 'relabeled'] };
      out.push(moved);
      note(
        'relabeled',
        moved,
        `A row labeled "${best.originalService}" on ${date} was moved to ${missing}: ${service} already had a row that day, ` +
          `${missing} had none, and its ${fmtInt(best.requests)} requests match ${missing} (typically ~${fmtInt(typical[missing])}), ` +
          `not ${service} (~${fmtInt(typical[service])}).`,
      );
    }
    rest.sort((a, b) => misfit(a, service) - misfit(b, service));
    out.push(rest[0]);
    for (const extra of rest.slice(1)) {
      note('conflict', extra, `Dropped a second, different row for ${service} on ${date} (${fmtInt(extra.requests)} requests); kept the one closer to its usual volume.`);
    }
  }
  return out;
}

// Step 4: values we keep as they are, but mark so nobody is surprised.
function flagKeptValues(rows, note) {
  for (const r of rows) {
    if (r.originalService !== r.service && !r.notes.includes('relabeled')) {
      note('renamed', r, `Service name "${r.originalService}" normalized to "${r.service}".`);
    }
    if (r.p95_ms === null) {
      r.notes.push('missing-p95');
      note('missing-p95', r, `No p95 latency for ${r.service} on ${r.date}. Shown as "no data" and left out of latency averages.`);
    }
    if (r.cost_usd !== null && r.cost_usd < 0) {
      r.notes.push('negative-cost');
      note(
        'negative-cost',
        r,
        `Cost for ${r.service} on ${r.date} is −$${Math.abs(r.cost_usd).toFixed(2)}. Kept as-is because it may be a refund or credit; it lowers that service's cost total.`,
      );
    }
  }
}

// Step 5: order by date, then service.
function sortRows(rows, note) {
  if (rows.some((r, i) => i > 0 && r.date < rows[i - 1].date)) {
    note('unsorted', null, 'Some rows arrived out of date order; all rows are sorted by date, then service.');
  }
  return [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
}

export function cleanUsage(raw) {
  const { issues, note } = makeIssueLog();
  const valid = validateAndNormalize(raw, note);
  const unique = dropExactDuplicates(valid, note);
  const sorted = sortRows(unique, note);
  const resolved = resolveConflicts(sorted, note);
  flagKeptValues(resolved, note);
  const rows = resolved
    .sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service))
    .map(({ originalService, ...r }) => r);
  return { rows, issues };
}
