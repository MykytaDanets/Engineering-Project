import { useAuth } from './useAuth';
import { clearOfflineData } from '../offline/db';

export function useSignOut() {
  const { logout } = useAuth();

  return async () => {
    await clearOfflineData();
    logout();
  };
}
