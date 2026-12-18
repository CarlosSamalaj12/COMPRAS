import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Package,
  PackageCheck,
  ShieldAlert,
  XCircle
} from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { DateInput } from '../../../components/DateInput.jsx';
import { Field } from '../../../components/Field.jsx';
import { Select } from '../../../components/Select.jsx';
import { EmptyState, ErrorState, LoadingBlock } from '../../../components/StateViews.jsx';
import { toast } from '../../../store/toastStore.js';
import { REQUEST_STATUS, STATUS_LIST, STATUS_OPTIONS } from '../../../utils/constants.js';
import { localDateInput, pluralize, shiftDateOnly } from '../../../utils/format.js';
import { useDepartmentReport } from '../hooks/useDepartmentReport.js';
import { reportsApi } from '../services/reportsService.js';
import { ReportRequestRow } from './ReportRequestRow.jsx';

const EMPTY_FILTERS = { from: '', to: '', areaId: '', status: '' };

function rangePreset(days) {
  const today = localDateInput();
  if (days === null) return { from: '', to: '' };
  if (days === 0) return { from: today, to: today };
  return { from: shiftDateOnly(today, -(days - 1)), to: today };
}

export function DepartmentReportView() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [exporting, setExporting] = useState('');
  const { status, data, error, reload } = useDepartmentReport(filters);

  const today = localDateInput();
  const isToday = filters.from === today && filters.to === today;
  const isLast7 = filters.from === shiftDateOnly(today, -6) && filters.to === today;
  const isLast30 = filters.from === shiftDateOnly(today, -29) && filters.to === today;
  const isAllDates = !filters.from && !filters.to;

  const setFilter = (field, value) => setFilters((prev) => ({ ...prev, [field]: value }));
  const applyPreset = (days) => setFilters((prev) => ({ ...prev, ...rangePreset(days) }));

  const handleExport = async (format) => {
    if (exporting) return;
    setExporting(format);
    try {
      const { filename } = await reportsApi.downloadDepartmentExport(format, filters);
      toast.success(`Archivo descargado: ${filename}`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo exportar el informe.');
    } finally {
      setExporting('');
    }
  };

  const selectedArea = data?.scopeArea || null;
  const departments = data?.departments || [];
  const totals = data?.totals || null;
  const items = data?.items || [];

  return (
    <div className="dept-report">
      <div className="card filters-card">
        <div className="dept-toolbar-top">
          <div className="filters-presets" role="group" aria-label="Rangos rápidos">
            <button type="button" className={`preset-chip ${isToday ? 'is-active' : ''}`} onClick={() => applyPreset(0)}>
              Hoy
            </button>
            <button type="button" className={`preset-chip ${isLast7 ? 'is-active' : ''}`} onClick={() => applyPreset(7)}>
              7 días
            </button>
            <button type="button" className={`preset-chip ${isLast30 ? 'is-active' : ''}`} onClick={() => applyPreset(30)}>
              30 días
            </button>
            <button type="button" className={`preset-chip ${isAllDates ? 'is-active' : ''}`} onClick={() => applyPreset(null)}>
              Todo
            </button>
          </div>

          <div className="dept-export-actions">
            <Button
              size="sm"
              variant="secondary"
              className="dept-export-btn is-excel"
              loading={exporting === 'excel'}
              disabled={Boolean(exporting) || !data}
              onClick={() => handleExport('excel')}
            >
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span>{selectedArea ? `Excel · ${selectedArea.name}` : 'Exportar Excel'}</span>
            </Button>
            <Button
              size="sm"
              className="dept-export-btn is-pdf"
              loading={exporting === 'pdf'}
              disabled={Boolean(exporting) || !data}
              onClick={() => handleExport('pdf')}
            >
              <FileText size={16} aria-hidden="true" />
              <span>{selectedArea ? `PDF · ${selectedArea.name}` : 'Exportar PDF'}</span>
            </Button>
          </div>
        </div>

        <div className="dept-filters-grid">
          <Field label="Desde" htmlFor="dept-from">
            <DateInput
              id="dept-from"
              value={filters.from}
              max={filters.to || undefined}
              placeholder="Inicio"
              onChange={(value) => setFilter('from', value)}
            />
          </Field>
          <Field label="Hasta" htmlFor="dept-to">
            <DateInput
              id="dept-to"
              value={filters.to}
              min={filters.from || undefined}
              placeholder="Hoy"
              onChange={(value) => setFilter('to', value)}
            />
          </Field>
          <Field label="Estado" htmlFor="dept-status">
            <Select
              id="dept-status"
              value={filters.status}
              onChange={(event) => setFilter('status', event.target.value)}
              placeholder="Todos los estados"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      {selectedArea ? (
        <div className="dept-drill-header">
          <button
            type="button"
            className="dept-back-btn"
            onClick={() => setFilter('areaId', '')}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Todos los departamentos</span>
          </button>
          <span className="dept-drill-pill">
            <Building2 size={14} aria-hidden="true" />
            <span>{selectedArea.name}</span>
          </span>
        </div>
      ) : null}

      {status === 'loading' && !data ? <LoadingBlock label="Calculando informe por departamento…" /> : null}
      {status === 'error' && !data ? <ErrorState error={error} onRetry={reload} /> : null}

      {data && totals ? (
        <>
          <div className="dept-kpi-grid">
            <div className="dept-kpi-card">
              <span className="dept-kpi-icon tone-bg-soft-teal">
                <Building2 size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>{totals.totalRequests}</strong>
                <span>{selectedArea ? 'Solicitudes' : `${departments.length} deptos · sol.`}</span>
              </div>
            </div>
            <div className="dept-kpi-card">
              <span className="dept-kpi-icon tone-bg-soft-cyan">
                <Package size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>{totals.totalUnits}</strong>
                <span>Unid. ({totals.totalProducts} prod.)</span>
              </div>
            </div>
            <div className="dept-kpi-card">
              <span className="dept-kpi-icon tone-bg-soft-green">
                <PackageCheck size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>{totals.byStatus[REQUEST_STATUS.ENTREGADO] || 0}</strong>
                <span>Entregadas ({totals.deliveryRate}%)</span>
              </div>
            </div>
            <div className="dept-kpi-card">
              <span className="dept-kpi-icon tone-bg-soft-dark">
                <XCircle size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>{totals.byStatus[REQUEST_STATUS.CANCELADO] || 0}</strong>
                <span>Canceladas</span>
              </div>
            </div>
            <div className="dept-kpi-card">
              <span className="dept-kpi-icon tone-bg-soft-red">
                <ShieldAlert size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>{totals.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0}</strong>
                <span>No autorizadas</span>
              </div>
            </div>
          </div>

          {!selectedArea ? (
            departments.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="Sin datos en este periodo"
                message="No hay solicitudes registradas con los filtros seleccionados."
                action={
                  filters.from || filters.to || filters.status ? (
                    <Button variant="secondary" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
                      Limpiar filtros
                    </Button>
                  ) : null
                }
              />
            ) : (
              <>
                <div className="dept-cards-grid">
                  {departments.map((dept) => (
                    <button
                      key={`${dept.areaId ?? 'del'}-${dept.areaName}`}
                      type="button"
                      className="dept-card"
                      onClick={() => (dept.areaId != null ? setFilter('areaId', String(dept.areaId)) : null)}
                      disabled={dept.areaId == null}
                    >
                      <div className="dept-card-top">
                        <div className="dept-card-name">
                          <span className="dept-card-icon" aria-hidden="true">
                            <Building2 size={17} />
                          </span>
                          <div>
                            <h3>{dept.areaName}</h3>
                            <p>
                              {pluralize(dept.totalRequests, 'solicitud', 'solicitudes')} · {dept.totalProducts} prod. ({dept.totalUnits} u.)
                            </p>
                          </div>
                        </div>
                        {dept.areaId != null ? (
                          <span className="dept-card-arrow" aria-hidden="true">
                            <ChevronRight size={18} />
                          </span>
                        ) : null}
                      </div>

                      <div className="dept-card-progress">
                        <div className="dept-card-progress-copy">
                          <span>Tasa de entrega</span>
                          <strong>{dept.deliveryRate}%</strong>
                        </div>
                        <div className="progress-track progress-track-sm">
                          <div className="progress-fill" style={{ width: `${dept.deliveryRate}%` }} />
                        </div>
                      </div>

                      <div className="dept-status-pills">
                        {STATUS_LIST.map((st) => {
                          const count = dept.byStatus[st.value] || 0;
                          if (count === 0) return null;
                          return (
                            <span key={st.value} className={`dept-st-pill tone-${st.tone}`}>
                              <span className="status-dot" aria-hidden="true" />
                              <span>{st.short}: <strong>{count}</strong></span>
                            </span>
                          );
                        })}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="card dept-matrix-card">
                  <div className="card-heading">
                    <div>
                      <h2>Tabla comparativa por departamento</h2>
                      <p>Toca cualquier fila para ver el informe detallado de ese departamento.</p>
                    </div>
                  </div>

                  <div className="dept-matrix-scroll">
                    <table className="dept-matrix-table">
                      <thead>
                        <tr>
                          <th>Departamento</th>
                          <th>Sol.</th>
                          <th>Prod.</th>
                          <th>Unid.</th>
                          <th>No Proc.</th>
                          <th>Cotiz.</th>
                          <th>Tráns.</th>
                          <th>Bodega</th>
                          <th>Parcial</th>
                          <th>Entreg.</th>
                          <th>Cancel.</th>
                          <th>No Aut.</th>
                          <th>% Ent.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {departments.map((dept) => (
                          <tr
                            key={`${dept.areaId ?? 'del'}-${dept.areaName}`}
                            className={dept.areaId != null ? 'is-clickable' : undefined}
                            onClick={() => (dept.areaId != null ? setFilter('areaId', String(dept.areaId)) : null)}
                          >
                            <td className="dept-col-name">{dept.areaName}</td>
                            <td><strong>{dept.totalRequests}</strong></td>
                            <td>{dept.totalProducts}</td>
                            <td>{dept.totalUnits}</td>
                            <td>{dept.byStatus[REQUEST_STATUS.NO_PROCESADO] || 0}</td>
                            <td>{dept.byStatus[REQUEST_STATUS.EN_COTIZACION] || 0}</td>
                            <td>{dept.byStatus[REQUEST_STATUS.EN_TRANSITO] || 0}</td>
                            <td>{dept.byStatus[REQUEST_STATUS.EN_BODEGA] || 0}</td>
                            <td>{dept.byStatus[REQUEST_STATUS.ENTREGA_PARCIAL] || 0}</td>
                            <td className="dept-col-green">{dept.byStatus[REQUEST_STATUS.ENTREGADO] || 0}</td>
                            <td className="dept-col-dark">{dept.byStatus[REQUEST_STATUS.CANCELADO] || 0}</td>
                            <td className="dept-col-red">{dept.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0}</td>
                            <td><strong>{dept.deliveryRate}%</strong></td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td>TOTAL</td>
                          <td>{totals.totalRequests}</td>
                          <td>{totals.totalProducts}</td>
                          <td>{totals.totalUnits}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.NO_PROCESADO] || 0}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.EN_COTIZACION] || 0}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.EN_TRANSITO] || 0}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.EN_BODEGA] || 0}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.ENTREGA_PARCIAL] || 0}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.ENTREGADO] || 0}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.CANCELADO] || 0}</td>
                          <td>{totals.byStatus[REQUEST_STATUS.NO_AUTORIZADO] || 0}</td>
                          <td>{totals.deliveryRate}%</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </>
            )
          ) : (
            <>
              <div className="card dept-status-detail-card">
                <div className="card-heading">
                  <div>
                    <h2>Desglose por estado · {selectedArea.name}</h2>
                    <p>Toca un estado para filtrar el listado inferior.</p>
                  </div>
                </div>
                <div className="dept-status-grid">
                  {STATUS_LIST.map((st) => {
                    const count = totals.byStatus[st.value] || 0;
                    const active = filters.status === st.value;
                    return (
                      <button
                        key={st.value}
                        type="button"
                        className={`dept-status-box tone-${st.tone} ${active ? 'is-active' : ''}`}
                        onClick={() => setFilter('status', active ? '' : st.value)}
                      >
                        <span className="dept-status-box-top">
                          <span className="status-dot" aria-hidden="true" />
                          <span>{st.short}</span>
                        </span>
                        <strong>{count}</strong>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card report-list-card">
                <div className="card-heading">
                  <div>
                    <h2>Solicitudes de {selectedArea.name}</h2>
                    <p>
                      {data.filteredTotal} {data.filteredTotal === 1 ? 'solicitud' : 'solicitudes'}
                      {filters.status ? ` en estado “${filters.status}”` : ''}.
                    </p>
                  </div>
                </div>

                {items.length === 0 ? (
                  <EmptyState
                    icon={Building2}
                    title="Sin solicitudes con ese filtro"
                    message="Limpia el filtro de estado o amplía el rango de fechas."
                    action={
                      filters.status ? (
                        <Button variant="secondary" size="sm" onClick={() => setFilter('status', '')}>
                          Ver todos los estados
                        </Button>
                      ) : null
                    }
                  />
                ) : (
                  <ul className="report-list">
                    {items.map((request) => (
                      <ReportRequestRow key={request.id} request={request} />
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
