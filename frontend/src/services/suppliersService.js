import { apiRequest, buildQuery } from './httpClient.js';

export const suppliersApi = {
  list: ({ includeInactive = false } = {}) =>
    apiRequest(`/api/suppliers${buildQuery({ includeInactive: includeInactive ? 'true' : '' })}`).then(
      (data) => data.items
    ),

  create: (payload) =>
    apiRequest('/api/suppliers', { method: 'POST', body: payload }).then((data) => data.supplier),

  update: (id, payload) =>
    apiRequest(`/api/suppliers/${id}`, { method: 'PATCH', body: payload }).then((data) => data.supplier),

  remove: (id) => apiRequest(`/api/suppliers/${id}`, { method: 'DELETE' })
};
