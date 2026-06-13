import axios from 'axios';
import { getToken } from '../lib/auth';

const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

export const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests if available
apiClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 errors by redirecting to login
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('support_auth');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Session API
export const sessionAPI = {
  createSession: async (issueDesc?: string, agentId?: string) => {
    const response = await apiClient.post('/sessions', { issueDesc, agentId });
    return response.data;
  },

  getSessionSummary: async (sessionId: string) => {
    const response = await apiClient.get(`/sessions/${sessionId}/summary`);
    return response.data;
  },

  endSession: async (sessionId: string) => {
    // Token is added automatically by axios interceptor — do NOT pass manually
    const response = await apiClient.post(`/sessions/${sessionId}/end`, {});
    return response.data;
  },

  getAllSessions: async (includeEnded: boolean = true) => {
    const response = await apiClient.get(`/sessions?includeEnded=${includeEnded}`);
    return response.data;
  },
};

// Token API
export const tokenAPI = {
  getCustomerToken: async (inviteToken: string, participantName: string) => {
    const response = await apiClient.post('/tokens/customer', {
      inviteToken,
      participantName,
    });
    return response.data;
  },

  getAgentToken: async (sessionToken: string, participantName: string) => {
    const response = await apiClient.post('/tokens/agent', {
      sessionToken,
      participantName,
    });
    return response.data;
  },
};

// Chat API
export const chatAPI = {
  sendMessage: async (sessionId: string, sender: string, senderName: string, text: string) => {
    const response = await apiClient.post(`/chat/${sessionId}`, {
      sender,
      senderName,
      text,
    });
    return response.data;
  },

  getMessages: async (sessionId: string) => {
    const response = await apiClient.get(`/chat/${sessionId}`);
    return response.data;
  },
};

// Recording API
export const recordingAPI = {
  startRecording: async (sessionId: string, token: string) => {
    const response = await apiClient.post(
      `/recording/${sessionId}/start`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  stopRecording: async (sessionId: string, token: string) => {
    const response = await apiClient.post(
      `/recording/${sessionId}/stop`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  },

  getRecordingStatus: async (sessionId: string) => {
    const response = await apiClient.get(`/recording/${sessionId}/status`);
    return response.data;
  },
};

// Admin API
export const adminAPI = {
  getSessions: async () => {
    const response = await apiClient.get('/admin/sessions');
    return response.data;
  },

  endSession: async (sessionId: string) => {
    const response = await apiClient.post(`/admin/sessions/${sessionId}/end`);
    return response.data;
  },

  getStats: async () => {
    const response = await apiClient.get('/admin/stats');
    return response.data;
  },
};
