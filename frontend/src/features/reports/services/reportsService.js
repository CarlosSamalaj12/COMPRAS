import { API_ORIGIN, ApiError, apiRequest, buildQuery, getAccessToken } from '../../../services/httpClient.js';

function filenameFromDisposition(disposition, fallback) {
  if (!disposition) return fallback;
  const match = disposition.match(/filename="?([^";]+)"?/i);
  return match?.[1] || fallback;
}

export const reportsApi = {
  summary: (filters = {}) => apiRequest(`/api/reports/summary${buildQuery(filters)}`),
  departments: (filters = {}) => apiRequest(`/api/reports/departments${buildQuery(filters)}`),
  activity: (params = {}) => apiRequest(`/api/reports/activity${buildQuery(params)}`),

  async downloadDepartmentExport(format, filters = {}) {
    const ext = format === 'excel' ? 'xlsx' : 'pdf';
    const token = getAccessToken();
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(
      `${API_ORIGIN}/api/reports/departments/export/${format}${buildQuery(filters)}`,
      { method: 'GET', headers }
    );

    if (!response.ok) {
      let message = 'No se pudo generar el archivo de exportación.';
      try {
        const json = await response.json();
        message = json?.error?.message || message;
      } catch {
        // Sin JSON de error.
      }
      throw new ApiError(response.status, 'EXPORT_FAILED', message);
    }

    const blob = await response.blob();
    const fallbackName = `informe-departamentos.${ext}`;
    const filename = filenameFromDisposition(response.headers.get('content-disposition'), fallbackName);

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { filename };
  }
};
