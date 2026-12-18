import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  History,
  Pencil,
  PlusCircle,
  Search,
  Settings2,
  ShoppingBasket,
  SlidersHorizontal,
  Truck,
  X,
  XCircle
} from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Pagination } from '../../../components/Pagination.jsx';
import { EmptyState, ErrorState, LoadingBlock } from '../../../components/StateViews.jsx';
import { formatDate, initials, localDateInput, pluralize, shiftDateOnly } from '../../../utils/format.js';
import { useActivityLog } from '../hooks/useActivityLog.js';

const CATEGORY_TABS = [
  { value: '', label: 'Todo' },
  { value: 'requests', label: 'Solicitudes' },
  { value: 'status', label: 'Estados y entregas' },
  { value: 'daily', label: 'Compras del día' },
  { value: 'config', label: 'Configuración' },
  { value: 'admin', label: 'Administración' }
];

function iconForAction(action, category) {
  if (action === 'request.created') return PlusCircle;
  if (action === 'request.delivery_updated') return Truck;
  if (action === 'request.status_changed') return ArrowLeftRight;
  if (action === 'archive_config.updated') return SlidersHorizontal;
  if (action === 'daily.completed') return CheckCircle2;
  if (action === 'daily.cancelled' || action.endsWith('.deleted')) return XCircle;
  if (action.endsWith('.updated')) return Pencil;
  if (category === 'daily') return ShoppingBasket;
  if (category === 'admin') return Settings2;
  return History;
}

function localDayKey(iso) {
  if (!iso) return 'sin-fecha';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return localDateInput(date);
}

function formatDayHeading(dayKey, today, yesterday) {
  const shortDate = formatDate(dayKey, { withYear: false });
  if (dayKey === today) return `Hoy · ${shortDate}`;
  if (dayKey === yesterday) return `Ayer · ${shortDate}`;
  return formatDate(dayKey, { withYear: true });
}

