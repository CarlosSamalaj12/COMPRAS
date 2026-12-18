import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  BookmarkPlus,
  Building2,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  History,
  ImageOff,
  MapPin,
  MessageCircle,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  Repeat2,
  ShieldCheck,
  ShieldOff,
  ShieldPlus,
  ShieldX,
  Sparkles,
  StickyNote,
  Store,
  UserRound,
  X
} from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Spinner } from '../../../components/Spinner.jsx';
import { StatusBadge } from '../../../components/StatusBadge.jsx';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { suppliersApi } from '../../../services/suppliersService.js';
import { templatesApi } from '../../../services/templatesService.js';
import { toast } from '../../../store/toastStore.js';
import { APPROVAL_STATUS, RECEIPT_STATUS, REQUEST_STATUS, SOCKET_EVENTS } from '../../../utils/constants.js';
import { formatDate, formatDateTime, resolveAssetUrl, truncate } from '../../../utils/format.js';
import { buildWhatsAppQuoteUrl } from '../../../utils/whatsapp.js';
import { formatDuration, isTerminalStatus } from '../../../utils/workflow.js';
import { SupplierFormModal } from '../../admin/components/SupplierFormModal.jsx';
import { requestsApi } from '../services/requestsService.js';
import { ApprovalBanner } from './ApprovalBanner.jsx';
import { MiniTimeline } from './MiniTimeline.jsx';
import { ReceiptBanner } from './ReceiptBanner.jsx';

