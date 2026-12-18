import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Inbox,
  Info,
  Layers,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { EmptyState, ErrorState, LoadingBlock } from '../components/StateViews.jsx';
import { ApprovalDecisionSheet } from '../features/requests/components/ApprovalDecisionSheet.jsx';
import { ArchiveRulesSheet } from '../features/requests/components/ArchiveRulesSheet.jsx';
import { NewRequestModal } from '../features/requests/components/NewRequestModal.jsx';
import { NudgeRequestSheet } from '../features/requests/components/NudgeRequestSheet.jsx';
import { PartialDeliverySheet } from '../features/requests/components/PartialDeliverySheet.jsx';
import { ReceiptIssueSheet } from '../features/requests/components/ReceiptIssueSheet.jsx';
import { RequestApprovalSheet } from '../features/requests/components/RequestApprovalSheet.jsx';
import { RequestCard } from '../features/requests/components/RequestCard.jsx';
import { RequestDetailsSheet } from '../features/requests/components/RequestDetailsSheet.jsx';
import { StatusFilterBar } from '../features/requests/components/StatusFilterBar.jsx';
import { StatusPickerSheet } from '../features/requests/components/StatusPickerSheet.jsx';
import { useRequests } from '../features/requests/hooks/useRequests.js';
import { requestsApi } from '../features/requests/services/requestsService.js';
import { useAsyncResource } from '../hooks/useAsyncResource.js';
import { useRealtime } from '../hooks/useSocket.jsx';
import { catalogApi } from '../services/catalogService.js';
import { useAuthStore } from '../store/authStore.js';
import { toast } from '../store/toastStore.js';
import {
  APPROVAL_STATUS,
  DEFAULT_ARCHIVED_STATUSES,
  isAdminRole,
  isApproverRole,
  isPurchasingRole,
  RECEIPT_STATUS,
  REQUEST_STATUS,
  SOCKET_EVENTS,
  STATUS_LIST,
  STATUS_META
} from '../utils/constants.js';
import { pluralize } from '../utils/format.js';
import { getDueUrgency } from '../utils/workflow.js';

const VALID_STATUS_SET = new Set(STATUS_LIST.map((item) => item.value));

