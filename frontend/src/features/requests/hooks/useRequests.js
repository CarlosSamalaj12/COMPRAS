import { useCallback, useEffect, useRef, useState } from 'react';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useAuthStore } from '../../../store/authStore.js';
import { DEFAULT_ARCHIVED_STATUSES, REQUEST_STATUS, SOCKET_EVENTS } from '../../../utils/constants.js';
import { requestsApi } from '../services/requestsService.js';

const REQUEST_EVENTS = [
  SOCKET_EVENTS.REQUEST_CREATED,
  SOCKET_EVENTS.REQUEST_UPDATED,
  SOCKET_EVENTS.APPROVAL_REQUESTED,
  SOCKET_EVENTS.APPROVAL_DECIDED,
  SOCKET_EVENTS.RECEIPT_UPDATED,
  SOCKET_EVENTS.REQUEST_NUDGED,
  SOCKET_EVENTS.ARCHIVE_CONFIG_UPDATED
];

export function useRequests({
  view = 'active',
  status = '',
  approvalStatus = '',
  areaId = '',
  page = 1,
  search = '',
  archiveStatusesOverride = null
}) {
  const userAreaId = useAuthStore((state) => state.user?.areaId ?? null);
  const userRole = useAuthStore((state) => state.user?.role ?? '');
  const [updatingId, setUpdatingId] = useState(null);
  const overrideKey = Array.isArray(archiveStatusesOverride)
    ? archiveStatusesOverride.length > 0
      ? archiveStatusesOverride.join(',')
      : '__none__'
    : '';

  const resource = useAsyncResource(
    () =>
      requestsApi.list({
        view,
        status,
        approvalStatus,
        areaId,
        page,
        limit: 12,
        search,
        ...(overrideKey ? { archiveStatuses: overrideKey } : {})
      }),
    [view, status, approvalStatus, areaId, page, search, overrideKey, userAreaId, userRole]
  );
  const { refresh, setData } = resource;

  useRealtime(REQUEST_EVENTS, () => {
    refresh();
  });

  // Al volver a la app (móvil suspendido) sincroniza por si se perdió algún evento.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const filterRef = useRef({ view, status, archiveStatusesOverride });
  filterRef.current = { view, status, archiveStatusesOverride };

  const applyOptimisticTransition = useCallback(
    (request, nextStatus, deliveredItemIds = null) => {
      const previous = request.status;
      let movedToArchive = false;
      let restoredToActive = false;

      setData((data) => {
        if (!data) return data;
        const { view: currentView, status: activeFilter, archiveStatusesOverride: localOverride } = filterRef.current;
        const effectiveArchived = new Set(
          Array.isArray(localOverride)
            ? localOverride
            : data.archiveConfig?.archivedStatuses ?? DEFAULT_ARCHIVED_STATUSES
        );
        const wasArchived = effectiveArchived.has(previous);
        const willBeArchived = effectiveArchived.has(nextStatus);
        movedToArchive = !wasArchived && willBeArchived;
        restoredToActive = wasArchived && !willBeArchived;

        const counts =
          previous === nextStatus
            ? data.counts
            : {
                ...data.counts,
                [previous]: Math.max(0, (data.counts[previous] || 0) - 1),
                [nextStatus]: (data.counts[nextStatus] || 0) + 1
              };

        const leavesCurrentList =
          (activeFilter && activeFilter !== nextStatus) ||
          (!activeFilter && currentView === 'active' && willBeArchived) ||
          (!activeFilter && currentView === 'archived' && !willBeArchived);

        const deliveredSet = Array.isArray(deliveredItemIds)
          ? new Set(deliveredItemIds.map(Number))
          : null;

        const updateCard = (item) => {
          if (item.id !== request.id) return item;
          const nextItems = (item.items || []).map((entry) => {
            if (deliveredSet) {
              return { ...entry, delivered: deliveredSet.has(Number(entry.id)) };
            }
            if (nextStatus === REQUEST_STATUS.ENTREGADO) {
              return { ...entry, delivered: true };
            }
            return entry;
          });
          const deliveredCount = nextItems.filter((entry) => entry.delivered).length;
          return {
            ...item,
            status: nextStatus,
            items: nextItems,
            deliverySummary: {
              total: nextItems.length,
              delivered: deliveredCount,
              pending: Math.max(0, nextItems.length - deliveredCount)
            }
          };
        };

        const items = leavesCurrentList
          ? data.items.filter((item) => item.id !== request.id)
          : data.items.map(updateCard);
        const removed = items.length !== data.items.length;

        return {
          ...data,
          counts,
          items,
          pagination: {
            ...data.pagination,
            total: Math.max(0, data.pagination.total - (removed ? 1 : 0))
          }
        };
      });

      return { movedToArchive, restoredToActive };
    },
    [setData]
  );

  const changeStatus = useCallback(
    async (request, nextStatus, options = {}) => {
      const hasDeliveredIds = Array.isArray(options?.deliveredItemIds);
      if (!request || (request.status === nextStatus && !hasDeliveredIds) || updatingId) return false;
      const previous = request.status;
      const previousDeliveredIds = (request.items || [])
        .filter((item) => item.delivered && item.id != null)
        .map((item) => item.id);
      setUpdatingId(request.id);

      const { movedToArchive, restoredToActive } = applyOptimisticTransition(
        request,
        nextStatus,
        hasDeliveredIds ? options.deliveredItemIds : null
      );

      try {
        const updated = await requestsApi.updateStatus(request.id, nextStatus, options);
        setData((data) => {
          if (!data) return data;
          return {
            ...data,
            items: data.items.map((item) => (item.id === updated.id ? updated : item))
          };
        });
        refresh();
        return {
          ok: true,
          request: updated,
          previousStatus: previous,
          previousDeliveredIds,
          movedToArchive,
          restoredToActive
        };
      } catch (error) {
        refresh();
        return { ok: false, error };
      } finally {
        setUpdatingId(null);
      }
    },
    [applyOptimisticTransition, refresh, setData, updatingId]
  );

  const saveDelivery = useCallback(
    async (request, { deliveredItemIds, autoComplete = false, note = '' }) => {
      if (!request || updatingId) return false;
      const previous = request.status;
      const previousDeliveredIds = (request.items || [])
        .filter((item) => item.delivered && item.id != null)
        .map((item) => item.id);

      const totalItems = request.items?.length ?? 0;
      const uniqueIds = [...new Set(deliveredItemIds.map(Number))];
      const allDelivered = totalItems > 0 && uniqueIds.length === totalItems;
      const nextStatus =
        autoComplete && allDelivered ? REQUEST_STATUS.ENTREGADO : REQUEST_STATUS.ENTREGA_PARCIAL;

      setUpdatingId(request.id);
      const { movedToArchive, restoredToActive } = applyOptimisticTransition(request, nextStatus, uniqueIds);

      try {
        const updated = await requestsApi.updateDelivery(request.id, {
          deliveredItemIds: uniqueIds,
          autoComplete,
          note
        });
        setData((data) => {
          if (!data) return data;
          return {
            ...data,
            items: data.items.map((item) => (item.id === updated.id ? updated : item))
          };
        });
        refresh();
        return {
          ok: true,
          request: updated,
          previousStatus: previous,
          previousDeliveredIds,
          movedToArchive,
          restoredToActive
        };
      } catch (error) {
        refresh();
        return { ok: false, error };
      } finally {
        setUpdatingId(null);
      }
    },
    [applyOptimisticTransition, refresh, setData, updatingId]
  );

  return { ...resource, updatingId, changeStatus, saveDelivery };
}
