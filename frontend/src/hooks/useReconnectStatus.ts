import { useState, useEffect } from 'react';

export const useReconnectStatus = () => {
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);

  useEffect(() => {
    const handleOnline = () => {
      setIsReconnecting(false);
      setReconnectAttempts(0);
    };

    const handleOffline = () => {
      setIsReconnecting(true);
      setReconnectAttempts((prev) => prev + 1);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return {
    isReconnecting,
    reconnectAttempts,
  };
};
