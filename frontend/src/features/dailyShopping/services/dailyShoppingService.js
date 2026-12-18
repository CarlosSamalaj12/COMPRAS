import { apiRequest, buildQuery } from '../../../services/httpClient.js';

export const dailyShoppingApi = {
  list: (date) => apiRequest(`/api/daily-shopping${buildQuery({ date })}`),
  create: (payload) => apiRequest('/api/daily-shopping', { method: 'POST', body: payload }).then((data) => data.item),
  update: (id, payload) =>
    apiRequest(`/api/daily-shopping/${id}`, { method: 'PATCH', body: payload }).then((data) => data.item)
};
