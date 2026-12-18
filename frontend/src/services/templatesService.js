import { apiRequest, buildQuery } from './httpClient.js';

export const templatesApi = {
  list: ({ areaId = '' } = {}) =>
    apiRequest(`/api/templates${buildQuery({ areaId })}`).then((data) => data.items),

  create: (payload) =>
    apiRequest('/api/templates', { method: 'POST', body: payload }).then((data) => data.template),

  update: (id, payload) =>
    apiRequest(`/api/templates/${id}`, { method: 'PATCH', body: payload }).then((data) => data.template),

  remove: (id) => apiRequest(`/api/templates/${id}`, { method: 'DELETE' })
};
