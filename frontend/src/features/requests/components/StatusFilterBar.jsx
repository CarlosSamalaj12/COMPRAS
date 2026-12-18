import { STATUS_LIST } from '../../../utils/constants.js';

/**
 * Filtro horizontal por estado.
 * Permite pasar un subconjunto `statuses` (por ejemplo solo activos o solo archivados).
 */
export function StatusFilterBar({
  value,
  onChange,
  counts = null,
  statuses = STATUS_LIST,
  showAll = true,
  allLabel = 'Todas'
}) {
  const total = counts
    ? statuses.reduce((sum, item) => sum + (counts[item.value] || 0), 0)
    : null;

  const chipClass = (active, tone = '') =>
    `filter-chip ${active ? 'is-active' : ''} ${tone ? `filter-chip-${tone}` : ''}`.trim();

  if (statuses.length === 0) return null;

  return (
    <div className="filter-scroll" role="group" aria-label="Filtrar por estado">
      {showAll ? (
        <button
          type="button"
          className={chipClass(value === '')}
          onClick={() => onChange('')}
          aria-pressed={value === ''}
        >
          <span>{allLabel}</span>
          {total !== null ? <span className="filter-count">{total}</span> : null}
        </button>
      ) : null}

      {statuses.map((item) => {
        const active = value === item.value;
        const count = counts ? counts[item.value] || 0 : null;
        return (
          <button
            key={item.value}
            type="button"
            className={chipClass(active, item.tone)}
            onClick={() => onChange(active ? '' : item.value)}
            aria-pressed={active}
          >
            <span className="filter-dot" aria-hidden="true" />
            <span>{item.short || item.value}</span>
            {count !== null ? <span className="filter-count">{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
