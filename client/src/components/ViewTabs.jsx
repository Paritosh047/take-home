export default function ViewTabs({ view, onChange, tabs }) {
  return (
    <nav className="tabs" role="tablist" aria-label="Views">
      {tabs.map((t) => (
        <button
          key={t.id}
          id={`tab-${t.id}`}
          type="button"
          role="tab"
          aria-selected={view === t.id}
          aria-controls={`panel-${t.id}`}
          className={`tab ${view === t.id ? 'is-active' : ''}`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.count && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </nav>
  );
}
