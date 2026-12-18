import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Lock,
  MoreHorizontal,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  ShieldX,
  ShoppingBag
} from 'lucide-react';
import { ErrorState, LoadingBlock } from '../components/StateViews.jsx';
import { dailyShoppingApi } from '../features/dailyShopping/services/dailyShoppingService.js';
import { ApprovalBanner } from '../features/requests/components/ApprovalBanner.jsx';
import { ApprovalDecisionSheet } from '../features/requests/components/ApprovalDecisionSheet.jsx';
import { MiniTimeline } from '../features/requests/components/MiniTimeline.jsx';
import { PartialDeliverySheet } from '../features/requests/components/PartialDeliverySheet.jsx';
import { ReceiptBanner } from '../features/requests/components/ReceiptBanner.jsx';
import { ReminderConfigSheet } from '../features/requests/components/ReminderConfigSheet.jsx';
import { RequestApprovalSheet } from '../features/requests/components/RequestApprovalSheet.jsx';
import { RequestDetailsSheet } from '../features/requests/components/RequestDetailsSheet.jsx';
import { StatusPickerSheet } from '../features/requests/components/StatusPickerSheet.jsx';
import { useTodaySummary } from '../features/requests/hooks/useTodaySummary.js';
import { requestsApi } from '../features/requests/services/requestsService.js';
import { useAuthStore } from '../store/authStore.js';
import { toast } from '../store/toastStore.js';
import {
  APPROVAL_STATUS,
  DEFAULT_ARCHIVED_STATUSES,
  isApproverRole,
  RECEIPT_STATUS,
  REQUEST_STATUS
} from '../utils/constants.js';
import { formatDate, parseDateOnly, pluralize } from '../utils/format.js';
import { getDueUrgency, getNextStepAction } from '../utils/workflow.js';

function formatHeadingDate(dateOnly) {
  const parsed = parseDateOnly(dateOnly);
  if (!parsed) return '';
  const text = new Intl.DateTimeFormat('es', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }).format(parsed);
  return text.charAt(0).toUpperCase() + text.slice(1).replace(/\./g, '');
}

function formatScheduleDate(dateOnly) {
  const urgency = getDueUrgency(dateOnly, REQUEST_STATUS.NO_PROCESADO);
  const short = formatHeadingDate(dateOnly);
  if (urgency.kind === 'tomorrow') return `Mañana · ${formatDate(dateOnly, { withYear: false })}`;
  return short;
}

