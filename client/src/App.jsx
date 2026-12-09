import { useEffect, useMemo, useState } from 'react';
import { getJSON } from './api.js';
import { dateSpan } from './format.js';
import Filters from './components/Filters.jsx';
import Kpis from './components/Kpis.jsx';
import AttentionQueue from './components/AttentionQueue.jsx';
import TrendCharts from './components/TrendCharts.jsx';
import ServiceTable from './components/ServiceTable.jsx';
import DataNotes from './components/DataNotes.jsx';
import DailyRows from './components/DailyRows.jsx';
import ViewTabs from './components/ViewTabs.jsx';

function useDebounced(value, delay = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

function Headline({ summary, service }) {
  if (!summary) return <h1>Good morning.</h1>;
  const { services, kpis } = summary;
  if (services.length === 0) return <h1>Nothing matches those filters.</h1>;
  if (services.every((s) => s.status === 'unknown')) {
    return <h1>Not enough history to compare weeks for this range.</h1>;
  }
  const names = kpis.attention.services;
  if (service) {
    const s = services.find((x) => x.service === service);
    const verdict = { attention: 'needs a look today.', watch: 'is worth keeping an eye on.', ok: 'looks fine this week.' };
    return (
      <h1>
        <em>{service}</em> {verdict[s?.status] ?? 'has nothing to compare yet.'}
      </h1>
    );
  }
  if (names.length === 0) {
    return (
      <h1>
        Good morning. <em>Nothing</em> needs you today.
      </h1>
    );
  }
  return (
    <h1>
      Good morning. <em>{names.length === 1 ? names[0] : `${names.length} services`}</em>{' '}
      {names.length === 1 ? 'needs' : 'need'} a look today.
    </h1>
  );
}

export default function App() {
  const [meta, setMeta] = useState(null);
  const [issues, setIssues] = useState([]);
  const [filters, setFilters] = useState({ service: '', from: '', to: '' });
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const [summary, setSummary] = useState(null);
  const [usage, setUsage] = useState(null);
  const [focus, setFocus] = useState(null);
  const [view, setView] = useState('overview');
  // Paging resets to page 1 whenever the filters or search change.
  const filterKey = JSON.stringify({ ...filters, q });
  const [paging, setPaging] = useState({ key: '', page: 1, pageSize: 20 });
  const page = paging.key === filterKey ? paging.page : 1;
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getJSON('/api/meta'), getJSON('/api/data-quality')])
      .then(([m, dq]) => {
        setMeta(m);
        setIssues(dq.issues);
        setFilters((f) => ({ ...f, from: m.dates.min, to: m.dates.max }));
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!filters.from) return;
    const ctrl = new AbortController();
    const params = { ...filters, q };
    setLoading(true);
    getJSON('/api/summary', params, ctrl.signal)
      .then((s) => {
        setSummary(s);
        setError(null);
        setLoading(false);
      })
      .catch((e) => {
        if (e.name !== 'AbortError') {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => ctrl.abort();
  }, [filters, q]);

  useEffect(() => {
    if (!filters.from) return;
    const ctrl = new AbortController();
    getJSON('/api/usage', { ...filters, q, page, pageSize: paging.pageSize }, ctrl.signal)
      .then(setUsage)
      .catch((e) => e.name !== 'AbortError' && setError(e.message));
    return () => ctrl.abort();
  }, [filters, q, page, paging.pageSize]);

  // Which service the trend charts show: the filtered one, else the one picked
  // in the table, else the first that needs a look, else the first listed.
  const focusService = useMemo(() => {
    if (!summary || summary.services.length === 0) return null;
    const has = (name) => summary.services.find((s) => s.service === name);
    return (
      has(filters.service) || has(focus) || has(summary.kpis.attention.services[0]) || summary.services[0]
    );
  }, [summary, filters.service, focus]);

  const reset = () => {
    setFilters({ service: '', from: meta.dates.min, to: meta.dates.max });
    setSearch('');
    setFocus(null);
  };

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Morning check · service usage</p>
        <Headline summary={summary} service={filters.service} />
        {summary && (
          <p className="lede">
            {meta?.services.length} services · {dateSpan(summary.range.from, summary.range.to)} · this week (
            {dateSpan(summary.window.recent.from, summary.window.recent.to)}) vs the week before
          </p>
        )}
      </header>

      <ViewTabs
        view={view}
        onChange={setView}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'data', label: 'Data & fixes', count: issues.length ? `${issues.length} fixes` : null },
        ]}
      />

      {meta && (
        <Filters
          meta={meta}
          filters={filters}
          onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
          search={search}
          onSearch={setSearch}
          onReset={reset}
          loading={loading}
        />
      )}

      {error && (
        <div className="banner" role="alert">
          Couldn't load the numbers: {error}
        </div>
      )}

      {summary && view === 'overview' && (
        <main id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" className={loading ? 'is-loading' : ''}>
          <Kpis summary={summary} />
          <AttentionQueue summary={summary} onFocus={setFocus} focus={focusService?.service} />
          {focusService && (
            <TrendCharts
              service={focusService}
              window={summary.window}
              services={summary.services}
              onPick={setFocus}
              locked={Boolean(filters.service)}
            />
          )}
          <ServiceTable
            services={summary.services}
            focus={focusService?.service}
            onFocus={setFocus}
            recentFrom={summary.window.recent.from}
          />
          <p className="foot">
            {issues.length} fixes were made to the raw file before any of these numbers were worked out.{' '}
            <button type="button" className="link" onClick={() => setView('data')}>
              See what changed →
            </button>
          </p>
        </main>
      )}

      {view === 'data' && (
        <main id="panel-data" role="tabpanel" aria-labelledby="tab-data">
          <DataNotes issues={issues} />
          <DailyRows
            usage={usage}
            search={q}
            onPage={(p) => setPaging({ ...paging, key: filterKey, page: p })}
            onPageSize={(s) => setPaging({ key: filterKey, page: 1, pageSize: s })}
          />
        </main>
      )}

      <footer className="foot">
        Error rate = errors ÷ requests. p95 = average of daily p95 values; days without one are skipped. Built from{' '}
        <code>service-usage.json</code>.
      </footer>
    </div>
  );
}
