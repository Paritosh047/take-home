const SIZES = [20, 50, 100];

export default function Pager({ total, page, pages, pageSize, onPage, onPageSize }) {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <nav className="pager" aria-label="Pages of daily rows">
      <span className="muted">
        Rows {first}–{last} of {total}
      </span>
      <div className="pager-controls">
        <button type="button" className="ghost sm" onClick={() => onPage(1)} disabled={page <= 1} aria-label="First page">
          «
        </button>
        <button type="button" className="ghost sm" onClick={() => onPage(page - 1)} disabled={page <= 1}>
          ‹ Prev
        </button>
        <span className="pager-pos">
          Page <strong>{page}</strong> of {pages}
        </span>
        <button type="button" className="ghost sm" onClick={() => onPage(page + 1)} disabled={page >= pages}>
          Next ›
        </button>
        <button type="button" className="ghost sm" onClick={() => onPage(pages)} disabled={page >= pages} aria-label="Last page">
          »
        </button>
      </div>
      <label className="pager-size">
        <span className="muted">Rows per page</span>
        <select className="select sm" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
          {SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
    </nav>
  );
}
