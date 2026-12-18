import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  ShoppingBasket,
  X
} from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { EmptyState, ErrorState, LoadingBlock } from '../components/StateViews.jsx';
import { DailyShoppingEditModal } from '../features/dailyShopping/components/DailyShoppingEditModal.jsx';
import { DailyShoppingItemRow } from '../features/dailyShopping/components/DailyShoppingItemRow.jsx';
import { useDailyShopping } from '../features/dailyShopping/hooks/useDailyShopping.js';
import { dailyShoppingApi } from '../features/dailyShopping/services/dailyShoppingService.js';
import { toast } from '../store/toastStore.js';
import { formatDate, localDateInput, parseDateOnly, pluralize, shiftDateOnly } from '../utils/format.js';

const EMPTY_FORM = { title: '', quantity: '', notes: '' };

function formatPillDate(dateStr) {
  const parsed = parseDateOnly(dateStr);
  if (!parsed) return dateStr;
  const raw = new Intl.DateTimeFormat('es', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }).format(parsed);
  return raw.charAt(0).toUpperCase() + raw.slice(1).replace(/\./g, '');
}

function DailyActionSheet({ item, onClose, onToggle, onEdit, onCancel, onReactivate }) {
  useEffect(() => {
    if (!item) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [item, onClose]);

  if (!item) return null;

  const cancelled = Boolean(item.cancelled);
  const completed = Boolean(item.completed);

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <section className="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="daily-action-title">
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="daily-action-title" className="sheet-title">
              {item.title}
            </h2>
            <p className="sheet-subtitle">
              {item.quantity ? `${item.quantity} · ` : ''}
              {cancelled ? 'Cancelada' : completed ? 'Comprada' : 'Pendiente'}
            </p>
          </div>
          <button type="button" className="icon-btn icon-btn-ghost" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </header>

        <div className="sheet-body daily-sheet-actions">
          {!cancelled ? (
            <button
              type="button"
              className="daily-sheet-btn"
              onClick={() => {
                onClose();
                onToggle(item);
              }}
            >
              <Check size={18} aria-hidden="true" />
              <span>{completed ? 'Marcar como pendiente' : 'Marcar como comprada'}</span>
            </button>
          ) : null}

          <button
            type="button"
            className="daily-sheet-btn"
            onClick={() => {
              onClose();
              onEdit(item);
            }}
          >
            <Pencil size={18} aria-hidden="true" />
            <span>Editar producto, cantidad o nota</span>
          </button>

          {cancelled ? (
            <button
              type="button"
              className="daily-sheet-btn is-brand"
              onClick={() => {
                onClose();
                onReactivate(item);
              }}
            >
              <RotateCcw size={18} aria-hidden="true" />
              <span>Reactivar compra</span>
            </button>
          ) : (
            <button
              type="button"
              className="daily-sheet-btn is-danger"
              onClick={() => {
                onClose();
                onCancel(item);
              }}
            >
              <Ban size={18} aria-hidden="true" />
              <span>Cancelar compra</span>
            </button>
          )}
        </div>
      </section>
    </div>,
    document.body
  );
}

