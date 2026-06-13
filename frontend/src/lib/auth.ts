const AUTH_KEY = 'support_auth';

export interface AuthData {
  token: string;
  role: string;
  identity: string;
  name: string;
}

export const saveAuth = (data: AuthData) => {
  localStorage.setItem(AUTH_KEY, JSON.stringify(data));
};

export const getAuth = (): Partial<AuthData> => {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY) || '{}');
  } catch {
    return {};
  }
};

export const getToken = (): string => {
  return getAuth().token || '';
};

export const getRole = (): string => {
  return getAuth().role || '';
};

export const getName = (): string => {
  return getAuth().name || '';
};

export const getIdentity = (): string => {
  return getAuth().identity || '';
};

export const isLoggedIn = (): boolean => {
  return !!getAuth().token;
};

export const logout = () => {
  localStorage.removeItem(AUTH_KEY);
  window.location.href = '/login';
};