function readLocalOverride(userId) {
  if (!userId) return null;
  try {
    const raw = window.localStorage.getItem(`compras_archive_override_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((item) => VALID_STATUS_SET.has(item));
  } catch {
    return null;
  }
}

function writeLocalOverride(userId, statuses) {
  if (!userId) return;
  try {
    if (statuses === null) {
      window.localStorage.removeItem(`compras_archive_override_${userId}`);
    } else {
      window.localStorage.setItem(`compras_archive_override_${userId}`, JSON.stringify(statuses));
    }
  } catch {
    // Sin acceso a localStorage.
  }
}

function formatArchiveSummary(archivedStatuses) {
  if (!archivedStatuses || archivedStatuses.length === 0) {
    return 'Auto-archivo desactivado · todas en Activas';
  }
  const labels = archivedStatuses.map((status) => STATUS_META[status]?.short || status);
  if (labels.length <= 2) {
    return `Auto-archivo: ${labels.join(', ')}`;
  }
  return `Auto-archivo: ${labels.slice(0, 2).join(', ')} y ${labels.length - 2} más`;
}

export function RequestsPage() {
  const user = useAuthStore((state) => state.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const canManage = isPurchasingRole(user.role);
  const canApprove = isApproverRole(user.role);
  const canCreate = isAdminRole(user.role) || Boolean(user.areaId);

  const [activeTab, setActiveTab] = useState('active');
  const [groupMode, setGroupMode] = useState('status');
  const [approvalFilter, setApprovalFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(
    () => searchParams.get('new') === '1' || searchParams.get('nuevo') === '1'
  );
  const [repeatDraft, setRepeatDraft] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [areaFilter, setAreaFilter] = useState('');
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [pickerRequest, setPickerRequest] = useState(null);
  const [partialRequest, setPartialRequest] = useState(null);
  const [detailRequest, setDetailRequest] = useState(null);
  const [approvalRequestTarget, setApprovalRequestTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [receiptIssueTarget, setReceiptIssueTarget] = useState(null);
  const [nudgeTarget, setNudgeTarget] = useState(null);
  const [approvalBusyId, setApprovalBusyId] = useState(null);
  const [localOverride, setLocalOverride] = useState(() =>
    canManage ? null : readLocalOverride(user.id)
  );

  const areasResource = useAsyncResource(
    () => (canManage ? catalogApi.areas() : Promise.resolve([])),
    [canManage]
  );
  const areas = areasResource.data || [];
  useRealtime([SOCKET_EVENTS.AREA_CHANGED], () => {
    if (canManage) areasResource.refresh();
  });

  useEffect(() => {
    if (!canManage) setAreaFilter('');
  }, [canManage]);

  useEffect(() => {
    setLocalOverride(canManage ? null : readLocalOverride(user.id));
  }, [canManage, user.id]);

  useEffect(() => {
    if (searchParams.has('new') || searchParams.has('nuevo') || searchParams.has('focus')) {
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      next.delete('nuevo');
      next.delete('focus');
      setSearchParams(next, { replace: true });
    }
    // Solo al entrar a la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { status, data, error, reload, refresh, updatingId, changeStatus, saveDelivery } = useRequests({
    view: activeTab,
    status: statusFilter,
    approvalStatus: canManage ? approvalFilter : '',
    areaId: canManage ? areaFilter : '',
    page,
    search,
    archiveStatusesOverride: canManage ? null : localOverride
  });

  const teamArchivedStatuses = data?.archiveConfig?.archivedStatuses ?? DEFAULT_ARCHIVED_STATUSES;
  const effectiveArchivedStatuses =
    !canManage && Array.isArray(localOverride) ? localOverride : teamArchivedStatuses;

  const archivedSet = useMemo(
    () => new Set(effectiveArchivedStatuses),
    [effectiveArchivedStatuses]
  );

  const activeStatuses = useMemo(
    () => STATUS_LIST.filter((item) => !archivedSet.has(item.value)),
    [archivedSet]
  );
  const archivedStatusesList = useMemo(
    () => STATUS_LIST.filter((item) => archivedSet.has(item.value)),
    [archivedSet]
  );

  const tabStatuses = activeTab === 'active' ? activeStatuses : archivedStatusesList;

  const counts = data?.counts || null;
  const activeCount = useMemo(() => {
    if (!counts) return null;
    return activeStatuses.reduce((sum, item) => sum + (counts[item.value] || 0), 0);
  }, [counts, activeStatuses]);

  const archivedCount = useMemo(() => {
    if (!counts) return null;
    return archivedStatusesList.reduce((sum, item) => sum + (counts[item.value] || 0), 0);
  }, [counts, archivedStatusesList]);

  useEffect(() => {
    if (statusFilter && !tabStatuses.some((item) => item.value === statusFilter)) {
      setStatusFilter('');
      setPage(1);
    }
  }, [statusFilter, tabStatuses]);

  useEffect(() => {
    if (data && page > data.pagination.totalPages) {
      setPage(data.pagination.totalPages);
    }
  }, [data, page]);

  // Mantiene sincronizado el detalle abierto si llega una actualización en tiempo real.
  useEffect(() => {
    if (!detailRequest || !data?.items) return;
    const fresh = data.items.find((item) => item.id === detailRequest.id);
    if (fresh && fresh.updatedAt !== detailRequest.updatedAt) {
      setDetailRequest(fresh);
    }
  }, [data?.items, detailRequest]);

  const handleTabChange = (nextTab) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    setStatusFilter('');
    setApprovalFilter('');
    setPage(1);
  };

  const handleStatusFilter = (value) => {
    setStatusFilter(value);
    setApprovalFilter('');
    setPage(1);
  };

  const handleApprovalFilter = (value) => {
    const next = approvalFilter === value ? '' : value;
    setApprovalFilter(next);
    if (next) setStatusFilter('');
    setPage(1);
  };

  const handleApproveQuick = async (request) => {
    if (!request || approvalBusyId) return;
    setApprovalBusyId(request.id);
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
      setApprovalBusyId(null);
    }
  };

  const handleConfirmDecision = async (request, { decision, note }) => {
    if (!request || approvalBusyId) return;
    setApprovalBusyId(request.id);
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
      setApprovalBusyId(null);
    }
  };

  const canConfirmFor = (request) =>
    Boolean(request && (canApprove || (user.areaId != null && request.areaId === user.areaId)));

  const handleConfirmReceiptQuick = async (request) => {
    if (!request || approvalBusyId) return;
    setApprovalBusyId(request.id);
    try {
      const updated = await requestsApi.confirmReceipt(request.id, {
        status: RECEIPT_STATUS.CONFIRMED,
        note: ''
      });
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.success(`Recibido confirmado para solicitud #${request.id}. ¡Gracias!`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo confirmar la recepción.');
    } finally {
      setApprovalBusyId(null);
    }
  };

  const handleSubmitReceiptIssue = async (request, { status: receiptStatus, note }) => {
    if (!request || approvalBusyId) return;
    setApprovalBusyId(request.id);
    try {
      const updated = await requestsApi.confirmReceipt(request.id, {
        status: receiptStatus,
        note
      });
      setReceiptIssueTarget(null);
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.info(`Reporte de faltante/daño enviado a Compras (Solicitud #${request.id}).`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo enviar el reporte.');
    } finally {
      setApprovalBusyId(null);
    }
  };

  const handleResolveReceiptIssue = async (request) => {
    if (!request || approvalBusyId) return;
    setApprovalBusyId(request.id);
    try {
      const updated = await requestsApi.confirmReceipt(request.id, {
        status: RECEIPT_STATUS.NONE,
        note: ''
      });
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.success(`Incidencia resuelta en solicitud #${request.id}.`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo marcar la incidencia como resuelta.');
    } finally {
      setApprovalBusyId(null);
    }
  };

  const handleSubmitNudge = async (request, { note }) => {
    if (!request || approvalBusyId) return;
    setApprovalBusyId(request.id);
    try {
      const updated = await requestsApi.nudge(request.id, { note });
      setNudgeTarget(null);
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.success(`Recordatorio enviado a Compras para la solicitud #${request.id}.`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo enviar el recordatorio.');
    } finally {
      setApprovalBusyId(null);
    }
  };

  const handleCancelApproval = async (request) => {
    if (!request || approvalBusyId) return;
    setApprovalBusyId(request.id);
    try {
      const updated = await requestsApi.cancelApproval(request.id);
      if (detailRequest?.id === request.id) setDetailRequest(updated);
      refresh();
      toast.info(`Solicitud de autorización retirada para pedido #${request.id}.`);
    } catch (err) {
      toast.error(err?.message || 'No se pudo cancelar la solicitud de autorización.');
    } finally {
      setApprovalBusyId(null);
    }
  };

  const handleAreaFilter = (value) => {
    setAreaFilter(value);
    setPage(1);
  };

  const handleUndoStatus = async (request, previousStatus, previousDeliveredIds = null) => {
    if (!request || !previousStatus) return;
    const options = Array.isArray(previousDeliveredIds)
      ? { deliveredItemIds: previousDeliveredIds }
      : {};
    const undoResult = await changeStatus(request, previousStatus, options);
    if (undoResult?.ok) {
      toast.info(`Solicitud #${request.id} restaurada a "${previousStatus}".`);
    } else if (undoResult?.error) {
      toast.error(undoResult.error.message || 'No se pudo deshacer el cambio.');
    }
  };

  const handleChangeStatus = async (request, nextStatus) => {
    setPickerRequest(null);

    // Si elige "Entrega parcial", abrimos el checklist para marcar qué productos llegaron y cuáles faltan.
    if (nextStatus === REQUEST_STATUS.ENTREGA_PARCIAL) {
      setPartialRequest(request);
      return;
    }

    const result = await changeStatus(request, nextStatus);
    if (result?.ok) {
      if (detailRequest?.id === request.id) {
        setDetailRequest(result.request);
      }
      if (result.movedToArchive) {
        toast.success(`Solicitud #${request.id} archivada (${nextStatus})`, {
          duration: 5500,
          action: {
            label: 'Deshacer',
            onClick: () =>
              handleUndoStatus(result.request, result.previousStatus, result.previousDeliveredIds)
          }
        });
      } else if (result.restoredToActive) {
        toast.success(`Solicitud #${request.id} volvió a Activas (${nextStatus})`, {
          duration: 5000,
          action: {
            label: 'Deshacer',
            onClick: () =>
              handleUndoStatus(result.request, result.previousStatus, result.previousDeliveredIds)
          }
        });
      } else {
        toast.success(`Solicitud #${request.id}: ${nextStatus}`);
      }
    } else if (result?.error) {
      toast.error(result.error.message || 'No se pudo cambiar el estado.');
    }
  };

  const handleAdvanceStep = (request, nextAction) => {
    if (!nextAction) return;
    if (nextAction.openPartial) {
      setPartialRequest(request);
      return;
    }
    if (nextAction.nextStatus) {
      void handleChangeStatus(request, nextAction.nextStatus);
    }
  };

  const handleSavePartialDelivery = async (request, { deliveredItemIds, autoComplete }) => {
    const result = await saveDelivery(request, { deliveredItemIds, autoComplete });
    if (result?.ok) {
      setPartialRequest(null);
      if (detailRequest?.id === request.id) {
        setDetailRequest(result.request);
      }
      const summary = result.request.deliverySummary;
      if (result.movedToArchive) {
        toast.success(`Solicitud #${request.id} completada y archivada (${result.request.status})`, {
          duration: 5500,
          action: {
            label: 'Deshacer',
            onClick: () =>
              handleUndoStatus(result.request, result.previousStatus, result.previousDeliveredIds)
          }
        });
      } else if (summary) {
        const pendingText =
          summary.pending === 0
            ? 'todos entregados'
            : summary.pending === 1
              ? 'falta 1'
              : `faltan ${summary.pending}`;
        toast.success(
          `Solicitud #${request.id}: ${summary.delivered}/${summary.total} entregados (${pendingText})`
        );
      } else {
        toast.success(`Entrega parcial actualizada en solicitud #${request.id}.`);
      }
    } else if (result?.error) {
      toast.error(result.error.message || 'No se pudo guardar la entrega parcial.');
    }
  };

  const handleSaveRules = async (nextStatuses) => {
    if (canManage) {
      setSavingRules(true);
      try {
        await requestsApi.updateArchiveConfig(nextStatuses);
        setRulesOpen(false);
        setStatusFilter('');
        setPage(1);
        refresh();
        toast.success(
          nextStatuses.length > 0
            ? `Auto-archivo actualizado (${pluralize(nextStatuses.length, 'estado')}).`
            : 'Auto-archivo desactivado: todas las solicitudes quedan visibles en Activas.'
        );
      } catch (requestError) {
        toast.error(requestError?.message || 'No se pudieron guardar las reglas de archivo.');
      } finally {
        setSavingRules(false);
      }
    } else {
      writeLocalOverride(user.id, nextStatuses);
      setLocalOverride(nextStatuses);
      setRulesOpen(false);
      setStatusFilter('');
      setPage(1);
      toast.success('Vista de auto-archivo actualizada en este dispositivo.');
    }
  };

  const handleResetToTeam = () => {
    writeLocalOverride(user.id, null);
    setLocalOverride(null);
    setRulesOpen(false);
    setStatusFilter('');
    setPage(1);
    toast.info('Usando las reglas de auto-archivo del equipo.');
  };

  const handleOpenNewModal = () => {
    setRepeatDraft(null);
    setModalOpen(true);
  };

  const handleRepeatRequest = (source) => {
    if (!source || !canCreate) return;
    setRepeatDraft(source);
    setModalOpen(true);
  };

  const handleCreated = (created) => {
    setModalOpen(false);
    setRepeatDraft(null);
    const createdIsArchived = Boolean(created?.status && archivedSet.has(created.status));
    if (createdIsArchived) {
      toast.info(
        `Solicitud #${created.id} enviada. Aparece en Archivadas porque “${created.status}” tiene auto-archivo activo.`,
        {
          duration: 6000,
          action: {
            label: 'Ver archivadas',
            onClick: () => handleTabChange('archived')
          }
        }
      );
      refresh();
      return;
    }

    toast.success(`Solicitud #${created?.id ?? ''} enviada a Compras.`.replace('  ', ' '));
    const wasDefaultView = activeTab === 'active' && statusFilter === '' && page === 1 && search === '';
    setActiveTab('active');
    setStatusFilter('');
    setPage(1);
    setSearchInput('');
    setSearch('');
    if (wasDefaultView) reload();
  };

  const items = data?.items || [];
  const pagination = data?.pagination;
  const archiveRuleCount = effectiveArchivedStatuses.length;

  const urgencyGroups = useMemo(() => {
    if (activeTab !== 'active' || groupMode !== 'urgency') return [];
    const buckets = [
      { key: 'overdue', title: 'Atrasadas', tone: 'overdue', items: [] },
      { key: 'today', title: 'Para hoy', tone: 'today', items: [] },
      { key: 'upcoming', title: 'Próximos días', tone: 'upcoming', items: [] },
      { key: 'other', title: 'Otros', tone: 'other', items: [] }
    ];
    for (const item of items) {
      const urgency = getDueUrgency(item.requestDate, item.status);
      if (urgency.kind === 'overdue') buckets[0].items.push(item);
      else if (urgency.kind === 'today') buckets[1].items.push(item);
      else if (urgency.kind === 'tomorrow' || urgency.kind === 'upcoming') buckets[2].items.push(item);
      else buckets[3].items.push(item);
    }
    return buckets.filter((bucket) => bucket.items.length > 0);
  }, [activeTab, groupMode, items]);

  return (
    <>
      <header className="req-page-header">
        <div className="req-page-header-copy">
          <p className="eyebrow req-desktop-eyebrow">
            {canManage ? 'Bandeja de Compras' : user.areaName || 'Área solicitante'}
          </p>
          <h1>{canManage ? 'Solicitudes de compra' : 'Mis solicitudes'}</h1>
        </div>

        <div className="req-page-header-actions">
          <button
            type="button"
            className="req-rules-icon-btn"
            onClick={() => setRulesOpen(true)}
            aria-label={`Configurar reglas de auto-archivo (${archiveRuleCount} activos)`}
            title="Reglas de auto-archivo"
          >
            <SlidersHorizontal size={19} aria-hidden="true" />
            <span className="req-rules-btn-label">Auto-archivo</span>
            <span className="req-rules-badge">{archiveRuleCount}</span>
          </button>

          <Button
            className="req-desktop-new-btn"
            onClick={handleOpenNewModal}
            disabled={!canCreate}
            title={!canCreate ? 'Tu usuario no tiene un área asignada.' : undefined}
          >
            <Plus size={18} aria-hidden="true" /> Nueva solicitud
          </Button>
        </div>
      </header>

      <section className="page-content req-page-content">
        <div className="req-segmented" role="tablist" aria-label="Bandeja de solicitudes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'active'}
            className={`req-segment-btn ${activeTab === 'active' ? 'is-active' : ''}`}
            onClick={() => handleTabChange('active')}
          >
            <span>Activas</span>
            {activeCount !== null ? <span className="req-segment-count">{activeCount}</span> : null}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'archived'}
            className={`req-segment-btn ${activeTab === 'archived' ? 'is-active' : ''}`}
            onClick={() => handleTabChange('archived')}
          >
            <Archive size={16} aria-hidden="true" />
            <span>Archivadas</span>
            {archivedCount !== null ? <span className="req-segment-count">{archivedCount}</span> : null}
          </button>
        </div>

        <div className="req-archive-banner">
          <div className="req-archive-banner-copy">
            <Info size={16} aria-hidden="true" />
            <span>{formatArchiveSummary(effectiveArchivedStatuses)}</span>
          </div>
          <button
            type="button"
            className="req-archive-banner-btn"
            onClick={() => setRulesOpen(true)}
          >
            Configurar
          </button>
        </div>

        <div className="toolbar req-toolbar">
          <div className="search-box req-search-box">
            <Search size={18} className="search-icon" aria-hidden="true" />
            <input
              type="search"
              className="search-input req-search-input"
              placeholder="Buscar por folio, producto, área o proveedor…"
              aria-label="Buscar solicitudes"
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

          {canManage ? (
            <div className={`req-area-filter ${areaFilter ? 'is-filtered' : ''}`}>
              <Building2 size={16} className="req-area-filter-icon" aria-hidden="true" />
              <select
                className="req-area-filter-select"
                aria-label="Filtrar por departamento"
                value={areaFilter}
                onChange={(event) => handleAreaFilter(event.target.value)}
              >
                <option value="">Todos los departamentos</option>
                {areas.map((area) => (
                  <option key={area.id} value={String(area.id)}>
                    {area.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="req-area-filter-chevron" aria-hidden="true" />
            </div>
          ) : null}
        </div>

        {activeTab === 'active' ? (
          <div className="req-controls-row">
            <div className="req-group-mode" role="group" aria-label="Cómo ordenar la vista">
              <button
                type="button"
                className={`req-group-mode-btn ${groupMode === 'status' ? 'is-active' : ''}`}
                onClick={() => setGroupMode('status')}
              >
                <Layers size={14} aria-hidden="true" />
                <span>Por estado</span>
              </button>
              <button
                type="button"
                className={`req-group-mode-btn ${groupMode === 'urgency' ? 'is-active' : ''}`}
                onClick={() => {
                  setGroupMode('urgency');
                  if (statusFilter) {
                    setStatusFilter('');
                    setPage(1);
                  }
                }}
              >
                <CalendarClock size={14} aria-hidden="true" />
                <span>Por urgencia</span>
              </button>
            </div>

            {canManage ? (
              <div className="req-approval-pills" role="group" aria-label="Filtrar por autorización">
                <button
                  type="button"
                  className={`req-approval-pill is-pending ${approvalFilter === APPROVAL_STATUS.PENDING ? 'is-active' : ''}`}
                  onClick={() => handleApprovalFilter(APPROVAL_STATUS.PENDING)}
                >
                  <ShieldAlert size={13} aria-hidden="true" />
                  <span>Por autorizar</span>
                </button>
                <button
                  type="button"
                  className={`req-approval-pill is-approved ${approvalFilter === APPROVAL_STATUS.APPROVED ? 'is-active' : ''}`}
                  onClick={() => handleApprovalFilter(APPROVAL_STATUS.APPROVED)}
                >
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>Autorizadas</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {activeTab !== 'active' || groupMode === 'status' ? (
          <StatusFilterBar
            value={statusFilter}
            onChange={handleStatusFilter}
            counts={counts}
            statuses={tabStatuses}
            allLabel={activeTab === 'active' ? 'Todas' : 'Todas archivadas'}
          />
        ) : null}

        {status === 'loading' && !data ? <LoadingBlock label="Cargando solicitudes…" /> : null}

        {status === 'error' && !data ? <ErrorState error={error} onRetry={reload} /> : null}

        {data && items.length === 0 ? (
          search || statusFilter || areaFilter || approvalFilter ? (
            <EmptyState
              icon={Inbox}
              title="No hay solicitudes con ese filtro"
              message="Prueba con otro departamento, otro estado, limpia la búsqueda o revisa la otra pestaña."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    handleStatusFilter('');
                    setApprovalFilter('');
                    handleAreaFilter('');
                    setSearchInput('');
                  }}
                >
                  Limpiar filtros
                </Button>
              }
            />
          ) : activeTab === 'active' ? (
            <EmptyState
              icon={archivedCount > 0 ? CheckCircle2 : Inbox}
              title={archivedCount > 0 ? '¡Bandeja al día!' : 'Aún no hay solicitudes'}
              message={
                archivedCount > 0
                  ? `No tienes solicitudes pendientes en Activas. Hay ${pluralize(archivedCount, 'solicitud archivada', 'solicitudes archivadas')}.`
                  : canManage
                    ? 'Cuando un área envíe un pedido aparecerá aquí en tiempo real.'
                    : 'Crea la primera solicitud de compra para tu área.'
              }
              action={
                archivedCount > 0 ? (
                  <Button variant="secondary" size="sm" onClick={() => handleTabChange('archived')}>
                    <Archive size={16} aria-hidden="true" /> Ver archivadas ({archivedCount})
                  </Button>
                ) : canCreate ? (
                  <Button size="sm" onClick={handleOpenNewModal}>
                    <Plus size={16} aria-hidden="true" /> Nueva solicitud
                  </Button>
                ) : null
              }
            />
          ) : (
            <EmptyState
              icon={Archive}
              title={
                archiveRuleCount === 0
                  ? 'El auto-archivo está desactivado'
                  : 'No hay solicitudes archivadas'
              }
              message={
                archiveRuleCount === 0
                  ? 'Activa al menos un estado en las reglas de auto-archivo para mover tareas cerradas aquí.'
                  : 'Cuando una solicitud pase a alguno de los estados configurados aparecerá automáticamente aquí.'
              }
              action={
                <Button variant="secondary" size="sm" onClick={() => setRulesOpen(true)}>
                  <SlidersHorizontal size={15} aria-hidden="true" /> Configurar auto-archivo
                </Button>
              }
            />
          )
        ) : null}

        {items.length > 0 ? (
          activeTab === 'active' && groupMode === 'urgency' ? (
            <div className="req-urgency-groups">
              {urgencyGroups.map((group) => (
                <section key={group.key} className="req-urgency-section">
                  <h2 className={`req-urgency-heading is-${group.tone}`}>
                    <span className="status-dot" aria-hidden="true" />
                    <span>{group.title}</span>
                    <span className="req-urgency-count">{group.items.length}</span>
                  </h2>
                  <div className="req-cards-grid">
                    {group.items.map((request) => (
                      <RequestCard
                        key={request.id}
                        request={request}
                        canManage={canManage}
                        canApprove={canApprove}
                        canConfirmReceipt={canConfirmFor(request)}
                        busy={updatingId === request.id || approvalBusyId === request.id}
                        isArchived={archivedSet.has(request.status)}
                        showRequester={canManage}
                        onOpenStatusPicker={setPickerRequest}
                        onOpenDetails={setDetailRequest}
                        onOpenPartialDelivery={setPartialRequest}
                        onAdvanceStep={handleAdvanceStep}
                        onOpenRequestApproval={setApprovalRequestTarget}
                        onApproveQuick={handleApproveQuick}
                        onRejectOpen={setRejectTarget}
                        onRepeatRequest={canCreate ? handleRepeatRequest : undefined}
                        onConfirmReceiptQuick={handleConfirmReceiptQuick}
                        onReportIssueOpen={setReceiptIssueTarget}
                        onNudgeOpen={setNudgeTarget}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="req-cards-grid">
              {items.map((request) => (
                <RequestCard
                  key={request.id}
                  request={request}
                  canManage={canManage}
                  canApprove={canApprove}
                  canConfirmReceipt={canConfirmFor(request)}
                  busy={updatingId === request.id || approvalBusyId === request.id}
                  isArchived={archivedSet.has(request.status)}
                  showRequester={canManage}
                  onOpenStatusPicker={setPickerRequest}
                  onOpenDetails={setDetailRequest}
                  onOpenPartialDelivery={setPartialRequest}
                  onAdvanceStep={handleAdvanceStep}
                  onOpenRequestApproval={setApprovalRequestTarget}
                  onApproveQuick={handleApproveQuick}
                  onRejectOpen={setRejectTarget}
                  onRepeatRequest={canCreate ? handleRepeatRequest : undefined}
                  onConfirmReceiptQuick={handleConfirmReceiptQuick}
                  onReportIssueOpen={setReceiptIssueTarget}
                  onNudgeOpen={setNudgeTarget}
                />
              ))}
            </div>
          )
        ) : null}

        {pagination ? (
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPrevious={() => setPage((current) => Math.max(1, current - 1))}
            onNext={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
          />
        ) : null}

        {items.length > 0 && status === 'success' ? (
          <p className="list-footnote">
            Mostrando {items.length} de {pagination?.total ?? items.length}{' '}
            {activeTab === 'active' ? 'solicitudes activas' : 'solicitudes archivadas'}
          </p>
        ) : null}
      </section>

      {canCreate ? (
        <button
          type="button"
          className="req-mobile-fab"
          onClick={handleOpenNewModal}
          aria-label="Nueva solicitud de compra"
        >
          <Plus size={20} aria-hidden="true" />
          <span>Nueva</span>
        </button>
      ) : null}

      <NewRequestModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setRepeatDraft(null);
        }}
        onCreated={handleCreated}
        user={user}
        initialDraft={repeatDraft}
      />

      <ArchiveRulesSheet
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        archivedStatuses={effectiveArchivedStatuses}
        teamArchivedStatuses={teamArchivedStatuses}
        counts={counts}
        canManageTeam={canManage}
        hasLocalOverride={!canManage && localOverride !== null}
        saving={savingRules}
        onSave={handleSaveRules}
        onResetToTeam={handleResetToTeam}
      />

      <StatusPickerSheet
        request={pickerRequest}
        archivedStatuses={effectiveArchivedStatuses}
        busy={Boolean(pickerRequest && updatingId === pickerRequest.id)}
        onSelect={handleChangeStatus}
        onClose={() => setPickerRequest(null)}
      />

      <PartialDeliverySheet
        request={partialRequest}
        busy={Boolean(partialRequest && updatingId === partialRequest.id)}
        onSave={handleSavePartialDelivery}
        onClose={() => setPartialRequest(null)}
      />

      <RequestDetailsSheet
        request={detailRequest}
        canManage={canManage}
        canApprove={canApprove}
        canCreate={canCreate}
        canConfirmReceipt={canConfirmFor(detailRequest)}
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
        onRepeatRequest={canCreate ? handleRepeatRequest : undefined}
        onConfirmReceiptQuick={handleConfirmReceiptQuick}
        onReportIssueOpen={setReceiptIssueTarget}
        onResolveIssue={handleResolveReceiptIssue}
        onNudgeOpen={setNudgeTarget}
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
        busy={Boolean(rejectTarget && approvalBusyId === rejectTarget.id)}
        onConfirm={handleConfirmDecision}
        onClose={() => setRejectTarget(null)}
      />

      <ReceiptIssueSheet
        request={receiptIssueTarget}
        busy={Boolean(receiptIssueTarget && approvalBusyId === receiptIssueTarget.id)}
        onSubmit={handleSubmitReceiptIssue}
        onClose={() => setReceiptIssueTarget(null)}
      />

      <NudgeRequestSheet
        request={nudgeTarget}
        busy={Boolean(nudgeTarget && approvalBusyId === nudgeTarget.id)}
        onSubmit={handleSubmitNudge}
        onClose={() => setNudgeTarget(null)}
      />
    </>
  );
}
