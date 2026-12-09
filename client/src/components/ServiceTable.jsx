import { change, compact, ms, pct, usd } from '../format.js';
import StatusTag from './StatusTag.jsx';
import Sparkline from './Sparkline.jsx';

// Change vs last week sits next to the value. It only gets color when it is
// bad enough to be on the watch list; otherwise it stays quiet.
function Delta({ ratio, warnAt }) {
  if (ratio == null) return null;
  const tone = ratio >= warnAt ? 'delta-bad' : 'delta-quiet';
  return <span className={`delta ${tone}`}>{change(ratio)}</span>;
}

export default function ServiceTable({ services, focus, onFocus, recentFrom }) {
  const credits = services.flatMap((s) => s.daily.filter((d) => d.cost < 0).map((d) => ({ ...d, service: s.service })));
  const anyMissingP95 = services.some((s) => s.p95MissingDays > 0);
  return (
    <section className="card" aria-labelledby="table-title">
      <div className="card-head">
        <h2 id="table-title">Every service</h2>
        <p className="muted">Totals for the selected dates; arrows compare this week with the week before.</p>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Service</th>
              <th>Status</th>
              <th className="num">Requests</th>
              <th className="num">Error rate</th>
              <th className="num">p95</th>
              <th className="num">Cost</th>
              <th className="spark-col">Daily error rate</th>
            </tr>
          </thead>
          <tbody>
            {services.map((s) => (
              <tr key={s.service} className={focus === s.service ? 'is-focus' : ''}>
                <td>
                  <button type="button" className="link strong" onClick={() => onFocus(s.service)}
                    title={`${s.region} · show in the trend charts`}>
                    {s.service}
                  </button>
                </td>
                <td><StatusTag status={s.status} /></td>
                <td className="num">{compact(s.requests)}</td>
                <td className="num">
                  {pct(s.errorRate)} <Delta ratio={s.ratios.errorRate} warnAt={1.2} />
                </td>
                <td className="num">
                  {ms(s.p95)}
                  {s.p95MissingDays > 0 && <sup title={`${s.p95MissingDays} day(s) without p95 left out`}>†</sup>}{' '}
                  <Delta ratio={s.ratios.p95} warnAt={1.15} />
                </td>
                <td className="num">
                  {usd(s.cost, 0)}
                  {s.negativeCostDays > 0 && <sup title="Includes a negative cost, kept as a possible refund">*</sup>}
                </td>
                <td className="spark-col">
                  <Sparkline daily={s.daily} recentFrom={recentFrom} width={96} height={22} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {services.length === 0 && <p className="empty">No services match these filters.</p>}
      {(credits.length > 0 || anyMissingP95) && (
        <p className="footnote">
          {credits.map((c) => (
            <span key={c.service + c.date}>
              * {c.service} includes {usd(c.cost)} on {c.date}, kept as a possible refund.{' '}
            </span>
          ))}
          {anyMissingP95 && '† Days with no p95 are left out of the average.'}
        </p>
      )}
    </section>
  );
}
