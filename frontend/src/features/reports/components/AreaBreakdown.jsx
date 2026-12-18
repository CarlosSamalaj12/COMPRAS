import { Building2 } from 'lucide-react';

export function AreaBreakdown({ byArea }) {
  return (
    <div className="card report-card">
      <div className="card-heading">
        <div>
          <h2>Pedidos por área</h2>
          <p>Total solicitado y cuántos se entregaron.</p>
        </div>
      </div>

      {byArea.length === 0 ? (
        <p className="report-empty-note">No hay pedidos en el periodo seleccionado.</p>
      ) : (
        <ul className="area-breakdown">
          {byArea.map((row) => {
            const rate = row.total > 0 ? Math.round((row.delivered / row.total) * 100) : 0;
            return (
              <li key={row.areaName}>
                <div className="area-breakdown-top">
                  <span className="area-breakdown-name">
                    <Building2 size={15} aria-hidden="true" /> {row.areaName}
                  </span>
                  <span className="area-breakdown-numbers">
                    <strong>{row.total}</strong> pedidos · {row.delivered} entregados
                  </span>
                </div>
                <div className="progress-track progress-track-sm" aria-hidden="true">
                  <div className="progress-fill" style={{ width: `${rate}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
