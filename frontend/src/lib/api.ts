import { getToken } from './auth';

export const authFetch = async (url: string, options: RequestInit = {}) => {
  const token = getToken();
  
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (res.status === 401) {
    localStorage.removeItem('support_auth');
    window.location.href = '/login';
    throw new Error('Session expired');
  }

  return res;
};
