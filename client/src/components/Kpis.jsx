import { change, ms, pct, times } from '../format.js';

function Tile({ label, value, sub, tone }) {
  return (
    <div className={`tile ${tone ? `tone-${tone}` : ''}`}>
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      <div className="tile-sub">{sub}</div>
    </div>
  );
}

const NOTHING_TO_COMPARE = 'No earlier week to compare';

export default function Kpis({ summary }) {
  const { attention, errorRate, worstP95 } = summary.kpis;
  const errUp = errorRate.change != null && errorRate.change >= 1.05;
  const comparable = summary.services.some((s) => s.status !== 'unknown');
  const slowed = worstP95 && worstP95.ratio >= 1.05;
  return (
    <section className="tiles" aria-label="Headline numbers">
      <Tile
        label="Services that need a look"
        value={comparable ? attention.count : '—'}
        tone={!comparable ? undefined : attention.count ? 'bad' : 'good'}
        sub={
          !comparable
            ? NOTHING_TO_COMPARE
            : attention.count
            ? attention.services.join(', ')
            : attention.watch.length
              ? `Keep an eye on ${attention.watch.join(', ')}`
              : 'All clear, week over week'
        }
      />
      <Tile
        label="Error rate this week"
        value={pct(errorRate.recent)}
        tone={errUp ? 'bad' : undefined}
        sub={
          errorRate.change == null ? (
            NOTHING_TO_COMPARE
          ) : (
            <>
              <strong>{change(errorRate.change)}</strong> vs the week before ({pct(errorRate.baseline)})
            </>
          )
        }
      />
      <Tile
        label="Biggest p95 slowdown"
        value={slowed ? worstP95.service : worstP95 ? 'None' : '—'}
        tone={slowed && worstP95.ratio >= 1.3 ? 'bad' : undefined}
        sub={
          !worstP95 ? (
            NOTHING_TO_COMPARE
          ) : slowed ? (
            <>
              <strong>{ms(worstP95.recent)}</strong>, {times(worstP95.ratio)} the week before ({ms(worstP95.baseline)})
            </>
          ) : (
            'Every p95 within 5% of the week before'
          )
        }
      />
    </section>
  );
}
