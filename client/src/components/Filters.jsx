export default function Filters({ meta, filters, onChange, search, onSearch, onReset, loading }) {
  const { min, max } = meta.dates;
  return (
    <form className="filters" onSubmit={(e) => e.preventDefault()} aria-label="Filters">
      <label>
        <span>Service</span>
        <select className="select" value={filters.service} onChange={(e) => onChange({ service: e.target.value })}>
          <option value="">All services</option>
          {meta.services.map((s) => (
            <option key={s.service} value={s.service}>
              {s.service}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>From</span>
        <input
          type="date"
          value={filters.from}
          min={min}
          max={filters.to || max}
          onChange={(e) => e.target.value && onChange({ from: e.target.value })}
        />
      </label>
      <label>
        <span>To</span>
        <input
          type="date"
          value={filters.to}
          min={filters.from || min}
          max={max}
          onChange={(e) => e.target.value && onChange({ to: e.target.value })}
        />
      </label>
      <label className="grow">
        <span>Search</span>
        <input
          type="search"
          placeholder="Service, region or date (e.g. ap-south, 10-21)"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </label>
      <button type="button" className="ghost" onClick={onReset}>
        Reset
      </button>
      <span className="loading" aria-live="polite">
        {loading ? 'Updating…' : ''}
      </span>
    </form>
  );
}
