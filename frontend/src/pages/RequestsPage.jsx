import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive,
  Building2,
  CheckCircle2,
  ChevronDown,
  Inbox,
  Info,
  Plus,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { EmptyState, ErrorState, LoadingBlock } from '../components/StateViews.jsx';
import { ArchiveRulesSheet } from '../features/requests/components/ArchiveRulesSheet.jsx';
import { NewRequestModal } from '../features/requests/components/NewRequestModal.jsx';
import { PartialDeliverySheet } from '../features/requests/components/PartialDeliverySheet.jsx';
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
  DEFAULT_ARCHIVED_STATUSES,
  REQUEST_STATUS,
  ROLES,
  SOCKET_EVENTS,
  STATUS_LIST,
  STATUS_META
} from '../utils/constants.js';
import { pluralize } from '../utils/format.js';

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
  const canManage = user.role === ROLES.COMPRAS || user.role === ROLES.ADMIN;
  const canCreate = user.role === ROLES.ADMIN || Boolean(user.areaId);

  const [activeTab, setActiveTab] = useState('active');
  const [modalOpen, setModalOpen] = useState(
    () => searchParams.get('new') === '1' || searchParams.get('nuevo') === '1'
  );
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
    setPage(1);
  };

  const handleStatusFilter = (value) => {
    setStatusFilter(value);
    setPage(1);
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

  const handleCreated = (created) => {
    setModalOpen(false);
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
            onClick={() => setModalOpen(true)}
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

        <StatusFilterBar
          value={statusFilter}
          onChange={handleStatusFilter}
          counts={counts}
          statuses={tabStatuses}
          allLabel={activeTab === 'active' ? 'Todas' : 'Todas archivadas'}
        />

        {status === 'loading' && !data ? <LoadingBlock label="Cargando solicitudes…" /> : null}

        {status === 'error' && !data ? <ErrorState error={error} onRetry={reload} /> : null}

        {data && items.length === 0 ? (
          search || statusFilter || areaFilter ? (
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
                  <Button size="sm" onClick={() => setModalOpen(true)}>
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
          <div className="req-cards-grid">
            {items.map((request) => (
              <RequestCard
                key={request.id}
                request={request}
                canManage={canManage}
                busy={updatingId === request.id}
                isArchived={archivedSet.has(request.status)}
                showRequester={canManage}
                onOpenStatusPicker={setPickerRequest}
                onOpenDetails={setDetailRequest}
                onOpenPartialDelivery={setPartialRequest}
              />
            ))}
          </div>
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
          onClick={() => setModalOpen(true)}
          aria-label="Nueva solicitud de compra"
        >
          <Plus size={20} aria-hidden="true" />
          <span>Nueva</span>
        </button>
      ) : null}

      <NewRequestModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={handleCreated}
        user={user}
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
        onClose={() => setDetailRequest(null)}
        onOpenStatusPicker={(target) => setPickerRequest(target)}
        onOpenPartialDelivery={(target) => setPartialRequest(target)}
      />
    </>
  );
}
