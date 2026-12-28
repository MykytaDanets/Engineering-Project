import { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import api from '../api/axios';
import { queryClient } from '../queryClient';
import { clearOfflineData } from '../offline/db';

const AuthContext = createContext(null);

function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

function logout() {
  clearSession();
  window.location.replace('/login');//full reload, so nothing of this user stays in memory
}

function storedUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(storedUser);
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const startSession = useCallback(async (path, body) => {
    setIsAuthLoading(true);
    try {
      const { data } = await api.post(path, body);
      //after an expired session unsynced changes are kept, but only for the same user
      if (localStorage.getItem('lastUserId') !== data.user.id) await clearOfflineData();
      localStorage.setItem('lastUserId', data.user.id);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setSessionExpired(false);
      setUser(data.user);
    } finally {
      setIsAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'user' && !e.newValue) setUser(null);
    };
    const handleExpired = () => {
      const expired = storedUser();
      if (expired) localStorage.setItem('lastUserId', expired.id);
      clearSession();
      setSessionExpired(true);
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('session-expired', handleExpired);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('session-expired', handleExpired);
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthLoading,
      sessionExpired,
      login: (email, password) => startSession('/auth/login', { email, password }),
      register: (name, email, password) => startSession('/auth/register', { name, email, password }),
      logout,
    }),
    [user, isAuthLoading, sessionExpired, startSession]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
