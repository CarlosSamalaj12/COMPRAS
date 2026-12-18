import { STATUS_META } from '../../../utils/constants.js';

export function StatusBreakdown({ byStatus, onSelectStatus, activeStatus = '' }) {
  const max = Math.max(1, ...byStatus.map((row) => row.total));

  return (
    <div className="card report-card">
      <div className="card-heading">
        <div>
          <h2>Pedidos por estado</h2>
          <p>Toca un estado para filtrar el listado de abajo.</p>
        </div>
      </div>
      <ul className="breakdown-list">
        {byStatus.map((row) => {
          const meta = STATUS_META[row.status] || { tone: 'neutral', short: row.status };
          const isActive = activeStatus === row.status;
          return (
            <li key={row.status}>
              <button
                type="button"
                className={`breakdown-row ${isActive ? 'is-active' : ''}`.trim()}
                onClick={() => onSelectStatus(isActive ? '' : row.status)}
                aria-pressed={isActive}
                title={`Filtrar por ${row.status}`}
              >
                <span className="breakdown-label">
                  <span className={`tone-dot tone-bg-${meta.tone}`} aria-hidden="true" />
                  <span>{row.status}</span>
                </span>
                <span className="breakdown-bar" aria-hidden="true">
                  <span className={`breakdown-fill tone-bg-${meta.tone}`} style={{ width: `${(row.total / max) * 100}%` }} />
                </span>
                <span className="breakdown-count">{row.total}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
