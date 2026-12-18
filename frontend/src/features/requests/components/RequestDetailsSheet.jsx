import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  History,
  ImageOff,
  MapPin,
  PackageCheck,
  Phone,
  StickyNote,
  UserRound,
  X
} from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Spinner } from '../../../components/Spinner.jsx';
import { StatusBadge } from '../../../components/StatusBadge.jsx';
import { REQUEST_STATUS } from '../../../utils/constants.js';
import { formatDate, formatDateTime, resolveAssetUrl, truncate } from '../../../utils/format.js';
import { requestsApi } from '../services/requestsService.js';

export function RequestDetailsSheet({
  request,
  canManage = false,
  onClose,
  onOpenStatusPicker,
  onOpenPartialDelivery
}) {
  const open = Boolean(request);
  const [historyState, setHistoryState] = useState({ status: 'idle', items: [] });

  useEffect(() => {
    if (!open || !request?.id) return undefined;
    let cancelled = false;
    setHistoryState({ status: 'loading', items: [] });

    requestsApi
      .history(request.id)
      .then((items) => {
        if (!cancelled) setHistoryState({ status: 'success', items });
      })
      .catch(() => {
        if (!cancelled) setHistoryState({ status: 'error', items: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [open, request?.id, request?.status, request?.updatedAt]);

  useEffect(() => {
    if (!open) return undefined;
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
  }, [open, onClose]);

  if (!open) return null;

  const items =
    request.items?.length > 0
      ? request.items
      : [{ id: 'legacy', quantity: request.quantity, description: request.description, delivered: false }];
  const deliveredCount = items.filter((item) => item.delivered).length;
  const pendingCount = Math.max(0, items.length - deliveredCount);
  const isPartial = request.status === REQUEST_STATUS.ENTREGA_PARCIAL;
  const showDeliveryBadges = isPartial || deliveredCount > 0;
  const progress = items.length > 0 ? Math.round((deliveredCount / items.length) * 100) : 0;

  const photoUrls =
    request.photos?.length > 0 ? request.photos : request.photoUrl ? [request.photoUrl] : [];
  const photos = photoUrls.map(resolveAssetUrl).filter(Boolean);
  const hasSupplierOrNotes = Boolean(request.supplierContact || request.supplierDetails || request.notes);

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        className="sheet-panel sheet-panel-details"
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-details-title"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <div className="details-head-row">
              <h2 id="request-details-title" className="sheet-title">
                Solicitud #{request.id}
              </h2>
              <StatusBadge status={request.status} />
            </div>
            <p className="sheet-subtitle">
              {request.areaName} · Pedido el {formatDate(request.requestDate)}
            </p>
          </div>
          <button type="button" className="icon-btn icon-btn-ghost" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </header>

        <div className="sheet-body details-body">
          <section className="details-section">
            <div className="details-section-head">
              <h3 className="details-section-title">
                Listado de compras ({items.length} {items.length === 1 ? 'producto' : 'productos'})
              </h3>
              {canManage && isPartial ? (
                <button
                  type="button"
                  className="partial-link-btn"
                  onClick={() => {
                    onClose?.();
                    onOpenPartialDelivery?.(request);
                  }}
                >
                  Editar entrega
                </button>
              ) : null}
            </div>

            {showDeliveryBadges ? (
              <div className="details-delivery-summary">
                <div className="req-delivery-strip-top">
                  <span className="req-delivery-strip-label">
                    <PackageCheck size={14} aria-hidden="true" />
                    <span>
                      {deliveredCount} de {items.length} entregados
                      {pendingCount > 0 ? ` · ${pendingCount === 1 ? 'falta 1' : `faltan ${pendingCount}`}` : ' · Completo'}
                    </span>
                  </span>
                  <span className="req-delivery-pct">{progress}%</span>
                </div>
                <div className="req-delivery-bar" aria-hidden="true">
                  <div
                    className={`req-delivery-bar-fill ${pendingCount === 0 ? 'is-complete' : ''}`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            ) : null}

            <ul className="details-items-list">
              {items.map((item, index) => (
                <li
                  key={item.id ?? `item-${index}`}
                  className={`details-item-row ${showDeliveryBadges ? (item.delivered ? 'is-delivered' : 'is-missing') : ''}`.trim()}
                >
                  <div className="details-item-main">
                    <span className="request-qty">{item.quantity}×</span>
                    <div className="details-item-copy">
                      <span>{item.description}</span>
                      {item.delivered && item.deliveredAt ? (
                        <small>
                          Entregado {formatDateTime(item.deliveredAt)}
                          {item.deliveredByName ? ` · ${item.deliveredByName}` : ''}
                        </small>
                      ) : null}
                    </div>
                  </div>
                  {showDeliveryBadges ? (
                    <span className={`partial-item-state ${item.delivered ? 'is-delivered' : 'is-missing'}`}>
                      {item.delivered ? (
                        <>
                          <CheckCircle2 size={13} aria-hidden="true" />
                          <span>Entregado</span>
                        </>
                      ) : (
                        <>
                          <Circle size={12} aria-hidden="true" />
                          <span>Falta</span>
                        </>
                      )}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          <section className="details-section">
            <h3 className="details-section-title">Fotografías ({photos.length})</h3>
            {photos.length > 0 ? (
              <div className="details-photos">
                {photos.map((url, index) => (
                  <a
                    key={`${url}-${index}`}
                    className="details-photo-card"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Abrir fotografía ${index + 1} en tamaño completo`}
                  >
                    <img
                      src={url}
                      alt={truncate(items[0]?.description || `Fotografía ${index + 1}`, 60)}
                      loading="lazy"
                    />
                    <span className="details-photo-open" aria-hidden="true">
                      <ExternalLink size={13} />
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <p className="request-photo-empty">
                <ImageOff size={16} aria-hidden="true" /> Sin fotografías adjuntas
              </p>
            )}
          </section>

          <section className="details-section">
            <h3 className="details-section-title">Información general</h3>
            <dl className="details-meta-grid">
              <div>
                <dt>
                  <MapPin size={13} aria-hidden="true" /> Área de uso
                </dt>
                <dd>{request.areaName}</dd>
              </div>
              <div>
                <dt>
                  <CalendarDays size={13} aria-hidden="true" /> Fecha requerida
                </dt>
                <dd>{formatDate(request.requestDate)}</dd>
              </div>
              <div>
                <dt>
                  <UserRound size={13} aria-hidden="true" /> Solicitó
                </dt>
                <dd>{request.requesterName}</dd>
              </div>
              <div>
                <dt>
                  <UserRound size={13} aria-hidden="true" /> Asignado a
                </dt>
                <dd>{request.assignedToName}</dd>
              </div>
              <div>
                <dt>
                  <Clock size={13} aria-hidden="true" /> Última actualización
                </dt>
                <dd>{formatDateTime(request.updatedAt)}</dd>
              </div>
            </dl>
          </section>

          {hasSupplierOrNotes ? (
            <section className="details-section">
              <h3 className="details-section-title">Proveedor y observaciones</h3>
              <dl className="request-extra-grid">
                {request.supplierContact ? (
                  <div>
                    <dt>
                      <Phone size={13} aria-hidden="true" /> Contacto proveedor
                    </dt>
                    <dd>{request.supplierContact}</dd>
                  </div>
                ) : null}
                {request.supplierDetails ? (
                  <div>
                    <dt>
                      <Building2 size={13} aria-hidden="true" /> Datos del proveedor
                    </dt>
                    <dd>{request.supplierDetails}</dd>
                  </div>
                ) : null}
                {request.notes ? (
                  <div>
                    <dt>
                      <StickyNote size={13} aria-hidden="true" /> Observaciones
                    </dt>
                    <dd>{request.notes}</dd>
                  </div>
                ) : null}
              </dl>
            </section>
          ) : null}

          <section className="details-section">
            <h3 className="details-section-title">
              <History size={14} aria-hidden="true" /> Historial de estados
            </h3>
            {historyState.status === 'loading' ? (
              <div className="details-history-loading">
                <Spinner size={16} />
                <span>Cargando historial…</span>
              </div>
            ) : historyState.items.length > 0 ? (
              <ol className="details-timeline">
                {historyState.items.map((entry) => (
                  <li key={entry.id} className="details-timeline-item">
                    <span className="details-timeline-dot" aria-hidden="true" />
                    <div className="details-timeline-content">
                      <div className="details-timeline-top">
                        <strong>{entry.toStatus}</strong>
                        <time>{formatDateTime(entry.createdAt)}</time>
                      </div>
                      <p className="details-timeline-by">
                        {entry.fromStatus ? (
                          <>
                            <span>{entry.fromStatus}</span>
                            <ArrowRight size={12} aria-hidden="true" />
                            <span>{entry.toStatus}</span>
                            <span> · </span>
                          </>
                        ) : null}
                        <span>Por {entry.changedByName}</span>
                      </p>
                      {entry.note ? <p className="details-timeline-note">{entry.note}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="details-history-empty">Sin movimientos registrados.</p>
            )}
          </section>
        </div>

        <footer className="sheet-footer">
          {canManage && isPartial ? (
            <Button
              variant="secondary"
              onClick={() => {
                onClose?.();
                onOpenPartialDelivery?.(request);
              }}
            >
              Marcar productos
            </Button>
          ) : (
            <Button variant="secondary" onClick={onClose}>
              Cerrar
            </Button>
          )}
          {canManage ? (
            <Button
              onClick={() => {
                onClose?.();
                onOpenStatusPicker?.(request);
              }}
            >
              Cambiar estado
            </Button>
          ) : null}
        </footer>
      </section>
    </div>,
    document.body
  );
}
