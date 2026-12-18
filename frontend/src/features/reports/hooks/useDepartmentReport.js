import { useEffect } from 'react';
import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { SOCKET_EVENTS } from '../../../utils/constants.js';
import { reportsApi } from '../services/reportsService.js';

const EVENTS = [
  SOCKET_EVENTS.REPORT_UPDATED,
  SOCKET_EVENTS.REQUEST_CREATED,
  SOCKET_EVENTS.REQUEST_UPDATED
];

export function useDepartmentReport(filters) {
  const { from, to, areaId, status } = filters;
  const resource = useAsyncResource(
    () => reportsApi.departments({ from, to, areaId, status }),
    [from, to, areaId, status]
  );

  useRealtime(EVENTS, () => {
    resource.refresh();
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') resource.refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [resource.refresh]);

  return resource;
}