export function DailyShoppingPage() {
  const today = localDateInput();
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState('pending');
  const [showExtras, setShowExtras] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [adding, setAdding] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [actionTarget, setActionTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const dateInputRef = useRef(null);

  const { status, data, error, reload, refresh, setData } = useDailyShopping(date);
  const isPastDate = date < today;

  useEffect(() => {
    setForm(EMPTY_FORM);
    setFormError('');
    setShowExtras(false);
    setActionTarget(null);
    setCancelTarget(null);
    setEditingItem(null);
    setFilter(date < today ? 'all' : 'pending');
  }, [date, today]);

  const setField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setFormError('');
  };

  const handleAdd = async (event) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setFormError('Escribe qué se necesita comprar.');
      return;
    }

    setAdding(true);
    try {
      await dailyShoppingApi.create({
        title,
        quantity: form.quantity.trim(),
        notes: form.notes.trim(),
        date
      });
      setForm(EMPTY_FORM);
      setFormError('');
      setShowExtras(false);
      if (filter !== 'pending' && filter !== 'all') setFilter('pending');
      refresh();
    } catch (requestError) {
      setFormError(requestError?.message || 'No se pudo agregar la compra.');
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (item) => {
    if (togglingId != null || item.cancelled) return;
    const nextCompleted = !item.completed;
    setTogglingId(item.id);

    setData((previous) => {
      if (!previous) return previous;
      const items = previous.items.map((entry) =>
        entry.id === item.id ? { ...entry, completed: nextCompleted } : entry
      );
      const completed = items.filter((entry) => entry.completed).length;
      const cancelled = items.filter((entry) => entry.cancelled).length;
      return { ...previous, items, completed, cancelled, pending: items.length - completed - cancelled };
    });

    try {
      await dailyShoppingApi.update(item.id, { completed: nextCompleted });
      refresh();
      toast.success(
        nextCompleted ? `“${item.title}” marcada como comprada.` : `“${item.title}” volvió a pendientes.`,
        {
          duration: 4200,
          action: {
            label: 'Deshacer',
            onClick: () => {
              void dailyShoppingApi.update(item.id, { completed: !nextCompleted }).then(() => refresh());
            }
          }
        }
      );
    } catch (requestError) {
      toast.error(requestError?.message || 'No se pudo actualizar la compra.');
      refresh();
    } finally {
      setTogglingId(null);
    }
  };

  const handleSetCancelled = async (item, cancelled) => {
    if (!item || cancelling) return;
    setCancelling(true);
    try {
      await dailyShoppingApi.update(item.id, { cancelled });
      setCancelTarget(null);
      toast.success(cancelled ? `“${item.title}” cancelada.` : `“${item.title}” reactivada.`);
      refresh();
    } catch (requestError) {
      toast.error(requestError?.message || 'No se pudo actualizar la compra.');
    } finally {
      setCancelling(false);
    }
  };

  const handleSaveEdit = async (payload) => {
    if (!editingItem || savingEdit) return;
    setSavingEdit(true);
    try {
      await dailyShoppingApi.update(editingItem.id, payload);
      setEditingItem(null);
      toast.success('Compra actualizada.');
      refresh();
    } catch (requestError) {
      toast.error(requestError?.message || 'No se pudo editar la compra.');
    } finally {
      setSavingEdit(false);
    }
  };

  const items = data?.items || [];
  const pending = data?.pending ?? 0;
  const completed = data?.completed ?? 0;
  const cancelled = data?.cancelled ?? 0;
  const total = data?.total ?? 0;
  const activeTotal = Math.max(0, total - cancelled);
  const progress = activeTotal > 0 ? Math.round((completed / activeTotal) * 100) : 0;

  const visibleItems = useMemo(() => {
    if (filter === 'pending') return items.filter((item) => !item.completed && !item.cancelled);
    if (filter === 'completed') return items.filter((item) => item.completed);
    if (filter === 'cancelled') return items.filter((item) => item.cancelled);
    return items;
  }, [items, filter]);

  const statusTag = isPastDate
    ? { label: 'Solo consulta', className: 'is-muted' }
    : activeTotal > 0 && pending === 0
      ? { label: '¡Completado!', className: 'is-done' }
      : { label: 'En curso', className: 'is-active' };

  return (
    <>
      <header className="daily-v2-header">
        <div>
          <p className="eyebrow req-desktop-eyebrow">Equipo de Compras</p>
          <h1>Compras del día</h1>
        </div>

        <div className="daily-date-bar">
          <div className="daily-date-pill" role="group" aria-label="Elegir fecha">
            <button
              type="button"
              className="daily-date-arrow"
              onClick={() => setDate((current) => shiftDateOnly(current, -1))}
              aria-label="Día anterior"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="daily-date-trigger">
              <CalendarDays size={15} aria-hidden="true" />
              <span>{formatPillDate(date)}</span>
              <input
                ref={dateInputRef}
                type="date"
                className="daily-date-native"
                value={date}
                onClick={(event) => {
                  try {
                    event.currentTarget.showPicker?.();
                  } catch {
                    // Fallback nativo en iOS/Safari.
                  }
                }}
                onChange={(event) => event.target.value && setDate(event.target.value)}
                aria-label={`Cambiar fecha, actual ${formatDate(date)}`}
              />
            </div>

            <button
              type="button"
              className="daily-date-arrow"
              onClick={() => setDate((current) => shiftDateOnly(current, 1))}
              aria-label="Día siguiente"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <button
            type="button"
            className={`daily-today-chip ${date === today ? 'is-today' : ''}`}
            onClick={() => setDate(today)}
            disabled={date === today}
          >
            Hoy
          </button>
        </div>
      </header>

      <section className="page-content daily-v2-layout">
        {isPastDate ? (
          <div className="alert alert-info daily-readonly-note">
            <Lock size={16} aria-hidden="true" />
            <span>Fecha pasada: solo consulta. Las compras nunca se eliminan.</span>
          </div>
        ) : null}

        <div className="daily-hero-card">
          <div className="daily-hero-top">
            <strong className="daily-hero-title">
              {completed} de {activeTotal} {activeTotal === 1 ? 'comprada' : 'compradas'} ({progress}%)
            </strong>
            <span className={`daily-hero-tag ${statusTag.className}`}>{statusTag.label}</span>
          </div>

          <div
            className="daily-hero-track"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div className="daily-hero-fill" style={{ width: `${progress}%` }} />
          </div>

          <div className="daily-hero-pills" aria-live="polite">
            <span className="daily-stat-pill is-pending">
              <span className="daily-stat-dot" aria-hidden="true" />
              {pluralize(pending, 'pendiente')}
            </span>
            <span className="daily-stat-pill is-done">
              <span className="daily-stat-dot" aria-hidden="true" />
              {pluralize(completed, 'comprada', 'compradas')}
            </span>
            {cancelled > 0 ? (
              <span className="daily-stat-pill is-cancelled">
                <span className="daily-stat-dot" aria-hidden="true" />
                {pluralize(cancelled, 'cancelada', 'canceladas')}
              </span>
            ) : null}
          </div>
        </div>

        {!isPastDate ? (
          <form className="daily-quick-card" onSubmit={handleAdd} noValidate>
            <div className="daily-quick-main">
              <input
                type="text"
                className={`daily-quick-input ${formError ? 'is-invalid' : ''}`}
                maxLength={160}
                placeholder="Agregar compra rápida…"
                aria-label="¿Qué se necesita comprar?"
                value={form.title}
                onChange={(event) => setField('title', event.target.value)}
                disabled={adding}
              />
              <button
                type="submit"
                className="daily-quick-submit"
                disabled={adding}
                aria-label="Agregar compra"
              >
                <Plus size={22} aria-hidden="true" />
              </button>
            </div>

            {formError ? (
              <p className="field-error" role="alert">
                {formError}
              </p>
            ) : null}

            <div className="daily-quick-toggle-row">
              <button
                type="button"
                className="daily-quick-toggle"
                onClick={() => setShowExtras((prev) => !prev)}
                aria-expanded={showExtras}
              >
                {showExtras ? <Minus size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                <span>{showExtras ? 'Ocultar cantidad y nota' : 'Cantidad y nota (opcional)'}</span>
              </button>
            </div>

            {showExtras ? (
              <div className="daily-quick-extras">
                <input
                  type="text"
                  className="input"
                  maxLength={40}
                  placeholder="Cantidad (ej. 2 bolsas)"
                  aria-label="Cantidad"
                  value={form.quantity}
                  onChange={(event) => setField('quantity', event.target.value)}
                  disabled={adding}
                />
                <input
                  type="text"
                  className="input"
                  maxLength={300}
                  placeholder="Nota (ej. urgente, proveedor…)"
                  aria-label="Nota opcional"
                  value={form.notes}
                  onChange={(event) => setField('notes', event.target.value)}
                  disabled={adding}
                />
              </div>
            ) : null}
          </form>
        ) : null}

        <div className="filter-scroll" role="group" aria-label="Filtrar compras del día">
          <button
            type="button"
            className={`filter-chip ${filter === 'pending' ? 'is-active' : ''}`}
            onClick={() => setFilter('pending')}
            aria-pressed={filter === 'pending'}
          >
            <span>Pendientes</span>
            <span className="filter-count">{pending}</span>
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'completed' ? 'is-active' : ''}`}
            onClick={() => setFilter('completed')}
            aria-pressed={filter === 'completed'}
          >
            <span>Compradas</span>
            <span className="filter-count">{completed}</span>
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'cancelled' ? 'is-active' : ''}`}
            onClick={() => setFilter('cancelled')}
            aria-pressed={filter === 'cancelled'}
          >
            <span>Canceladas</span>
            <span className="filter-count">{cancelled}</span>
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
          >
            <span>Todas</span>
            <span className="filter-count">{total}</span>
          </button>
        </div>

        {status === 'loading' && !data ? <LoadingBlock label="Cargando compras del día…" /> : null}
        {status === 'error' && !data ? <ErrorState error={error} onRetry={reload} /> : null}

        {data && total === 0 ? (
          <EmptyState
            icon={ShoppingBasket}
            title={date === today ? 'La lista de hoy está vacía' : 'Sin compras en esta fecha'}
            message={
              isPastDate
                ? 'No se anotaron compras puntuales en esta fecha.'
                : 'Escribe arriba lo primero que se necesite comprar y pulsa +. Todo el equipo lo verá al instante.'
            }
          />
        ) : null}

        {data && total > 0 && visibleItems.length === 0 ? (
          <EmptyState
            icon={filter === 'pending' && completed > 0 ? CheckCircle2 : ShoppingBasket}
            title={
              filter === 'pending' && completed > 0
                ? '¡Todo comprado por ahora!'
                : 'No hay compras en esta vista'
            }
            message={
              filter === 'pending' && completed > 0
                ? `Ya completaste ${pluralize(completed, 'compra', 'compras')} hoy.`
                : 'Cambia de filtro para ver las demás compras de esta fecha.'
            }
            action={
              <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
                Ver todas ({total})
              </Button>
            }
          />
        ) : null}

        {visibleItems.length > 0 ? (
          <ul className="daily-v2-list">
            {visibleItems.map((item) => (
              <DailyShoppingItemRow
                key={item.id}
                item={item}
                busy={togglingId === item.id}
                readOnly={isPastDate}
                onToggle={handleToggle}
                onOpenActions={setActionTarget}
              />
            ))}
          </ul>
        ) : null}
      </section>

      <DailyActionSheet
        item={actionTarget}
        onClose={() => setActionTarget(null)}
        onToggle={handleToggle}
        onEdit={setEditingItem}
        onCancel={setCancelTarget}
        onReactivate={(target) => handleSetCancelled(target, false)}
      />

      <DailyShoppingEditModal
        open={Boolean(editingItem)}
        item={editingItem}
        saving={savingEdit}
        onClose={() => (savingEdit ? null : setEditingItem(null))}
        onSave={handleSaveEdit}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="¿Cancelar esta compra?"
        message={
          cancelTarget
            ? `“${cancelTarget.title}” quedará registrada como cancelada en la lista del ${formatDate(cancelTarget.shoppingDate)}. No se eliminará del historial y podrás reactivarla si vuelve a ser necesaria.`
            : ''
        }
        confirmLabel="Sí, cancelar compra"
        variant="danger"
        loading={cancelling}
        onConfirm={() => handleSetCancelled(cancelTarget, true)}
        onCancel={() => (cancelling ? null : setCancelTarget(null))}
      />
    </>
  );
}
