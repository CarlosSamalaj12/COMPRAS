import { useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Clock,
  FileSearch,
  History,
  Layers,
  PackageCheck,
  ShieldAlert,
  TrendingUp,
  XCircle
} from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { DateInput } from '../components/DateInput.jsx';
import { Field } from '../components/Field.jsx';
import { Select } from '../components/Select.jsx';
import { EmptyState, ErrorState, LoadingBlock } from '../components/StateViews.jsx';
import { ActivityLogView } from '../features/reports/components/ActivityLogView.jsx';
import { AreaBreakdown } from '../features/reports/components/AreaBreakdown.jsx';
import { DepartmentReportView } from '../features/reports/components/DepartmentReportView.jsx';
import { ReportRequestRow } from '../features/reports/components/ReportRequestRow.jsx';
import { StatusBreakdown } from '../features/reports/components/StatusBreakdown.jsx';
import { useReportSummary } from '../features/reports/hooks/useReportSummary.js';
import { useAsyncResource } from '../hooks/useAsyncResource.js';
import { useRealtime } from '../hooks/useSocket.jsx';
import { catalogApi } from '../services/catalogService.js';
import { SOCKET_EVENTS, STATUS_OPTIONS } from '../utils/constants.js';
import { formatDate, formatDateTime, localDateInput, shiftDateOnly } from '../utils/format.js';

const EMPTY_FILTERS = { from: '', to: '', areaId: '', status: '' };

function rangePreset(days) {
  const today = localDateInput();
  if (days === null) return { from: '', to: '' };
  if (days === 0) return { from: today, to: today };
  return { from: shiftDateOnly(today, -(days - 1)), to: today };
}

