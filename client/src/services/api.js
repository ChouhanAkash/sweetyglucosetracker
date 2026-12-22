import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'sweety_token';

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g., restricted browser contexts)
  }
}

export function clearAuthToken() {
  setAuthToken(null);
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthAttempt) {
      clearAuthToken();
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler();
      }
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
};

export const readingsApi = {
  getAll: (params) => api.get('/readings', { params }),
  getById: (id) => api.get(`/readings/${id}`),
  create: (payload) => api.post('/readings', payload),
  update: (id, payload) => api.put(`/readings/${id}`, payload),
  remove: (id) => api.delete(`/readings/${id}`),
};

export const reportsApi = {
  getDaily: (date) => api.get('/reports/daily', { params: { date } }),
  getMonthToDate: (date) =>
    api.get('/reports/month-to-date', { params: { date } }),
  getPreviousMonth: (date) =>
    api.get('/reports/previous-month', { params: { date } }),
};

export const doctorApi = {
  getPatients: () => api.get('/doctor/patients'),
  getPatientReadings: (patientId, params) =>
    api.get(`/doctor/patients/${patientId}/readings`, { params }),
  getPatientDailyReport: (patientId, date) =>
    api.get(`/doctor/patients/${patientId}/reports/daily`, { params: { date } }),
  getPatientMonthToDateReport: (patientId, date) =>
    api.get(`/doctor/patients/${patientId}/reports/month-to-date`, {
      params: { date },
    }),
  getPatientPreviousMonthReport: (patientId, date) =>
    api.get(`/doctor/patients/${patientId}/reports/previous-month`, {
      params: { date },
    }),
};

export default api;