function formatClock(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function ActivityLogView() {
  const today = localDateInput();
  const yesterday = shiftDateOnly(today, -1);

  const [category, setCategory] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { status, data, error, reload } = useActivityLog({
    category,
    search,
    from: range.from,
    to: range.to,
    page
  });

  const items = data?.items || [];
  const counts = data?.counts || null;
  const totalAll = useMemo(
    () => (counts ? Object.values(counts).reduce((sum, count) => sum + count, 0) : null),
    [counts]
  );

  const groupedByDay = useMemo(() => {
    const groups = [];
    const map = new Map();
    for (const entry of items) {
      const key = localDayKey(entry.createdAt);
      if (!map.has(key)) {
        const group = { key, label: formatDayHeading(key, today, yesterday), entries: [] };
        map.set(key, group);
        groups.push(group);
      }
      map.get(key).entries.push(entry);
    }
    return groups;
  }, [items, today, yesterday]);

  const applyRange = (days) => {
    setPage(1);
    if (days === null) setRange({ from: '', to: '' });
    else if (days === 0) setRange({ from: today, to: today });
    else setRange({ from: shiftDateOnly(today, -(days - 1)), to: today });
  };

  const isToday = range.from === today && range.to === today;
  const isLast7 = range.from === shiftDateOnly(today, -6) && range.to === today;
  const isLast30 = range.from === shiftDateOnly(today, -29) && range.to === today;
  const isAllDates = !range.from && !range.to;
  const hasFilters = Boolean(category || search || range.from || range.to);

  return (
    <div className="audit-view">
      <div className="audit-controls">
        <div className="search-box req-search-box">
          <Search size={18} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            className="search-input req-search-input"
            placeholder="Buscar por usuario, folio, producto o acción…"
            aria-label="Buscar en bitácora de actividad"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          {searchInput ? (
            <button
              type="button"
              className="req-search-clear"
              onClick={() => setSearchInput('')}
              aria-label="Limpiar búsqueda"
            >
              <X size={15} />
            </button>
          ) : null}
        </div>

        <div className="audit-date-presets" role="group" aria-label="Filtrar bitácora por fecha">
          <button
            type="button"
            className={`preset-chip ${isToday ? 'is-active' : ''}`}
            onClick={() => applyRange(0)}
          >
            Hoy
          </button>
          <button
            type="button"
            className={`preset-chip ${isLast7 ? 'is-active' : ''}`}
            onClick={() => applyRange(7)}
          >
            7 días
          </button>
          <button
            type="button"
            className={`preset-chip ${isLast30 ? 'is-active' : ''}`}
            onClick={() => applyRange(30)}
          >
            30 días
          </button>
          <button
            type="button"
            className={`preset-chip ${isAllDates ? 'is-active' : ''}`}
            onClick={() => applyRange(null)}
          >
            Todo
          </button>
        </div>
      </div>

      <div className="filter-scroll" role="group" aria-label="Filtrar bitácora por módulo">
        {CATEGORY_TABS.map((tab) => {
          const active = category === tab.value;
          const count =
            counts === null ? null : tab.value === '' ? totalAll : counts[tab.value] || 0;
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              className={`filter-chip ${active ? 'is-active' : ''}`}
              onClick={() => {
                setCategory(tab.value);
                setPage(1);
              }}
              aria-pressed={active}
            >
              <span>{tab.label}</span>
              {count !== null ? <span className="filter-count">{count}</span> : null}
            </button>
          );
        })}
      </div>

      {status === 'loading' && !data ? <LoadingBlock label="Cargando bitácora de actividad…" /> : null}
      {status === 'error' && !data ? <ErrorState error={error} onRetry={reload} /> : null}

      {data && items.length === 0 ? (
        <EmptyState
          icon={History}
          title={hasFilters ? 'Sin movimientos con esos filtros' : 'Aún no hay movimientos registrados'}
          message={
            hasFilters
              ? 'Prueba limpiando los filtros o ampliando el rango de fechas.'
              : 'Cada nueva solicitud, cambio de estado, entrega parcial, edición o compra del día aparecerá aquí automáticamente.'
          }
          action={
            hasFilters ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCategory('');
                  setSearchInput('');
                  setRange({ from: '', to: '' });
                  setPage(1);
                }}
              >
                Limpiar filtros
              </Button>
            ) : null
          }
        />
      ) : null}

      {groupedByDay.length > 0 ? (
        <div className="audit-groups">
          {groupedByDay.map((group) => (
            <section key={group.key} className="audit-day-group">
              <div className="audit-day-head">
                <h2>{group.label}</h2>
                <span>{pluralize(group.entries.length, 'evento')}</span>
              </div>

              <ul className="audit-list">
                {group.entries.map((entry) => {
                  const Icon = iconForAction(entry.action, entry.category);
                  const tone = entry.tone || 'neutral';
                  return (
                    <li key={entry.id} className="audit-card">
                      <span className={`audit-icon tone-bg-soft-${tone}`} aria-hidden="true">
                        <Icon size={18} />
                      </span>

                      <div className="audit-card-body">
                        <h3 className="audit-card-title">{entry.title}</h3>

                        {entry.changeSummary ? (
                          <span className={`audit-change-pill tone-${tone}`}>
                            {entry.changeSummary}
                          </span>
                        ) : null}

                        {entry.details ? <p className="audit-card-details">{entry.details}</p> : null}

                        <div className="audit-card-footer">
                          <span className="audit-actor">
                            <span className={`audit-avatar tone-bg-soft-${tone}`} aria-hidden="true">
                              {initials(entry.actorName)}
                            </span>
                            <span>{entry.actorName}</span>
                          </span>
                          <time className="audit-time">{formatClock(entry.createdAt)}</time>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      {data?.pagination ? (
        <Pagination
          page={data.pagination.page}
          totalPages={data.pagination.totalPages}
          total={data.pagination.total}
          onPrevious={() => setPage((current) => Math.max(1, current - 1))}
          onNext={() => setPage((current) => Math.min(data.pagination.totalPages, current + 1))}
        />
      ) : null}
    </div>
  );
}
