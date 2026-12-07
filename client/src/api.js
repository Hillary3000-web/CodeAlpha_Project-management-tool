import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// An expired or invalid login: forget it and go back to the sign-in page.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const onAuthPage = window.location.pathname === '/auth';
    if (error.response?.status === 401 && localStorage.getItem('token') && !onAuthPage) {
      localStorage.removeItem('token');
      window.location.assign('/auth');
    }
    return Promise.reject(error);
  },
);

export default api;