export function RequestDetailsSheet({
  request,
  canManage = false,
  canApprove = false,
  canCreate = false,
  canConfirmReceipt = false,
  onClose,
  onOpenStatusPicker,
  onOpenPartialDelivery,
  onOpenRequestApproval,
  onApproveQuick,
  onRejectOpen,
  onCancelApproval,
  onRepeatRequest,
  onConfirmReceiptQuick,
  onReportIssueOpen,
  onResolveIssue,
  onNudgeOpen,
  onUpdated
}) {
  const open = Boolean(request);
  const [historyState, setHistoryState] = useState({ status: 'idle', items: [] });
  const [editingSupplier, setEditingSupplier] = useState(false);
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [newSupplierOpen, setNewSupplierOpen] = useState(false);
  const [savingTemplateOpen, setSavingTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [supplierForm, setSupplierForm] = useState({
    supplierContact: '',
    supplierDetails: '',
    notes: ''
  });

  useEffect(() => {
    if (!open || !request) return;
    setEditingSupplier(false);
    setSavingTemplateOpen(false);
    setTemplateName('');
    setSelectedSupplierId('');
    setSupplierForm({
      supplierContact: request.supplierContact || '',
      supplierDetails: request.supplierDetails || '',
      notes: request.notes || ''
    });
  }, [open, request?.id, request?.supplierContact, request?.supplierDetails, request?.notes]);

  useEffect(() => {
    if (!open || !canManage) return undefined;
    let cancelled = false;
    suppliersApi
      .list()
      .then((list) => {
        if (!cancelled) setSuppliers(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, canManage]);

  useRealtime([SOCKET_EVENTS.SUPPLIER_CHANGED], () => {
    if (!open || !canManage) return;
    suppliersApi
      .list()
      .then((list) => setSuppliers(Array.isArray(list) ? list : []))
      .catch(() => {});
  });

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
  const terminal = isTerminalStatus(request.status);
  const willAutoQuote = request.status === REQUEST_STATUS.NO_PROCESADO;
  const receiptEligible =
    request.status === REQUEST_STATUS.ENTREGADO ||
    request.status === REQUEST_STATUS.ENTREGA_PARCIAL ||
    deliveredCount > 0;

  const totalElapsedMs = (() => {
    const startIso = historyState.items[0]?.createdAt || request.createdAt;
    if (!startIso) return 0;
    const startMs = new Date(startIso).getTime();
    if (!Number.isFinite(startMs)) return 0;
    const lastEntry = historyState.items[historyState.items.length - 1];
    const endMs =
      terminal && lastEntry?.createdAt
        ? new Date(lastEntry.createdAt).getTime()
        : Date.now();
    return Number.isFinite(endMs) ? Math.max(0, endMs - startMs) : 0;
  })();

  const applySavedSupplier = (supplierId) => {
    setSelectedSupplierId(supplierId);
    const chosen = suppliers.find((s) => String(s.id) === String(supplierId));
    if (!chosen) return;
    const detailsText = [chosen.name, chosen.category ? `(${chosen.category})` : '', chosen.notes]
      .filter(Boolean)
      .join(' · ');
    setSupplierForm((prev) => ({
      ...prev,
      supplierContact: chosen.phone || prev.supplierContact,
      supplierDetails: detailsText
    }));
  };

  const selectedSupplier = suppliers.find((s) => String(s.id) === String(selectedSupplierId)) || null;
  const whatsappPhone =
    selectedSupplier?.phone ||
    (editingSupplier ? supplierForm.supplierContact : request.supplierContact) ||
    '';
  const whatsappSupplierName =
    selectedSupplier?.name ||
    (editingSupplier ? supplierForm.supplierDetails : request.supplierDetails)?.split('·')[0]?.trim() ||
    '';
  const whatsappUrl = buildWhatsAppQuoteUrl(request, {
    phone: whatsappPhone,
    supplierName: whatsappSupplierName
  });

  const handleSaveAsTemplate = async (event) => {
    event.preventDefault();
    if (savingTemplate || templateName.trim().length < 2) return;
    setSavingTemplate(true);
    try {
      await templatesApi.create({
        areaId: request.areaId || undefined,
        name: templateName.trim(),
        items: items.map((item) => ({
          quantity: Number(item.quantity) || 1,
          description: item.description
        })),
        supplierContact: request.supplierContact || '',
        supplierDetails: request.supplierDetails || '',
        notes: request.notes || ''
      });
      toast.success(`Lista frecuente “${templateName.trim()}” guardada para ${request.areaName}.`);
      setSavingTemplateOpen(false);
      setTemplateName('');
    } catch (error) {
      toast.error(error?.message || 'No se pudo guardar la lista frecuente.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleSaveSupplier = async (event) => {
    event.preventDefault();
    if (savingSupplier) return;
    setSavingSupplier(true);
    try {
      const res = await requestsApi.updateSupplier(request.id, {
        supplierContact: supplierForm.supplierContact.trim(),
        supplierDetails: supplierForm.supplierDetails.trim(),
        notes: supplierForm.notes.trim()
      });
      setEditingSupplier(false);
      onUpdated?.(res.request);
      if (res.autoMovedToQuote) {
        toast.success(`Cotización registrada · Solicitud #${request.id} pasó automáticamente a «En cotización».`);
      } else {
        toast.success('Datos de proveedor y observaciones guardados.');
      }
    } catch (error) {
      toast.error(error?.message || 'No se pudieron guardar los datos del proveedor.');
    } finally {
      setSavingSupplier(false);
    }
  };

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
          <ApprovalBanner request={request} detailed />
          <ReceiptBanner request={request} detailed />

          {canConfirmReceipt &&
          receiptEligible &&
          request.receiptStatus !== RECEIPT_STATUS.CONFIRMED &&
          onConfirmReceiptQuick &&
          onReportIssueOpen ? (
            <div className="req-receipt-prompt">
              <span className="req-receipt-prompt-text">
                {request.receiptStatus === RECEIPT_STATUS.ISSUE
                  ? '¿Ya se resolvió el faltante o daño reportado?'
                  : '¿Tu departamento ya recibió esta entrega?'}
              </span>
              <div className="req-receipt-prompt-actions">
                <button
                  type="button"
                  className="req-receipt-btn is-confirm"
                  onClick={() => onConfirmReceiptQuick(request)}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>Confirmar recibido</span>
                </button>
                <button
                  type="button"
                  className="req-receipt-btn is-issue"
                  onClick={() => {
                    onClose?.();
                    onReportIssueOpen(request);
                  }}
                >
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>Reportar faltante / daño</span>
                </button>
              </div>
            </div>
          ) : null}

          {canManage && request.receiptStatus === RECEIPT_STATUS.ISSUE && onResolveIssue ? (
            <div className="details-approval-actions">
              <Button size="sm" variant="secondary" onClick={() => onResolveIssue(request)}>
                <CheckCircle2 size={15} aria-hidden="true" /> Marcar incidencia resuelta
              </Button>
            </div>
          ) : null}

          {canManage && !terminal ? (
            <div className="details-approval-actions">
              {request.approvalStatus === APPROVAL_STATUS.PENDING ? (
                <>
                  {canApprove && onApproveQuick && onRejectOpen ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() => onApproveQuick(request)}
                      >
                        <ShieldCheck size={15} aria-hidden="true" /> Autorizar compra
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => onRejectOpen(request)}
                      >
                        <ShieldX size={15} aria-hidden="true" /> No autorizar
                      </Button>
                    </>
                  ) : null}
                  {onCancelApproval ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onCancelApproval(request)}
                    >
                      <ShieldOff size={15} aria-hidden="true" /> Cancelar autorización
                    </Button>
                  ) : null}
                </>
              ) : request.approvalStatus !== APPROVAL_STATUS.APPROVED && onOpenRequestApproval ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onOpenRequestApproval(request)}
                >
                  <ShieldPlus size={15} aria-hidden="true" /> Solicitar autorización
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="details-quick-bar">
            {!terminal && onNudgeOpen ? (
              <Button
                size="sm"
                variant="secondary"
                className="details-nudge-btn"
                onClick={() => {
                  onClose?.();
                  onNudgeOpen(request);
                }}
              >
                <BellRing size={15} aria-hidden="true" /> Recordar a Compras
              </Button>
            ) : null}
            {canCreate && onRepeatRequest ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  onClose?.();
                  onRepeatRequest(request);
                }}
              >
                <Repeat2 size={15} aria-hidden="true" /> Repetir solicitud
              </Button>
            ) : null}
            {request.areaId ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setTemplateName((prev) => prev || `Lista ${request.areaName}`);
                  setSavingTemplateOpen((prev) => !prev);
                }}
              >
                <BookmarkPlus size={15} aria-hidden="true" /> Guardar lista frecuente
              </Button>
            ) : null}
          </div>

          {savingTemplateOpen ? (
            <form className="details-template-form" onSubmit={handleSaveAsTemplate}>
              <label htmlFor="det-template-name">Nombre de la lista frecuente ({request.areaName})</label>
              <div className="details-template-row">
                <input
                  id="det-template-name"
                  type="text"
                  className="input"
                  placeholder="Ej. Pedido semanal Cocina"
                  maxLength={100}
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                  disabled={savingTemplate}
                  autoFocus
                />
                <Button
                  type="submit"
                  size="sm"
                  loading={savingTemplate}
                  disabled={templateName.trim().length < 2}
                >
                  Guardar
                </Button>
              </div>
            </form>
          ) : null}

          {request.status !== REQUEST_STATUS.CANCELADO &&
          request.status !== REQUEST_STATUS.NO_AUTORIZADO ? (
            <MiniTimeline
              status={request.status}
              createdAt={request.createdAt}
              updatedAt={request.updatedAt}
            />
          ) : null}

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

          {hasSupplierOrNotes || canManage ? (
            <section className="details-section">
              <div className="details-section-head">
                <h3 className="details-section-title">Proveedor y cotización</h3>
                {canManage && !editingSupplier ? (
                  <button
                    type="button"
                    className="partial-link-btn"
                    onClick={() => setEditingSupplier(true)}
                  >
                    <Pencil size={12} aria-hidden="true" />{' '}
                    {hasSupplierOrNotes ? 'Editar' : 'Registrar cotización'}
                  </button>
                ) : null}
              </div>

              {canManage ? (
                <div className="whatsapp-quote-box">
                  {suppliers.length > 0 ? (
                    <div className="whatsapp-supplier-row">
                      <select
                        className="input whatsapp-supplier-select"
                        aria-label="Seleccionar proveedor guardado para cotizar"
                        value={selectedSupplierId}
                        onChange={(event) => applySavedSupplier(event.target.value)}
                      >
                        <option value="">
                          {request.supplierContact
                            ? 'Usar contacto actual del pedido'
                            : 'Elegir proveedor guardado…'}
                        </option>
                        {suppliers.map((sup) => (
                          <option key={sup.id} value={String(sup.id)}>
                            {sup.name}
                            {sup.category ? ` · ${sup.category}` : ''}
                            {sup.phone ? ` (${sup.phone})` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="whatsapp-add-sup-btn"
                        onClick={() => setNewSupplierOpen(true)}
                        title="Agregar nuevo proveedor al catálogo"
                      >
                        <Plus size={15} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}

                  <div className="whatsapp-actions-row">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="whatsapp-quote-btn"
                    >
                      <MessageCircle size={16} aria-hidden="true" />
                      <span>
                        Cotizar por WhatsApp
                        {selectedSupplier?.name ? ` · ${selectedSupplier.name}` : ''}
                      </span>
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                    {suppliers.length === 0 ? (
                      <button
                        type="button"
                        className="whatsapp-new-link"
                        onClick={() => setNewSupplierOpen(true)}
                      >
                        <Store size={14} aria-hidden="true" /> + Guardar proveedor
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {editingSupplier ? (
                <form className="details-supplier-form" onSubmit={handleSaveSupplier}>
                  {willAutoQuote ? (
                    <p className="details-auto-quote-hint">
                      <Sparkles size={14} aria-hidden="true" />
                      <span>
                        Al guardar datos de proveedor o notas, la solicitud avanzará automáticamente a{' '}
                        <strong>En cotización</strong>.
                      </span>
                    </p>
                  ) : null}
                  <div className="details-supplier-field">
                    <div className="details-supplier-label-row">
                      <label htmlFor="det-saved-supplier">Proveedor del catálogo</label>
                      <button
                        type="button"
                        className="partial-link-btn"
                        onClick={() => setNewSupplierOpen(true)}
                      >
                        + Nuevo proveedor
                      </button>
                    </div>
                    <select
                      id="det-saved-supplier"
                      className="input"
                      value={selectedSupplierId}
                      onChange={(event) => applySavedSupplier(event.target.value)}
                      disabled={savingSupplier}
                    >
                      <option value="">Escribir manualmente o elegir proveedor…</option>
                      {suppliers.map((sup) => (
                        <option key={sup.id} value={String(sup.id)}>
                          {sup.name}
                          {sup.category ? ` · ${sup.category}` : ''}
                          {sup.phone ? ` (${sup.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="details-supplier-field">
                    <label htmlFor="det-supplier-contact">Contacto proveedor</label>
                    <input
                      id="det-supplier-contact"
                      type="text"
                      className="input"
                      placeholder="Teléfono, correo o nombre"
                      value={supplierForm.supplierContact}
                      onChange={(event) =>
                        setSupplierForm((prev) => ({ ...prev, supplierContact: event.target.value }))
                      }
                      maxLength={160}
                      disabled={savingSupplier}
                    />
                  </div>
                  <div className="details-supplier-field">
                    <label htmlFor="det-supplier-details">Datos / cotización del proveedor</label>
                    <textarea
                      id="det-supplier-details"
                      className="input details-supplier-textarea"
                      rows={2}
                      placeholder="Nombre comercial, precios cotizados, condiciones…"
                      value={supplierForm.supplierDetails}
                      onChange={(event) =>
                        setSupplierForm((prev) => ({ ...prev, supplierDetails: event.target.value }))
                      }
                      maxLength={600}
                      disabled={savingSupplier}
                    />
                  </div>
                  <div className="details-supplier-field">
                    <label htmlFor="det-supplier-notes">Observaciones</label>
                    <textarea
                      id="det-supplier-notes"
                      className="input details-supplier-textarea"
                      rows={2}
                      placeholder="Notas internas de seguimiento…"
                      value={supplierForm.notes}
                      onChange={(event) =>
                        setSupplierForm((prev) => ({ ...prev, notes: event.target.value }))
                      }
                      maxLength={600}
                      disabled={savingSupplier}
                    />
                  </div>
                  <div className="details-supplier-actions">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditingSupplier(false)}
                      disabled={savingSupplier}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" size="sm" loading={savingSupplier}>
                      Guardar datos
                    </Button>
                  </div>
                </form>
              ) : hasSupplierOrNotes ? (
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
              ) : (
                <p className="details-history-empty">
                  Sin proveedor registrado todavía.
                  {willAutoQuote ? ' Toca «Registrar cotización» para avanzar automáticamente a En cotización.' : ''}
                </p>
              )}
            </section>
          ) : null}

          <section className="details-section">
            <div className="details-section-head">
              <h3 className="details-section-title">
                <History size={14} aria-hidden="true" /> Línea de tiempo
              </h3>
              {totalElapsedMs > 0 ? (
                <span className="details-total-pill">
                  <Clock size={12} aria-hidden="true" /> Total: {formatDuration(totalElapsedMs)}
                </span>
              ) : null}
            </div>
            {historyState.status === 'loading' ? (
              <div className="details-history-loading">
                <Spinner size={16} />
                <span>Cargando historial…</span>
              </div>
            ) : historyState.items.length > 0 ? (
              <ol className="details-timeline">
                {historyState.items.map((entry) => {
                  const isCurrentActive = Boolean(entry.isCurrent && !isTerminalStatus(entry.toStatus));
                  const showDuration = Number.isFinite(entry.durationMs) && entry.durationMs > 0;
                  return (
                    <li
                      key={entry.id}
                      className={`details-timeline-item ${isCurrentActive ? 'is-current' : ''}`.trim()}
                    >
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
                        {showDuration ? (
                          <span className={`details-duration-pill ${isCurrentActive ? 'is-current' : ''}`}>
                            {isCurrentActive
                              ? `En esta etapa: ${formatDuration(entry.durationMs)}`
                              : `Duró ${formatDuration(entry.durationMs)}`}
                          </span>
                        ) : null}
                        {entry.note ? <p className="details-timeline-note">{entry.note}</p> : null}
                      </div>
                    </li>
                  );
                })}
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

      <SupplierFormModal
        open={newSupplierOpen}
        supplier={null}
        onClose={() => setNewSupplierOpen(false)}
        onSaved={(created) => {
          setNewSupplierOpen(false);
          setSuppliers((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
          setSelectedSupplierId(String(created.id));
          const detailsText = [
            created.name,
            created.category ? `(${created.category})` : '',
            created.notes
          ]
            .filter(Boolean)
            .join(' · ');
          setSupplierForm((prev) => ({
            ...prev,
            supplierContact: created.phone || prev.supplierContact,
            supplierDetails: detailsText
          }));
          toast.success(`Proveedor “${created.name}” guardado en el catálogo.`);
        }}
      />
    </div>,
    document.body
  );
}
