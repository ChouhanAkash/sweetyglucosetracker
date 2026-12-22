import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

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