export function ReportsPage() {
  const [activeTab, setActiveTab] = useState('summary');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const { status, data, error, reload } = useReportSummary(filters);
  const areasResource = useAsyncResource(() => catalogApi.areas(), []);
  const areas = areasResource.data || [];
  useRealtime([SOCKET_EVENTS.AREA_CHANGED], () => areasResource.refresh());

  const today = localDateInput();
  const isToday = filters.from === today && filters.to === today;
  const isLast7 = filters.from === shiftDateOnly(today, -6) && filters.to === today;

  const setFilter = (field, value) => setFilters((previous) => ({ ...previous, [field]: value }));

  const applyPreset = (days) => {
    setFilters((previous) => ({ ...previous, ...rangePreset(days) }));
  };

  const clearFilters = () => setFilters(EMPTY_FILTERS);
  const hasFilters = Object.values(filters).some(Boolean);

  const metrics = data?.metrics;
  const metricCards = useMemo(
    () =>
      metrics
        ? [
            { label: 'Total solicitado', value: metrics.total, icon: Layers, tone: 'neutral', hint: 'Todas las solicitudes del periodo' },
            { label: 'Procesadas / autorizadas', value: metrics.procesadas, icon: TrendingUp, tone: 'teal', hint: 'En cotización, tránsito, bodega, parcial o entregadas' },
            { label: 'Pendientes', value: metrics.pendientes, icon: Clock, tone: 'amber', hint: 'Aún en “No Procesado”' },
            { label: 'Entregadas', value: metrics.entregadas, icon: PackageCheck, tone: 'green', hint: '“Entregado a Depto.”' },
            { label: 'Canceladas', value: metrics.canceladas, icon: XCircle, tone: 'dark', hint: '“Se Cancelo el pedido”' },
            { label: 'No autorizadas', value: metrics.noAutorizadas, icon: ShieldAlert, tone: 'red', hint: '“No Autorizado”' }
          ]
        : [],
    [metrics]
  );

  return (
    <>
      <header className="reports-v2-header">
        <div>
          <p className="eyebrow req-desktop-eyebrow">Reportería en tiempo real</p>
          <h1>Reportes de compras</h1>
        </div>
        <span className="reports-live-badge">
          <span className="live-dot" aria-hidden="true" />
          <span>En tiempo real</span>
        </span>
      </header>

      <section className="page-content">
        <div className="req-segmented reports-segmented reports-segmented-3" role="tablist" aria-label="Secciones de reportes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            className={`req-segment-btn ${activeTab === 'summary' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('summary')}
          >
            <BarChart3 size={15} aria-hidden="true" />
            <span>Resumen</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'departments'}
            className={`req-segment-btn ${activeTab === 'departments' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('departments')}
          >
            <Building2 size={15} aria-hidden="true" />
            <span>Por depto.</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'activity'}
            className={`req-segment-btn ${activeTab === 'activity' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('activity')}
          >
            <History size={15} aria-hidden="true" />
            <span>Bitácora</span>
          </button>
        </div>

        {activeTab === 'departments' ? (
          <DepartmentReportView />
        ) : activeTab === 'activity' ? (
          <ActivityLogView />
        ) : (
          <>
        <div className="card filters-card">
          <div className="filters-presets" role="group" aria-label="Rangos rápidos de fecha">
            <button type="button" className={`preset-chip ${isToday ? 'is-active' : ''}`} onClick={() => applyPreset(0)}>
              Hoy
            </button>
            <button type="button" className={`preset-chip ${isLast7 ? 'is-active' : ''}`} onClick={() => applyPreset(7)}>
              Últimos 7 días
            </button>
            <button type="button" className="preset-chip" onClick={() => applyPreset(30)}>
              Últimos 30 días
            </button>
            <button
              type="button"
              className={`preset-chip ${!filters.from && !filters.to ? 'is-active' : ''}`}
              onClick={() => applyPreset(null)}
            >
              Todo
            </button>
            {hasFilters ? (
              <button type="button" className="preset-chip preset-chip-clear" onClick={clearFilters}>
                Limpiar filtros
              </button>
            ) : null}
          </div>

          <div className="filters-grid">
            <Field label="Desde" htmlFor="report-from">
              <DateInput
                id="report-from"
                value={filters.from}
                max={filters.to || undefined}
                placeholder="Inicio"
                onChange={(value) => setFilter('from', value)}
              />
            </Field>
            <Field label="Hasta" htmlFor="report-to">
              <DateInput
                id="report-to"
                value={filters.to}
                min={filters.from || undefined}
                placeholder="Hoy"
                onChange={(value) => setFilter('to', value)}
              />
            </Field>
            <Field label="Área" htmlFor="report-area">
              <Select
                id="report-area"
                value={filters.areaId}
                onChange={(event) => setFilter('areaId', event.target.value)}
                placeholder="Todas las áreas"
              >
                {areas.map((area) => (
                  <option key={area.id} value={String(area.id)}>
                    {area.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Estado del listado" htmlFor="report-status">
              <Select
                id="report-status"
                value={filters.status}
                onChange={(event) => setFilter('status', event.target.value)}
                placeholder="Todos los estados"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        {status === 'loading' && !data ? <LoadingBlock label="Calculando reportes…" /> : null}
        {status === 'error' && !data ? <ErrorState error={error} onRetry={reload} /> : null}

        {data ? (
          <>
            <p className="report-live-note">
              <span className="live-dot" aria-hidden="true" /> Datos actualizados al {formatDateTime(data.generatedAt)}
              {data.filters.from || data.filters.to ? (
                <span>
                  {' '}
                  · Periodo: {data.filters.from ? formatDate(data.filters.from) : 'inicio'} –{' '}
                  {data.filters.to ? formatDate(data.filters.to) : 'hoy'}
                </span>
              ) : (
                <span> · Todo el historial</span>
              )}
            </p>

            <div className="metric-grid">
              {metricCards.map(({ label, value, icon: Icon, tone, hint }) => (
                <div key={label} className={`metric-card tone-border-${tone}`} title={hint}>
                  <span className={`metric-icon tone-bg-soft-${tone}`}>
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="metric-value">{value}</p>
                    <p className="metric-label">{label}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="report-columns">
              <StatusBreakdown
                byStatus={data.byStatus}
                activeStatus={filters.status}
                onSelectStatus={(value) => setFilter('status', value)}
              />
              <AreaBreakdown byArea={data.byArea} />
            </div>

            <div className="card report-list-card">
              <div className="card-heading">
                <div>
                  <h2>Listado de solicitudes</h2>
                  <p>
                    {data.filteredTotal} {data.filteredTotal === 1 ? 'solicitud' : 'solicitudes'}
                    {filters.status ? ` en estado “${filters.status}”` : ' con los filtros actuales'}
                    {data.filteredTotal > data.items.length ? ` · se muestran las ${data.items.length} más recientes` : ''}.
                  </p>
                </div>
              </div>

              {data.items.length === 0 ? (
                <EmptyState
                  icon={FileSearch}
                  title="Sin resultados"
                  message="No hay solicitudes que coincidan con los filtros elegidos."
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
                  {data.items.map((request) => (
                    <ReportRequestRow key={request.id} request={request} />
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : null}
          </>
        )}
      </section>
    </>
  );
}
