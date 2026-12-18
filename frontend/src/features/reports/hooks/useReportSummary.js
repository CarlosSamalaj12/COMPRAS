import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { SOCKET_EVENTS } from '../../../utils/constants.js';
import { reportsApi } from '../services/reportsService.js';

const REPORT_EVENTS = [SOCKET_EVENTS.REPORT_UPDATED, SOCKET_EVENTS.REQUEST_CREATED, SOCKET_EVENTS.REQUEST_UPDATED];

export function useReportSummary(filters) {
  const resource = useAsyncResource(() => reportsApi.summary(filters), [
    filters.from,
    filters.to,
    filters.areaId,
    filters.status
  ]);

  useRealtime(REPORT_EVENTS, () => {
    resource.refresh();
  });

  return resource;
}
