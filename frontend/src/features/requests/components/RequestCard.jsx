import {
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ImageOff,
  Loader2,
  PackageCheck,
  RotateCcw,
  StickyNote
} from 'lucide-react';
import { REQUEST_STATUS, STATUS_META } from '../../../utils/constants.js';
import { formatDate, formatDateTime, resolveAssetUrl, truncate } from '../../../utils/format.js';

const MAX_VISIBLE_ITEMS = 3;
const MAX_VISIBLE_PHOTOS = 2;

export function RequestCard({
  request,
  canManage = false,
  busy = false,
  isArchived = false,
  showRequester = false,
  onOpenStatusPicker,
  onOpenDetails,
  onOpenPartialDelivery
}) {
  const items =
    request.items?.length > 0
      ? request.items
      : [{ id: 'legacy', quantity: request.quantity, description: request.description, delivered: false }];

  const isPartial = request.status === REQUEST_STATUS.ENTREGA_PARCIAL;
  const totalItems = items.length;
  const deliveredCount = items.filter((item) => item.delivered).length;
  const pendingCount = Math.max(0, totalItems - deliveredCount);
  const showDeliveryState = isPartial || (deliveredCount > 0 && pendingCount > 0);
  const progress = totalItems > 0 ? Math.round((deliveredCount / totalItems) * 100) : 0;

  // En entrega parcial con muchos productos, prioriza mostrar los que faltan para visibilidad inmediata.
  const orderedForPreview =
    showDeliveryState && items.length > MAX_VISIBLE_ITEMS
      ? [...items.filter((item) => !item.delivered), ...items.filter((item) => item.delivered)]
      : items;
  const visibleItems = orderedForPreview.slice(0, MAX_VISIBLE_ITEMS);
  const hiddenItemsCount = Math.max(0, items.length - MAX_VISIBLE_ITEMS);

  const photoUrls =
    request.photos?.length > 0 ? request.photos : request.photoUrl ? [request.photoUrl] : [];
  const photos = photoUrls.map(resolveAssetUrl).filter(Boolean);
  const visiblePhotos = photos.slice(0, MAX_VISIBLE_PHOTOS);
  const hiddenPhotosCount = Math.max(0, photos.length - MAX_VISIBLE_PHOTOS);

  const meta = STATUS_META[request.status] || { tone: 'neutral', short: request.status };
  const hasNotesOrSupplier = Boolean(request.supplierContact || request.supplierDetails || request.notes);

  return (
    <article
      className={`req-card tone-${meta.tone} ${busy ? 'is-busy' : ''} ${isArchived ? 'is-archived' : ''}`.trim()}
    >
      <span className={`req-card-accent tone-bg-${meta.tone}`} aria-hidden="true" />

      <div className="req-card-inner">
        <header className="req-card-header">
          <div className="req-card-heading">
            <h3 className="req-card-folio">
              <span>#{request.id}</span>
              <span className="req-card-sep" aria-hidden="true">·</span>
              <span className="req-card-area">{request.areaName}</span>
            </h3>
            <p className="req-card-date">
              {formatDate(request.requestDate, { withYear: false })}
              {request.createdAt ? ` · ${formatDateTime(request.createdAt).split(',').pop()?.trim() || ''}` : ''}
            </p>
          </div>

          {canManage ? (
            <button
              type="button"
              className={`req-status-pill tone-${meta.tone}`}
              onClick={() => onOpenStatusPicker?.(request)}
              disabled={busy}
              aria-label={`Estado actual: ${request.status}. Tocar para cambiar estado`}
              title="Cambiar estado"
            >
              {busy ? (
                <Loader2 size={13} className="spin" aria-hidden="true" />
              ) : (
                <span className="status-dot" aria-hidden="true" />
              )}
              <span>{meta.short || request.status}</span>
              <ChevronDown size={13} className="req-status-chevron" aria-hidden="true" />
            </button>
          ) : (
            <span className={`req-status-pill is-static tone-${meta.tone}`}>
              <span className="status-dot" aria-hidden="true" />
              <span>{meta.short || request.status}</span>
            </span>
          )}
        </header>

        {showDeliveryState ? (
          canManage ? (
            <button
              type="button"
              className="req-delivery-strip is-interactive"
              onClick={() => onOpenPartialDelivery?.(request)}
              disabled={busy}
              aria-label={`Entrega parcial: ${deliveredCount} de ${totalItems} entregados. Tocar para actualizar`}
            >
              <div className="req-delivery-strip-top">
                <span className="req-delivery-strip-label">
                  <PackageCheck size={14} aria-hidden="true" />
                  <span>
                    {deliveredCount}/{totalItems} entregados ·{' '}
                    <strong>{pendingCount === 1 ? 'falta 1' : `faltan ${pendingCount}`}</strong>
                  </span>
                </span>
                <span className="req-delivery-strip-cta">
                  Marcar <ChevronRight size={14} aria-hidden="true" />
                </span>
              </div>
              <div className="req-delivery-bar" aria-hidden="true">
                <div className="req-delivery-bar-fill" style={{ width: `${progress}%` }} />
              </div>
            </button>
          ) : (
            <div className="req-delivery-strip">
              <div className="req-delivery-strip-top">
                <span className="req-delivery-strip-label">
                  <PackageCheck size={14} aria-hidden="true" />
                  <span>
                    {deliveredCount}/{totalItems} entregados ·{' '}
                    <strong>{pendingCount === 1 ? 'falta 1' : `faltan ${pendingCount}`}</strong>
                  </span>
                </span>
                <span className="req-delivery-pct">{progress}%</span>
              </div>
              <div className="req-delivery-bar" aria-hidden="true">
                <div className="req-delivery-bar-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )
        ) : null}

        <div className="req-card-body">
          <ul className="req-card-items" aria-label={`Productos de la solicitud ${request.id}`}>
            {visibleItems.map((item, index) => (
              <li
                key={item.id ?? `item-${index}`}
                className={
                  showDeliveryState
                    ? item.delivered
                      ? 'is-item-delivered'
                      : 'is-item-missing'
                    : undefined
                }
              >
                {showDeliveryState ? (
                  item.delivered ? (
                    <CheckCircle2 size={15} className="req-item-check is-done" aria-label="Entregado" />
                  ) : (
                    <Circle size={15} className="req-item-check is-missing" aria-label="Falta por entregar" />
                  )
                ) : null}
                <span className="req-item-qty">{item.quantity}×</span>
                <span className="req-item-desc">{item.description}</span>
              </li>
            ))}
            {hiddenItemsCount > 0 ? (
              <li className="req-item-more">
                +{hiddenItemsCount} {hiddenItemsCount === 1 ? 'producto más' : 'productos más'}
              </li>
            ) : null}
          </ul>

          {visiblePhotos.length > 0 ? (
            <button
              type="button"
              className="req-card-thumbs"
              onClick={() => onOpenDetails?.(request)}
              aria-label={`Ver ${photos.length} ${photos.length === 1 ? 'fotografía' : 'fotografías'} y detalle de la solicitud ${request.id}`}
            >
              {visiblePhotos.map((url, index) => {
                const isLastWithMore = index === visiblePhotos.length - 1 && hiddenPhotosCount > 0;
                return (
                  <span key={`${url}-${index}`} className="req-thumb-wrap">
                    <img
                      src={url}
                      alt={truncate(items[0]?.description || 'Fotografía de lo solicitado', 50)}
                      loading="lazy"
                    />
                    {isLastWithMore ? (
                      <span className="req-thumb-more">+{hiddenPhotosCount}</span>
                    ) : null}
                  </span>
                );
              })}
            </button>
          ) : (
            <span className="req-thumb-empty" title="Sin fotografías">
              <ImageOff size={16} aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="req-card-meta">
          <div className="req-meta-people">
            {showRequester ? (
              <span>
                Solicitó: <strong>{request.requesterName}</strong>
              </span>
            ) : (
              <span>
                Área: <strong>{request.areaName}</strong>
              </span>
            )}
            <span>
              Asignado: <strong>{request.assignedToName}</strong>
            </span>
          </div>

          <div className="req-meta-flags">
            {hasNotesOrSupplier ? (
              <span className="req-flag-chip" title="Incluye notas o datos de proveedor">
                <StickyNote size={12} aria-hidden="true" />
                <span>Notas</span>
              </span>
            ) : null}
            {isArchived ? (
              <span className="req-flag-chip is-archived">
                <Archive size={12} aria-hidden="true" />
                <span>Archivada</span>
              </span>
            ) : null}
          </div>
        </div>

        <footer className="req-card-actions">
          <button
            type="button"
            className="req-action-btn req-action-secondary"
            onClick={() => onOpenDetails?.(request)}
          >
            {canManage ? 'Detalles' : 'Ver detalles e historial'}
          </button>

          {canManage ? (
            <button
              type="button"
              className={`req-action-btn ${isArchived ? 'req-action-restore' : 'req-action-primary'}`}
              onClick={() => onOpenStatusPicker?.(request)}
              disabled={busy}
            >
              {busy ? (
                <>
                  <Loader2 size={15} className="spin" aria-hidden="true" />
                  <span>Guardando…</span>
                </>
              ) : isArchived ? (
                <>
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>Cambiar estado</span>
                </>
              ) : (
                <span>Cambiar estado</span>
              )}
            </button>
          ) : null}
        </footer>
      </div>
    </article>
  );
}
