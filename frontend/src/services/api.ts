/**
 * Centralized API Service for PulseDev MERN Stack
 * Features automatic Bearer JWT header injection, credentialed cookies, and standardized error extraction.
 */

const getAuthToken = (): string | null => {
  return localStorage.getItem('pulsedev_jwt_token');
};

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '');

const request = async <T = any>(endpoint: string, options: RequestInit = {}): Promise<T> => {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  const apiPath = endpoint.replace(/^\/api(?=\/|$)/, '') || '/';
  const requestUrl = `${API_BASE_URL}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(requestUrl, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await response.json().catch(() => ({ success: false, message: 'Invalid server JSON response' }));

  if (!response.ok) {
    throw new Error(data.message || `HTTP Error ${response.status}: ${response.statusText}`);
  }

  return data as T;
};

export const api = {
  // Auth & Users
  auth: {
    getPersonas: () => request('/api/users/personas'),

    login: (email: string, password: string) =>
      request('/api/users/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),

    changePassword: (currentPassword: string, newPassword: string) =>
      request('/api/users/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),

    register: (userData: {
      name: string;
      email: string;
      password: string;
      role?: string;
      department?: string;
      title?: string;
    }) =>
      request('/api/users/register', {
        method: 'POST',
        body: JSON.stringify(userData),
      }),

    logout: () =>
      request('/api/users/logout', {
        method: 'POST',
      }),

    getProfile: () => request('/api/users/profile'),

    getUsers: () => request('/api/users'),

    getTeamMembers: () => request('/api/team-members'),

    getTeamMemberProfile: (userId: string) => request(`/api/users/${userId}`),

    updateProfile: (
      userId: string,
      updates: Partial<{ name: string; title: string; department: string; status: string }>
    ) =>
      request(`/api/users/${userId}/profile`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      }),

    updateUserRole: (userId: string, role: string) =>
      request(`/api/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),

    getAuditLogs: () => request('/api/users/audit-logs'),

    inspectToken: (token?: string) =>
      request('/api/users/token-inspect', {
        method: 'POST',
        body: JSON.stringify({ token }),
      }),
  },

  // Projects & Kanban Tasks
  projects: {
    getAll: () => request('/api/projects'),

    create: (data: { title: string; key: string; description: string; category?: string; tags?: string[] }) =>
      request('/api/projects', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    getTasks: (projectId: string) => request(`/api/projects/${projectId}/tasks`),

    getAnalytics: () => request('/api/projects/analytics'),
  },

  tasks: {
    create: (data: {
      projectId: string;
      title: string;
      description?: string;
      column?: string;
      priority?: string;
      assigneeId?: string;
      estimateHours?: number;
      tags?: string[];
    }) =>
      request('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (
      id: string,
      updates: Partial<{
        column: 'backlog' | 'in_progress' | 'in_review' | 'completed';
        priority: 'low' | 'medium' | 'high' | 'critical';
        title: string;
        description: string;
        estimateHours: number;
        tags: string[];
        assigneeId: string;
      }> & { overrideQa?: boolean }
    ) =>
      request(`/api/tasks/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      }),

    reject: (id: string, reason: string, category?: string) =>
      request(`/api/tasks/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason, category }),
      }),

    approve: (id: string) =>
      request(`/api/tasks/${id}/approve`, {
        method: 'POST',
      }),

    delete: (id: string) =>
      request(`/api/tasks/${id}`, {
        method: 'DELETE',
      }),

    addComment: (id: string, text: string) =>
      request(`/api/tasks/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),
  },

  // Live Database Inspector
  database: {
    query: (collection: string, operation: string, filter: any = {}, pipeline: any[] = []) =>
      request('/api/database/query', {
        method: 'POST',
        body: JSON.stringify({ collection, operation, filter, pipeline }),
      }),

    getStats: () => request('/api/database/stats'),

    seed: () =>
      request('/api/database/seed', {
        method: 'POST',
      }),
  },

  // Gemini AI Intelligence (Thinking Mode)
  ai: {
    deepAudit: (topic: string, prompt?: string, codeSnippet?: string) =>
      request('/api/ai/audit', {
        method: 'POST',
        body: JSON.stringify({ topic, prompt, codeSnippet }),
      }),

    generateSprint: (projectTitle: string, projectDescription: string) =>
      request('/api/ai/generate-sprint', {
        method: 'POST',
        body: JSON.stringify({ projectTitle, projectDescription }),
      }),

    interviewQA: (category: string) =>
      request('/api/ai/interview-qa', {
        method: 'POST',
        body: JSON.stringify({ category }),
      }),
  },

  // Real-time System Metrics
  system: {
    getHealth: () => request('/api/system/health'),
    getMetrics: () => request('/api/system/metrics'),
  },

  // Team Notifications
  notifications: {
    getAll: () => request('/api/notifications'),
    markRead: (id: string) =>
      request(`/api/notifications/${id}/read`, {
        method: 'PUT',
      }),
    markAllRead: () =>
      request('/api/notifications/read-all', {
        method: 'PUT',
      }),
  },

  // Engineer Team Chat & Copilot Messages
  messages: {
    getAll: () => request('/api/messages'),
    ask: (text: string, channel = 'engineering-sync') =>
      request('/api/messages/ask', {
        method: 'POST',
        body: JSON.stringify({ text, channel }),
      }),
    send: (
      text: string,
      channel = 'engineering-sync',
      attachments: any[] = [],
      replyTo?: { messageId: string; userName: string; text: string }
    ) =>
      request('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ text, channel, attachments, replyTo }),
      }),
    update: (id: string, text: string) =>
      request(`/api/messages/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ text }),
      }),
    delete: (id: string) =>
      request(`/api/messages/${id}`, {
        method: 'DELETE',
      }),
  },
};

export default api;
