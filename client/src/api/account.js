import api from './axios';

export const exportMyData = () => api.get('/auth/me/export').then((r) => r.data);
export const deleteAccount = (password) => api.delete('/auth/me', { data: { password } }).then((r) => r.data);

const post = (path) => (body) => api.post(`/auth/${path}`, body).then((r) => r.data);

export const forgotPassword = (email) => post('forgot-password')({ email });
export const resetPassword = (token, password) => post('reset-password')({ token, password });
export const changePassword = (currentPassword, newPassword) => post('change-password')({ currentPassword, newPassword });
export const verifyEmail = (token) => post('verify-email')({ token });
export const resendVerification = () => post('resend-verification')();