function TodayRequestCard({
  request,
  urgencyKind,
  busy,
  canApprove,
  onAdvance,
  onOpenDetails,
  onOpenStatusPicker,
  onOpenRequestApproval,
  onApproveQuick,
  onRejectOpen
}) {
  const items =
    request.items?.length > 0
      ? request.items
      : [{ id: 'legacy', quantity: request.quantity, description: request.description }];
  const visibleItems = items.slice(0, 3);
  const extraCount = Math.max(0, items.length - 3);
  const urgency = getDueUrgency(request.requestDate, request.status);
  const nextAction = getNextStepAction(request);
  const isPendingApproval = request.approvalStatus === APPROVAL_STATUS.PENDING;
  const nextBlockedByApproval = Boolean(
    isPendingApproval &&
      nextAction &&
      (nextAction.openPartial || nextAction.nextStatus !== REQUEST_STATUS.EN_COTIZACION)
  );
  const canRequestApproval =
    !isPendingApproval && request.approvalStatus !== APPROVAL_STATUS.APPROVED;

  return (
    <article className={`today-req-card is-${urgencyKind} ${busy ? 'is-busy' : ''}`.trim()}>
      <div className="today-req-top">
        <h3 className="today-req-folio">
          <span>#{request.id}</span>
          <span className="req-card-sep" aria-hidden="true">·</span>
          <span>{request.areaName}</span>
        </h3>
        <span className={`today-urgency-pill is-${urgencyKind}`}>
          <span className="status-dot" aria-hidden="true" />
          <span>{urgency.label}</span>
        </span>
      </div>

      <ApprovalBanner request={request} />
      <ReceiptBanner request={request} />

      <div className="today-req-chips">
        {visibleItems.map((item, idx) => (
          <span key={item.id ?? idx} className="today-prod-chip">
            <strong>{item.quantity}×</strong> {item.description}
          </span>
        ))}
        {extraCount > 0 ? <span className="today-prod-chip is-more">+{extraCount} más</span> : null}
      </div>

      <MiniTimeline
        status={request.status}
        createdAt={request.createdAt}
        updatedAt={request.updatedAt}
      />

      <div className="today-req-actions">
        {isPendingApproval && canApprove ? (
          <>
            <button
              type="button"
              className="today-approve-btn"
              disabled={busy}
              onClick={() => onApproveQuick(request)}
            >
              {busy ? (
                <Loader2 size={16} className="spin" aria-hidden="true" />
              ) : (
                <ShieldCheck size={16} aria-hidden="true" />
              )}
              <span>Autorizar</span>
            </button>
            <button
              type="button"
              className="today-reject-btn"
              disabled={busy}
              onClick={() => onRejectOpen(request)}
            >
              <ShieldX size={16} aria-hidden="true" />
              <span>Rechazar</span>
            </button>
            <button
              type="button"
              className="today-more-btn"
              onClick={() => onOpenDetails(request)}
              aria-label={`Ver detalles del pedido ${request.id}`}
              title="Ver detalles"
            >
              <MoreHorizontal size={18} aria-hidden="true" />
            </button>
          </>
        ) : (
          <>
            {nextAction ? (
              nextBlockedByApproval ? (
                <button
                  type="button"
                  className="today-locked-btn"
                  disabled
                  title="Bloqueada hasta recibir autorización"
                >
                  <Lock size={15} aria-hidden="true" />
                  <span>Esperando autorización</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="today-primary-btn"
                  disabled={busy}
                  onClick={() => onAdvance(request, nextAction)}
                >
                  {busy ? (
                    <>
                      <Loader2 size={16} className="spin" aria-hidden="true" />
                      <span>Actualizando…</span>
                    </>
                  ) : (
                    <>
                      <span>{nextAction.label}</span>
                      {nextAction.completes ? (
                        <Check size={16} aria-hidden="true" />
                      ) : (
                        <ArrowRight size={16} aria-hidden="true" />
                      )}
                    </>
                  )}
                </button>
              )
            ) : null}

            <button
              type="button"
              className="today-secondary-btn"
              onClick={() => onOpenDetails(request)}
            >
              Detalles
            </button>

            {canRequestApproval ? (
              <button
                type="button"
                className="today-more-btn is-approval"
                onClick={() => onOpenRequestApproval(request)}
                disabled={busy}
                aria-label={`Solicitar autorización para solicitud ${request.id}`}
                title="Solicitar autorización"
              >
                <ShieldPlus size={18} aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              className="today-more-btn"
              onClick={() => onOpenStatusPicker(request)}
              disabled={busy}
              aria-label={`Más estados para solicitud ${request.id}`}
              title="Otros estados / excepciones"
            >
              <MoreHorizontal size={18} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </article>
  );
}

export function TodayPage() {
  const user = useAuthStore((state) => state.user);
  const canApprove = isApproverRole(user?.role);
  const { status, data, error, reload, refresh } = useTodaySummary(true);
  const [busyReqId, setBusyReqId] = useState(null);
  const [busyDailyId, setBusyDailyId] = useState(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [pickerRequest, setPickerRequest] = useState(null);
  const [partialRequest, setPartialRequest] = useState(null);
  const [detailRequest, setDetailRequest] = useState(null);
  const [approvalRequestTarget, setApprovalRequestTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);

  const runStatusUpdate = async (request, nextStatus) => {
    if (!request || busyReqId) return;
    if (nextStatus === REQUEST_STATUS.ENTREGA_PARCIAL) {
      setPickerRequest(null);
      setPartialRequest(request);
      return;
    }

    const previousStatus = request.status;
    setPickerRequest(null);
    setBusyReqId(request.id);
    try {
      const updated = await requestsApi.updateStatus(request.id, nextStatus);
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.success(`Solicitud #${request.id}: ${nextStatus}`, {
        duration: 5000,
        action: {
          label: 'Deshacer',
          onClick: () => {
            void requestsApi.updateStatus(request.id, previousStatus).then(() => refresh());
          }
        }
      });
    } catch (err) {
      toast.error(err?.message || 'No se pudo actualizar el estado.');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleAdvance = (request, nextAction) => {
    if (nextAction.openPartial) {
      setPartialRequest(request);
      return;
    }
    if (nextAction.nextStatus) {
      void runStatusUpdate(request, nextAction.nextStatus);
    }
  };

  const handleSavePartial = async (request, { deliveredItemIds, autoComplete }) => {
    if (!request || busyReqId) return;
    setBusyReqId(request.id);
    try {
      const updated = await requestsApi.updateDelivery(request.id, {
        deliveredItemIds,
        autoComplete
      });
      setPartialRequest(null);
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.success(
        updated.status === REQUEST_STATUS.ENTREGADO
          ? `Solicitud #${request.id} completada y archivada.`
          : `Entrega parcial guardada (${updated.deliverySummary.delivered}/${updated.deliverySummary.total}).`
      );
    } catch (err) {
      toast.error(err?.message || 'No se pudo guardar la entrega parcial.');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleApproveQuick = async (request) => {
    if (!request || busyReqId) return;
    setBusyReqId(request.id);
    try {
      const res = await requestsApi.decideApproval(request.id, {
        decision: APPROVAL_STATUS.APPROVED,
        note: ''
      });
      if (detailRequest?.id === request.id) setDetailRequest(res.request);
      refresh();
      toast.success(
        res.autoMovedToQuote
          ? `Pedido #${request.id} autorizado · pasó a En cotización y se avisó a Compras.`
          : `Pedido #${request.id} autorizado · se avisó a Compras.`
      );
    } catch (err) {
      toast.error(err?.message || 'No se pudo autorizar el pedido.');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleConfirmDecision = async (request, { decision, note }) => {
    if (!request || busyReqId) return;
    setBusyReqId(request.id);
    try {
      const res = await requestsApi.decideApproval(request.id, { decision, note });
      setRejectTarget(null);
      if (detailRequest?.id === request.id) setDetailRequest(res.request);
      refresh();
      if (decision === APPROVAL_STATUS.APPROVED) {
        toast.success(`Pedido #${request.id} autorizado · se avisó a Compras.`);
      } else {
        toast.info(`Pedido #${request.id} marcado como No Autorizado.`);
      }
    } catch (err) {
      toast.error(err?.message || 'No se pudo registrar la decisión.');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleCancelApproval = async (request) => {
    if (!request || busyReqId) return;
    setBusyReqId(request.id);
    try {
      const updated = await requestsApi.cancelApproval(request.id);
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.info(`Solicitud de autorización retirada para pedido #${request.id}.`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo cancelar la solicitud de autorización.');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleResolveIssue = async (request) => {
    if (!request || busyReqId) return;
    setBusyReqId(request.id);
    try {
      const updated = await requestsApi.confirmReceipt(request.id, {
        status: RECEIPT_STATUS.NONE,
        note: ''
      });
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.success(`Incidencia resuelta en pedido #${request.id}.`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo resolver la incidencia.');
    } finally {
      setBusyReqId(null);
    }
  };

  const handleCompleteDaily = async (item) => {
    if (busyDailyId) return;
    setBusyDailyId(item.id);
    try {
      await dailyShoppingApi.update(item.id, { completed: true });
      refresh();
      toast.success(`“${item.title}” marcada como comprada.`, {
        duration: 4500,
        action: {
          label: 'Deshacer',
          onClick: () => {
            void dailyShoppingApi.update(item.id, { completed: false }).then(() => refresh());
          }
        }
      });
    } catch (err) {
      toast.error(err?.message || 'No se pudo marcar la compra.');
    } finally {
      setBusyDailyId(null);
    }
  };

  const upcomingFeed = useMemo(() => {
    if (!data) return [];
    const reqEntries = (data.upcomingRequests || []).map((req) => ({
      kind: 'request',
      key: `req-${req.id}`,
      date: req.requestDate,
      title: `#${req.id} · ${req.areaName}`,
      subtitle: req.items?.[0]
        ? `${req.items[0].quantity}× ${req.items[0].description}${req.items.length > 1 ? ` +${req.items.length - 1}` : ''}`
        : req.description,
      raw: req
    }));
    const dailyEntries = (data.dailyUpcoming || []).map((item) => ({
      kind: 'daily',
      key: `daily-${item.id}`,
      date: item.shoppingDate,
      title: item.title,
      subtitle: item.quantity ? `Compra del día · ${item.quantity}` : 'Compra puntual programada',
      raw: item
    }));
    return [...reqEntries, ...dailyEntries].sort((a, b) => a.date.localeCompare(b.date));
  }, [data]);

  const counts = data?.counts;
  const pendingApprovals = data?.pendingApprovals || [];
  const receiptIssues = data?.receiptIssues || [];
  const reminderConfig = data?.reminderConfig || { enabled: true, time: '08:00' };
  const dailyTodayPending = (data?.dailyToday || []).filter((item) => !item.completed && !item.cancelled);
  const todayTotal = (counts?.dueToday ?? 0) + (counts?.dailyTodayPending ?? 0);

  const heroHeadline = !counts
    ? ''
    : canApprove && pendingApprovals.length > 0
      ? `Tienes ${pluralize(pendingApprovals.length, 'compra por autorizar', 'compras por autorizar')}${counts.overdue + todayTotal > 0 ? ` y ${pluralize(counts.overdue + todayTotal, 'pendiente')} de seguimiento` : ''}`
      : counts.overdue > 0 && todayTotal > 0
        ? `Tienes ${pluralize(counts.overdue, 'compra atrasada', 'compras atrasadas')} y ${pluralize(todayTotal, 'pendiente', 'pendientes')} para hoy`
        : counts.overdue > 0
          ? `Tienes ${pluralize(counts.overdue, 'compra atrasada', 'compras atrasadas')} por atender`
          : todayTotal > 0
            ? `Tienes ${pluralize(todayTotal, 'compra pendiente', 'compras pendientes')} para hoy`
            : '¡Todo al día para hoy!';

  const heroTone = !counts
    ? 'is-ok'
    : counts.overdue > 0
      ? 'is-alert'
      : (canApprove && pendingApprovals.length > 0) || todayTotal > 0
        ? 'is-today'
        : 'is-ok';

  return (
    <>
      <header className="today-header">
        <div>
          <h1>Hoy{data?.today ? ` · ${formatHeadingDate(data.today)}` : ''}</h1>
          <p className="today-subtitle">Resumen de seguimiento y alertas</p>
        </div>

        <button
          type="button"
          className={`today-bell-pill ${reminderConfig.enabled ? '' : 'is-off'}`}
          onClick={() => setReminderOpen(true)}
          aria-label="Configurar alerta diaria"
          title="Configurar alerta diaria"
        >
          {reminderConfig.enabled ? (
            <Bell size={16} aria-hidden="true" />
          ) : (
            <BellOff size={16} aria-hidden="true" />
          )}
          <span>{reminderConfig.enabled ? reminderConfig.time : 'Pausada'}</span>
        </button>
      </header>

      <section className="page-content today-layout">
        {status === 'loading' && !data ? <LoadingBlock label="Preparando tu resumen de hoy…" /> : null}
        {status === 'error' && !data ? <ErrorState error={error} onRetry={reload} /> : null}

        {data && counts ? (
          <>
            <div className={`today-hero ${heroTone}`}>
              <div className="today-hero-head">
                <span className="today-hero-icon" aria-hidden="true">
                  {counts.urgentTotal > 0 ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
                </span>
                <div>
                  <h2>{heroHeadline}</h2>
                  {counts.urgentTotal === 0 ? (
                    <p>
                      {counts.upcoming > 0
                        ? `Hay ${pluralize(counts.upcoming, 'compra programada', 'compras programadas')} para próximos días; te avisaremos al llegar su fecha.`
                        : 'No hay solicitudes vencidas ni pendientes para hoy.'}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="today-hero-pills">
                {receiptIssues.length > 0 ? (
                  <span className="today-stat-pill is-red">
                    <AlertTriangle size={13} aria-hidden="true" />
                    {pluralize(receiptIssues.length, 'incidencia')}
                  </span>
                ) : null}
                {pendingApprovals.length > 0 ? (
                  <span className="today-stat-pill is-approval">
                    <ShieldAlert size={13} aria-hidden="true" />
                    {pluralize(pendingApprovals.length, 'por autorizar')}
                  </span>
                ) : null}
                <span className="today-stat-pill is-red">
                  <span className="status-dot" aria-hidden="true" />
                  {pluralize(counts.overdue, 'atrasada')}
                </span>
                <span className="today-stat-pill is-amber">
                  <span className="status-dot" aria-hidden="true" />
                  {pluralize(counts.dueToday, 'solicitud hoy', 'solicitudes hoy')}
                </span>
                <span className="today-stat-pill is-green">
                  <span className="status-dot" aria-hidden="true" />
                  {counts.dailyTodayPending} del día
                </span>
                <span className="today-stat-pill is-neutral">
                  <span className="status-dot" aria-hidden="true" />
                  {pluralize(counts.upcoming, 'próxima')}
                </span>
              </div>
            </div>

            {receiptIssues.length > 0 ? (
              <section className="today-section">
                <div className="today-section-head">
                  <h2 className="today-issues-heading">
                    <AlertTriangle size={17} aria-hidden="true" />
                    <span>Incidencias de entrega ({receiptIssues.length})</span>
                  </h2>
                </div>
                <div className="today-cards-grid">
                  {receiptIssues.map((req) => (
                    <article
                      key={`issue-${req.id}`}
                      className={`today-req-card is-overdue ${busyReqId === req.id ? 'is-busy' : ''}`.trim()}
                    >
                      <div className="today-req-top">
                        <h3 className="today-req-folio">
                          <span>#{req.id}</span>
                          <span className="req-card-sep" aria-hidden="true">·</span>
                          <span>{req.areaName}</span>
                        </h3>
                        <span className="today-urgency-pill is-overdue">
                          <span className="status-dot" aria-hidden="true" />
                          <span>Faltante / daño</span>
                        </span>
                      </div>
                      <ReceiptBanner request={req} />
                      <div className="today-req-actions">
                        <button
                          type="button"
                          className="today-primary-btn"
                          disabled={busyReqId === req.id}
                          onClick={() => handleResolveIssue(req)}
                        >
                          <CheckCircle2 size={15} aria-hidden="true" />
                          <span>Marcar resuelta</span>
                        </button>
                        <button
                          type="button"
                          className="today-secondary-btn"
                          onClick={() => setDetailRequest(req)}
                        >
                          Detalles
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            {pendingApprovals.length > 0 ? (
              <section className="today-section today-approvals-section">
                <div className="today-section-head">
                  <h2 className="today-approvals-heading">
                    <ShieldAlert size={17} aria-hidden="true" />
                    <span>
                      {canApprove
                        ? `Por autorizar (${pendingApprovals.length})`
                        : `Esperando autorización (${pendingApprovals.length})`}
                    </span>
                  </h2>
                  <Link to="/requests" className="today-section-link">
                    Ver bandeja <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                </div>
                <div className="today-cards-grid">
                  {pendingApprovals.map((req) => (
                    <TodayRequestCard
                      key={`approval-${req.id}`}
                      request={req}
                      urgencyKind="approval"
                      busy={busyReqId === req.id}
                      canApprove={canApprove}
                      onAdvance={handleAdvance}
                      onOpenDetails={setDetailRequest}
                      onOpenStatusPicker={setPickerRequest}
                      onOpenRequestApproval={setApprovalRequestTarget}
                      onApproveQuick={handleApproveQuick}
                      onRejectOpen={setRejectTarget}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {data.overdueRequests.length > 0 ? (
              <section className="today-section">
                <div className="today-section-head">
                  <h2>Atrasadas ({data.overdueRequests.length})</h2>
                  <Link to="/requests" className="today-section-link">
                    Ver bandeja <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                </div>
                <div className="today-cards-grid">
                  {data.overdueRequests.map((req) => (
                    <TodayRequestCard
                      key={req.id}
                      request={req}
                      urgencyKind="overdue"
                      busy={busyReqId === req.id}
                      canApprove={canApprove}
                      onAdvance={handleAdvance}
                      onOpenDetails={setDetailRequest}
                      onOpenStatusPicker={setPickerRequest}
                      onOpenRequestApproval={setApprovalRequestTarget}
                      onApproveQuick={handleApproveQuick}
                      onRejectOpen={setRejectTarget}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {data.dueTodayRequests.length > 0 ? (
              <section className="today-section">
                <div className="today-section-head">
                  <h2>Solicitudes para hoy ({data.dueTodayRequests.length})</h2>
                  <Link to="/requests" className="today-section-link">
                    Ver todas <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                </div>
                <div className="today-cards-grid">
                  {data.dueTodayRequests.map((req) => (
                    <TodayRequestCard
                      key={req.id}
                      request={req}
                      urgencyKind="today"
                      busy={busyReqId === req.id}
                      canApprove={canApprove}
                      onAdvance={handleAdvance}
                      onOpenDetails={setDetailRequest}
                      onOpenStatusPicker={setPickerRequest}
                      onOpenRequestApproval={setApprovalRequestTarget}
                      onApproveQuick={handleApproveQuick}
                      onRejectOpen={setRejectTarget}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            <section className="today-section">
              <div className="today-section-head">
                <h2>Compras del día · Hoy ({dailyTodayPending.length})</h2>
                <Link to="/daily-shopping" className="today-section-link">
                  Abrir lista <ChevronRight size={15} aria-hidden="true" />
                </Link>
              </div>

              {dailyTodayPending.length === 0 ? (
                <div className="today-empty-strip">
                  <ShoppingBag size={17} aria-hidden="true" />
                  <span>
                    {counts.dailyTodayCompleted > 0
                      ? `Ya completaste las ${counts.dailyTodayCompleted} compras puntuales de hoy.`
                      : 'Sin compras puntuales pendientes para hoy.'}
                  </span>
                </div>
              ) : (
                <ul className="today-daily-list">
                  {dailyTodayPending.map((item) => (
                    <li key={item.id} className="today-daily-card">
                      <button
                        type="button"
                        className="today-daily-check"
                        disabled={busyDailyId === item.id}
                        onClick={() => handleCompleteDaily(item)}
                        aria-label={`Marcar como comprada: ${item.title}`}
                      >
                        {busyDailyId === item.id ? (
                          <Loader2 size={16} className="spin" aria-hidden="true" />
                        ) : null}
                      </button>
                      <div className="today-daily-copy">
                        <strong>
                          {item.title}
                          {item.quantity ? ` · ${item.quantity}` : ''}
                        </strong>
                        <span>{item.notes ? item.notes : 'Toca el cuadro para marcar como comprada'}</span>
                      </div>
                      <span className="today-daily-tag">Hoy</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {upcomingFeed.length > 0 ? (
              <section className="today-section">
                <div className="today-section-head">
                  <h2>Programadas próximos días ({upcomingFeed.length})</h2>
                </div>
                <div className="today-upcoming-list">
                  {upcomingFeed.map((entry) =>
                    entry.kind === 'request' ? (
                      <button
                        key={entry.key}
                        type="button"
                        className="today-upcoming-row"
                        onClick={() => setDetailRequest(entry.raw)}
                      >
                        <div className="today-upcoming-copy">
                          <strong>
                            {formatScheduleDate(entry.date)} · {entry.title}
                          </strong>
                          <span>{entry.subtitle}</span>
                          <small>
                            <Bell size={12} aria-hidden="true" /> Alerta al llegar la fecha
                          </small>
                        </div>
                        <ChevronRight size={17} className="today-upcoming-arrow" aria-hidden="true" />
                      </button>
                    ) : (
                      <Link key={entry.key} to="/daily-shopping" className="today-upcoming-row">
                        <div className="today-upcoming-copy">
                          <strong>
                            {formatScheduleDate(entry.date)} · {entry.title}
                          </strong>
                          <span>{entry.subtitle}</span>
                          <small>
                            <Bell size={12} aria-hidden="true" /> Alerta al llegar la fecha
                          </small>
                        </div>
                        <ChevronRight size={17} className="today-upcoming-arrow" aria-hidden="true" />
                      </Link>
                    )
                  )}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </section>

      <ReminderConfigSheet
        open={reminderOpen}
        config={reminderConfig}
        onClose={() => setReminderOpen(false)}
        onSaved={() => refresh()}
      />

      <StatusPickerSheet
        request={pickerRequest}
        archivedStatuses={DEFAULT_ARCHIVED_STATUSES}
        busy={Boolean(pickerRequest && busyReqId === pickerRequest.id)}
        onSelect={runStatusUpdate}
        onClose={() => setPickerRequest(null)}
      />

      <PartialDeliverySheet
        request={partialRequest}
        busy={Boolean(partialRequest && busyReqId === partialRequest.id)}
        onSave={handleSavePartial}
        onClose={() => setPartialRequest(null)}
      />

      <RequestDetailsSheet
        request={detailRequest}
        canManage
        canApprove={canApprove}
        onClose={() => setDetailRequest(null)}
        onOpenStatusPicker={(target) => setPickerRequest(target)}
        onOpenPartialDelivery={(target) => setPartialRequest(target)}
        onOpenRequestApproval={(target) => {
          setDetailRequest(null);
          setApprovalRequestTarget(target);
        }}
        onApproveQuick={handleApproveQuick}
        onRejectOpen={(target) => {
          setDetailRequest(null);
          setRejectTarget(target);
        }}
        onCancelApproval={handleCancelApproval}
        onResolveIssue={handleResolveIssue}
        onUpdated={(updated) => {
          setDetailRequest(updated);
          refresh();
        }}
      />

      <RequestApprovalSheet
        request={approvalRequestTarget}
        onClose={() => setApprovalRequestTarget(null)}
        onSubmitted={(updated) => {
          if (detailRequest?.id === updated.id) setDetailRequest(updated);
          refresh();
        }}
      />

      <ApprovalDecisionSheet
        request={rejectTarget}
        mode={APPROVAL_STATUS.REJECTED}
        busy={Boolean(rejectTarget && busyReqId === rejectTarget.id)}
        onConfirm={handleConfirmDecision}
        onClose={() => setRejectTarget(null)}
      />
    </>
  );
}
