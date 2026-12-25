import api from './axios';

export const exportMyData = () => api.get('/auth/me/export').then((r) => r.data);
export const deleteAccount = (password) => api.delete('/auth/me', { data: { password } }).then((r) => r.data);
