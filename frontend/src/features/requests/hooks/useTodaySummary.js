import { useEffect } from 'react';
import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { SOCKET_EVENTS } from '../../../utils/constants.js';
import { requestsApi } from '../services/requestsService.js';

const TODAY_EVENTS = [
  SOCKET_EVENTS.REQUEST_CREATED,
  SOCKET_EVENTS.REQUEST_UPDATED,
  SOCKET_EVENTS.APPROVAL_REQUESTED,
  SOCKET_EVENTS.APPROVAL_DECIDED,
  SOCKET_EVENTS.RECEIPT_UPDATED,
  SOCKET_EVENTS.REQUEST_NUDGED,
  SOCKET_EVENTS.DAILY_CHANGED,
  SOCKET_EVENTS.REMINDER_CONFIG_UPDATED
];

export function useTodaySummary(enabled = true) {
  const resource = useAsyncResource(
    () => (enabled ? requestsApi.todaySummary() : Promise.resolve(null)),
    [enabled]
  );

  useRealtime(TODAY_EVENTS, () => {
    if (enabled) resource.refresh();
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const onVisible = () => {
      if (document.visibilityState === 'visible') resource.refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enabled, resource.refresh]);

  return resource;
}
