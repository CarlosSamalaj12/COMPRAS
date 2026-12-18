import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { SOCKET_EVENTS } from '../../../utils/constants.js';
import { dailyShoppingApi } from '../services/dailyShoppingService.js';

const DAILY_EVENTS = [SOCKET_EVENTS.DAILY_CHANGED];

export function useDailyShopping(date) {
  const resource = useAsyncResource(() => dailyShoppingApi.list(date), [date]);

  useRealtime(DAILY_EVENTS, () => {
    resource.refresh();
  });

  return resource;
}
