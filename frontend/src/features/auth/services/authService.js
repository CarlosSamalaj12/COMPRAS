import { apiRequest } from '../../../services/httpClient.js';

export const authApi = {
  login: (email, password) =>
    apiRequest('/api/auth/login', { method: 'POST', body: { email, password } }),

  me: () => apiRequest('/api/auth/me')
};
