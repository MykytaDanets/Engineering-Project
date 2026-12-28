import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { connectSocket, disconnectSocket } from '../api/socket';
import { pantryChanged } from '../queryClient';
import { syncShopping } from '../offline/shopping';

export default function RealtimeManager() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const socket = connectSocket();
    const pullShopping = () => syncShopping(userId).catch(() => {});

    socket.on('changed', ({ type }) => {
      if (type === 'shopping') pullShopping();
      else if (type === 'pantry') pantryChanged();
      else qc.invalidateQueries({ queryKey: [type] });
    });
    socket.on('household', () => {
      qc.invalidateQueries();
      pullShopping();
    });
    socket.io.on('reconnect', () => {
      pantryChanged();
      qc.invalidateQueries({ queryKey: ['planner'] });
      pullShopping();
    });

    return disconnectSocket;
  }, [userId, qc]);

  return null;
}
