const TITLES = {
  duplicate: 'Duplicate removed',
  relabeled: 'Mislabeled row moved',
  conflict: 'Conflicting row dropped',
  renamed: 'Name normalized',
  invalid: 'Unusable row dropped',
  'missing-p95': 'Latency missing',
  'negative-cost': 'Negative cost kept',
  unsorted: 'Rows re-ordered',
};

const ORDER = Object.keys(TITLES);

export default function DataNotes({ issues: raw }) {
  const issues = [...raw].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
  return (
    <section className="card" aria-labelledby="notes-title">
      <div className="card-head">
        <h2 id="notes-title">What we did to the data</h2>
        <p className="muted">
          {issues.length} rough edges found in the file. Every number on this page is built from the cleaned rows.
        </p>
      </div>
      <ul className="notes">
        {issues.map((i, n) => (
          <li key={n}>
            <span className={`note-kind kind-${i.type}`}>{TITLES[i.type] || i.type}</span>
            <span>{i.message}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
