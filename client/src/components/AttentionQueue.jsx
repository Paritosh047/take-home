import { ms, pct, times } from '../format.js';
import StatusTag from './StatusTag.jsx';
import Sparkline from './Sparkline.jsx';

const METRIC = {
  errorRate: { name: 'Error rate', fmt: pct },
  p95: { name: 'p95 latency', fmt: ms },
};

// Like a review queue: what needs a person, with the evidence attached.
export default function AttentionQueue({ summary, onFocus, focus }) {
  const flagged = summary.services.filter((s) => s.status === 'attention' || s.status === 'watch');
  const fine = summary.services.filter((s) => s.status === 'ok');
  const unknown = summary.services.filter((s) => s.status === 'unknown');

  return (
    <section className="card" aria-labelledby="queue-title">
      <div className="card-head">
        <h2 id="queue-title">What needs you</h2>
        <p className="muted">Flagged when error rate rises 1.5× or p95 rises 1.3× week over week.</p>
      </div>

      {flagged.length === 0 && fine.length > 0 && <p className="empty">Nothing is getting worse. Go get a coffee. ☕</p>}

      <ul className="queue">
        {flagged.map((s) => (
          <li key={s.service} className={`queue-item ${focus === s.service ? 'is-focus' : ''}`}>
            <div className="queue-main">
              <div className="queue-title">
                <strong>{s.service}</strong> <span className="muted">{s.region}</span> <StatusTag status={s.status} />
              </div>
              <ul className="evidence">
                {s.reasons.map((r) => (
                  <li key={r.metric}>
                    {METRIC[r.metric].name} <em>{times(r.ratio)}</em> the week before:{' '}
                    {METRIC[r.metric].fmt(r.baseline)} → <strong>{METRIC[r.metric].fmt(r.recent)}</strong>
                  </li>
                ))}
              </ul>
            </div>
            <div className="queue-side">
              <Sparkline daily={s.daily} recentFrom={summary.window.recent.from} />
              <button type="button" className="link" onClick={() => {
                  onFocus(s.service);
                  document.getElementById('trend-title')?.scrollIntoView({ behavior: 'smooth' });
                }}>
                See the trend ↓
              </button>
            </div>
          </li>
        ))}
      </ul>

      {fine.length > 0 && (
        <p className="fine">
          <StatusTag status="ok" /> {fine.map((s) => s.service).join(', ')}
        </p>
      )}
      {unknown.length > 0 && (
        <p className="fine">
          <StatusTag status="unknown" /> {unknown.map((s) => s.service).join(', ')}: pick an end date at least 14
          days into the data to compare weeks.
        </p>
      )}
    </section>
  );
}
