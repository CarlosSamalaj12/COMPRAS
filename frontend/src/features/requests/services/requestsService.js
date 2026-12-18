import { apiRequest, buildQuery } from '../../../services/httpClient.js';

export const requestsApi = {
  list: (params) => apiRequest(`/api/requests${buildQuery(params)}`),

  getArchiveConfig: () => apiRequest('/api/requests/archive-config').then((data) => data.config),

  updateArchiveConfig: (archivedStatuses) =>
    apiRequest('/api/requests/archive-config', { method: 'PUT', body: { archivedStatuses } }).then((data) => data.config),

  todaySummary: () => apiRequest('/api/requests/today-summary'),

  getReminderConfig: () => apiRequest('/api/requests/reminder-config').then((data) => data.config),

  updateReminderConfig: ({ enabled, time }) =>
    apiRequest('/api/requests/reminder-config', { method: 'PUT', body: { enabled, time } }).then((data) => data.config),

  testReminder: () => apiRequest('/api/requests/reminder-test', { method: 'POST' }),

  updateSupplier: (id, payload) =>
    apiRequest(`/api/requests/${id}/supplier`, { method: 'PATCH', body: payload }),

  approvers: () => apiRequest('/api/requests/approvers').then((data) => data.items),

  requestApproval: (id, { targetApproverId = null, note = '' } = {}) =>
    apiRequest(`/api/requests/${id}/approval/request`, {
      method: 'POST',
      body: { targetApproverId, note }
    }).then((data) => data.request),

  cancelApproval: (id) =>
    apiRequest(`/api/requests/${id}/approval/request`, {
      method: 'DELETE'
    }).then((data) => data.request),

  decideApproval: (id, { decision, note = '' }) =>
    apiRequest(`/api/requests/${id}/approval/decide`, {
      method: 'POST',
      body: { decision, note }
    }),

  confirmReceipt: (id, { status, note = '' }) =>
    apiRequest(`/api/requests/${id}/receipt`, {
      method: 'POST',
      body: { status, note }
    }).then((data) => data.request),

  nudge: (id, { note = '' } = {}) =>
    apiRequest(`/api/requests/${id}/nudge`, {
      method: 'POST',
      body: { note }
    }).then((data) => data.request),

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
