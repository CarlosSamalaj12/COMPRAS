import { apiRequest, buildQuery } from '../../../services/httpClient.js';

export const usersApi = {
  list: (params = {}) => apiRequest(`/api/users${buildQuery(params)}`).then((data) => data.items),
  create: (payload) => apiRequest('/api/users', { method: 'POST', body: payload }).then((data) => data.user),
  update: (id, payload) =>
    apiRequest(`/api/users/${id}`, { method: 'PATCH', body: payload }).then((data) => data.user),
  remove: (id) => apiRequest(`/api/users/${id}`, { method: 'DELETE' })
};
