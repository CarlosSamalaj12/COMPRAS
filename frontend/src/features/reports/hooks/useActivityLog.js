import { useEffect } from 'react';
import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { SOCKET_EVENTS } from '../../../utils/constants.js';
import { reportsApi } from '../services/reportsService.js';

const ACTIVITY_EVENTS = [
  SOCKET_EVENTS.ACTIVITY_CREATED,
  SOCKET_EVENTS.REQUEST_CREATED,
  SOCKET_EVENTS.REQUEST_UPDATED,
  SOCKET_EVENTS.DAILY_CHANGED
];

export function useActivityLog({ category = '', search = '', from = '', to = '', page = 1 }) {
  const resource = useAsyncResource(
    () => reportsApi.activity({ category, search, from, to, page, limit: 30 }),
    [category, search, from, to, page]
  );

  useRealtime(ACTIVITY_EVENTS, () => {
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
