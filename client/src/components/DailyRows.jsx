import { int, ms, pct, usd } from '../format.js';
import Pager from './Pager.jsx';

const BADGE = { relabeled: 'relabeled', 'missing-p95': 'no p95', 'negative-cost': 'possible refund' };

export default function DailyRows({ usage, search, onPage, onPageSize }) {
  if (!usage) return null;
  const { rows, total, page, pages, pageSize } = usage;
  return (
    <section className="card" aria-labelledby="rows-title">
      <div className="card-head">
        <h2 id="rows-title">Daily rows</h2>
        <p className="muted">
          The cleaned rows every number is built from{search ? `, matching “${search}”` : ''}.
        </p>
      </div>
      <div className="table-wrap">
        <table className="table compact fixed">
          <colgroup>
            <col style={{ width: '11%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '17%' }} />
          </colgroup>
          <thead>
            <tr>
              <th>Date</th>
              <th>Service</th>
              <th>Region</th>
              <th className="num">Requests</th>
              <th className="num">Errors</th>
              <th className="num">Error rate</th>
              <th className="num">p95</th>
              <th className="num">Cost</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.date}-${r.service}`}>
                <td>{r.date}</td>
                <td>{r.service}</td>
                <td className="muted">{r.region}</td>
                <td className="num">{int(r.requests)}</td>
                <td className="num">{int(r.errors)}</td>
                <td className="num">{pct(r.requests ? r.errors / r.requests : null)}</td>
                <td className={`num ${r.p95_ms == null ? 'muted' : ''}`}>{ms(r.p95_ms)}</td>
                <td className="num">{usd(r.cost_usd)}</td>
                <td>
                  {r.notes.map((n) => (
                    <span key={n} className="badge">
                      {BADGE[n] || n}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total === 0 ? (
        <p className="empty">No rows match these filters.</p>
      ) : (
        <Pager total={total} page={page} pages={pages} pageSize={pageSize} onPage={onPage} onPageSize={onPageSize} />
      )}
    </section>
  );
}
