# Morning check

The page an operations lead opens first: thirty days of usage for eight services,
boiled down to *what needs you today*, with the evidence next to it.

```
npm start
```

Then open <http://localhost:3000>. That one command installs dependencies, builds the
React page and starts the Express server. Needs Node 22.12 or newer.

```
npm test        # 39 tests: data cleaning, analysis, API (including pagination)
npm run dev     # hot-reload page on :5173 (run `npm run serve` alongside for the API)
```

**On Vercel:** import the repo as is. `vercel.json` builds the page into `dist/` and runs the
same Express app as one serverless function (`api/index.js`) for every `/api/*` request.

## What the page shows

Two tabs, so the morning view stays short.

**Overview**, what to act on:

1. **A one-line verdict.** "Good morning. *search* needs a look today."
2. **Three numbers** that answer "what do I fix first?"
   - **Services that need a look:** how many, and which.
   - **Error rate this week:** across everything in view, and the change from last week.
   - **Biggest p95 slowdown:** which service slowed down most compared with its own last week.
3. **What needs you.** One card per service that is getting worse, each listing the change
   that triggered it (e.g. *error rate 3.2× the week before: 0.84% → 2.70%*) and a sparkline.
   Every other service is listed as "Looks fine" in one line.
4. **Trend charts** for one service: error rate and p95, with this week shaded and last
   week's average dashed. Each measure gets its own chart, so there's never a second y-axis.
5. **Every service** in one table: requests, error rate and p95, each with its change vs last
   week (colored only when it's bad enough to watch), plus cost. Click a name to chart it.
   "Looks fine" is drawn quietly so the one red flag stands out.

**Data & fixes**, what's behind the numbers:

- **What we did to the data:** every fix, in plain words (see below).
- **Daily rows:** the cleaned rows, 20, 50 or 100 to a page, with badges on anything unusual.
  Paging happens in the API, and changing a filter goes back to page 1.

Filters: service, date range (from/to), and search.

- **Search on service or region** narrows the whole page to the services that match.
- **Search on a date** (`10-19`) narrows only the daily rows; the summary keeps every
  service and its full history, so the week-over-week comparison still works.

## How "getting worse" is decided

The 7 days ending on the selected end date are compared with the 7 days before.

- **Needs a look:** error rate up **1.5×** or more, or p95 up **1.3×** or more.
- **Keep an eye on:** error rate up 1.2× or more, or p95 up 1.15× or more.
- **Not enough data:** either week has fewer than 5 days of data.

Why a full week against a full week: traffic drops about 40% every weekend. Day against day,
or a window that isn't a multiple of 7 days, would raise a false alarm every Monday. A test
checks that a service with a weekend dip and a steady error rate is not flagged.

On this data only **search** is flagged: error rate 3.2× (0.84% → 2.70%) and p95 3.2×
(331 → 1,059 ms). Every other service is within ±6% of its previous week.

Definitions:
- **Error rate** = errors ÷ requests, summed over the window, so busy days count for more.
- **p95** = the average of daily p95 values. Days with no p95 are skipped, not counted as 0.

## The data's rough edges, and what I did

| What I found | What I did |
|---|---|
| `payments-api` on 2026-10-12 appears twice, identical | Removed the copy |
| A row on 2026-10-19 labeled `Payments-API` (wrong case). `payments-api` already had its own row that day, `web-gateway` had none, and the row's numbers (588k requests, 46 ms p95, $147) are web-gateway's | Moved it to `web-gateway`. The rule only fires when a service has two different rows on one day, another service in the same region is missing that day, and the row's volume fits the missing service better than its own label. Otherwise the extra row is dropped and reported |
| `search` on 2026-10-09 has cost **−$130.28** | **Kept as-is** and flagged: it may be a refund or credit. It lowers search's cost total, which the table footnotes |
| `p95_ms` is `null` for `media-resize` on 10-05 and `auth-api` on 10-15 | Kept as `null`: shown as "no data", a gap in the chart, and left out of averages |
| Two rows out of date order (around 10-25/26) | Sorted by date, then service |
| Service names | Trimmed and lowercased everywhere |
| (defensive) Unparseable dates, non-numeric counts | Dropped and reported. None in this file; covered by tests |

All of this lives in [`server/clean.js`](server/clean.js) as a single pure function. It
returns the cleaned rows plus a list of issues, which the page shows under "What we did to
the data" and the API serves at `/api/data-quality`.

## API

All endpoints take optional `service`, `from`, `to` (YYYY-MM-DD) and `q` (search). Bad dates,
`from` after `to`, or an unknown service return `400` with a readable message.

| Endpoint | Returns |
|---|---|
| `GET /api/meta` | The services and the data's date span |
| `GET /api/summary` | The headline numbers, a status for each service with the reasons, daily series, totals |
| `GET /api/usage` | The cleaned daily rows, filtered, with `total`. Add `page` and `pageSize` (1–500, default 25) to get one page plus `page`, `pageSize`, `pages`. A page past the end returns no rows, not an error |
| `GET /api/data-quality` | Every fix made to the raw file |

## Layout

```
server/clean.js      raw rows → clean rows + issues (pure, tested)
server/analyze.js    filtering, weekly comparison, flags, KPIs (pure, tested)
server/app.js        Express routes + query validation (tested over HTTP)
server/index.js      loads service-usage.json, starts the server
client/src/          React page (Vite); components/ holds one file per section, plus Pager and ViewTabs
tests/               Vitest: clean, analyze, api
```

## How I checked my work

- Profiled the raw file first: duplicates, rows per day, names, nulls, negative values,
  ordering. Every rough edge in the table above has a test against the real file, plus a
  small synthetic test that shows the rule working on its own.
- Checked the flag thresholds against the actual ratios for all eight services before
  settling on them. Search is at 3.2×; the next highest is 1.06×.
- Ran the page in a browser and went through it: each filter, an early end date (every
  service correctly says "not enough data"), searching a region, a date and nonsense, and
  the empty states. That pass turned up four problems, all fixed:
  - a date search wiped out the weekly comparison
  - "Nothing needs you" showed when only one service was selected
  - a 1.0× change was labeled a "slowdown"
  - smoothed chart lines suggested values that aren't in the data

## One thing I'd change

**The baseline.** Comparing this week with last week is simple to explain, but it understates
a problem that started partway through last week. Search began degrading around **Oct 21**, so
last week already includes three bad days:

- **vs last week:** 3.2× on both error rate and p95, which is what the page shows
- **vs Oct 1–20:** 4.4× on error rate and 4.3× on p95

I'd use a longer, robust baseline: the median of the same weekday over the previous three
weeks. I'd also have the page say *when* the change started ("search has been getting worse
since Oct 21"), which is the first thing someone on call will ask.

## Where I stopped

- No dark mode, and filters aren't kept in the URL, so a filtered view can't be shared as a link.
- The data is read once at startup; there's no reload or database.
- Tests cover the data handling and the API, not the React components.
- The trend charts' service picker is as wide as its longest name, which leaves a gap after shorter names.

See [NOTES.md](NOTES.md) for an idea taken from frty2's products.
