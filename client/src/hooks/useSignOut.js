import { useAuth } from '../context/AuthContext';
import { clearOfflineData } from '../offline/db';

export function useSignOut() {
  const { logout } = useAuth();

  return async () => {
    await clearOfflineData();
    logout();
  };
}
