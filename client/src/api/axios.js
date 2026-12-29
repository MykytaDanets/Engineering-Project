import axios from 'axios';
import { isUnreachable, setReachable } from './connection';
import { socketId } from './socket';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (socketId()) config.headers['X-Socket-Id'] = socketId();
  return config;
});

//an old request can fail after a new login, so the token has to be the current one
function isSessionExpired(err) {
  const token = localStorage.getItem('token');
  return err.response?.status === 401 && Boolean(token) && err.config?.headers?.Authorization === `Bearer ${token}`;
}

api.interceptors.response.use(
  (res) => {
    setReachable(true);
    return res;
  },
  (err) => {
    if (err.code !== 'ERR_CANCELED') setReachable(!isUnreachable(err));
    if (isSessionExpired(err)) window.dispatchEvent(new Event('session-expired'));
    return Promise.reject(err);
  },
);

export default api;
