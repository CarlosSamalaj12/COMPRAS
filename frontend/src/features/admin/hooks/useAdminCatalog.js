import { useCallback } from 'react';
import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { catalogApi } from '../../../services/catalogService.js';
import { suppliersApi } from '../../../services/suppliersService.js';
import { SOCKET_EVENTS } from '../../../utils/constants.js';
import { usersApi } from '../services/adminService.js';

const AREA_EVENTS = [SOCKET_EVENTS.AREA_CHANGED];
const USER_EVENTS = [SOCKET_EVENTS.USER_UPDATED, SOCKET_EVENTS.USER_DELETED, SOCKET_EVENTS.AREA_CHANGED];
const SUPPLIER_EVENTS = [SOCKET_EVENTS.SUPPLIER_CHANGED];

export function useAdminCatalog() {
  const areasResource = useAsyncResource(() => catalogApi.areas({ includeInactive: true }), []);
  const usersResource = useAsyncResource(() => usersApi.list(), []);
  const suppliersResource = useAsyncResource(() => suppliersApi.list({ includeInactive: true }), []);

  const reloadAreas = useCallback(() => areasResource.refresh(), [areasResource.refresh]);
  const reloadUsers = useCallback(() => usersResource.refresh(), [usersResource.refresh]);
  const reloadSuppliers = useCallback(() => suppliersResource.refresh(), [suppliersResource.refresh]);

  useRealtime(AREA_EVENTS, reloadAreas);
  useRealtime(USER_EVENTS, reloadUsers);
  useRealtime(SUPPLIER_EVENTS, reloadSuppliers);

  return {
    areasResource,
    usersResource,
    suppliersResource,
    reloadAreas,
    reloadUsers,
    reloadSuppliers
  };
}
