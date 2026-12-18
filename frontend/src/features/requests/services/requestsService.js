import { apiRequest, buildQuery } from '../../../services/httpClient.js';

export const requestsApi = {
  list: (params) => apiRequest(`/api/requests${buildQuery(params)}`),

  getArchiveConfig: () => apiRequest('/api/requests/archive-config').then((data) => data.config),

  updateArchiveConfig: (archivedStatuses) =>
    apiRequest('/api/requests/archive-config', { method: 'PUT', body: { archivedStatuses } }).then((data) => data.config),

  assignees: (areaId) =>
    apiRequest(`/api/requests/assignees${buildQuery({ areaId })}`).then((data) => data.items),

  create: (formData) =>
    apiRequest('/api/requests', { method: 'POST', body: formData, isForm: true }).then((data) => data.request),

  updateStatus: (id, status, options = '') => {
    const body =
      typeof options === 'string'
        ? { status, note: options }
        : {
            status,
            note: options?.note ?? '',
            ...(Array.isArray(options?.deliveredItemIds)
              ? { deliveredItemIds: options.deliveredItemIds }
              : {})
          };
    return apiRequest(`/api/requests/${id}/status`, { method: 'PATCH', body }).then((data) => data.request);
  },

  updateDelivery: (id, { deliveredItemIds, autoComplete = false, note = '' }) =>
    apiRequest(`/api/requests/${id}/delivery`, {
      method: 'PATCH',
      body: { deliveredItemIds, autoComplete, note }
    }).then((data) => data.request),

  history: (id) => apiRequest(`/api/requests/${id}/history`).then((data) => data.items)
};
