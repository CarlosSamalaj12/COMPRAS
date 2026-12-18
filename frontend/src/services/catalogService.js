import { apiRequest, buildQuery } from './httpClient.js';

/** Catálogo de áreas de uso. Lo usan Admin, Solicitudes y Reportería. */
export const catalogApi = {
  areas: ({ includeInactive = false } = {}) =>
    apiRequest(`/api/areas${buildQuery({ includeInactive: includeInactive ? 'true' : undefined })}`).then(
      (data) => data.items
    ),

  createArea: (payload) => apiRequest('/api/areas', { method: 'POST', body: payload }).then((data) => data.area),

  updateArea: (id, payload) =>
    apiRequest(`/api/areas/${id}`, { method: 'PATCH', body: payload }).then((data) => data.area),

  removeArea: (id) => apiRequest(`/api/areas/${id}`, { method: 'DELETE' })
};
