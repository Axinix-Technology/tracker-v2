/**
 * Centralized API Client & Network Transport
 * Implements correlation ID tracking (X-Request-ID), payload sanitization,
 * JWT/Token authorization, and Populate API endpoints.
 */

import { generateCorrelationId } from '../utils/formatters';

const STORAGE_TOKEN_KEY = 'axinix_admin_token';
const STORAGE_USER_KEY = 'axinix_admin_user';

export function getAdminToken() {
  try {
    return sessionStorage.getItem(STORAGE_TOKEN_KEY);
  } catch (e) {
    return null;
  }
}

export function setAdminSession(token, user) {
  try {
    if (token) {
      sessionStorage.setItem(STORAGE_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(STORAGE_TOKEN_KEY);
    }
    if (user) {
      sessionStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
    } else {
      sessionStorage.removeItem(STORAGE_USER_KEY);
    }
  } catch (e) {
    console.warn('Storage unavailable for admin session:', e);
  }
}

export function getAdminUser() {
  try {
    const raw = sessionStorage.getItem(STORAGE_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function clearAdminSession() {
  try {
    sessionStorage.removeItem(STORAGE_TOKEN_KEY);
    sessionStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem('axinix_api_audit_log');
  } catch (e) {
    // ignore
  }
}

export function recordAuditLog() {
  // Audit logging is enforced server-side; avoid storing API payloads in browser storage.
}

export function sanitizePayload(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const sanitized = { ...payload };
  const sensitiveKeys = ['password', 'token', 'secret', 'creditCard', 'cvv', 'auth'];
  for (const key of Object.keys(sanitized)) {
    if (sensitiveKeys.some(s => key.toLowerCase().includes(s))) {
      sanitized[key] = '***REDACTED***';
    }
  }
  return sanitized;
}

const API_BASE = (import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
const DEFAULT_TENANT_SLUG = (import.meta.env.VITE_UNIO_TENANT_SLUG || 'axinix').trim();

async function request(endpoint, options = {}) {
  const requestId = generateCorrelationId();
  const token = getAdminToken();

  const headers = {
    'Content-Type': 'application/json',
    'x-request-id': requestId,
    'x-tenant-slug': DEFAULT_TENANT_SLUG,
    ...(options.headers || {}),
  };

  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    const contentType = res.headers.get('content-type') || '';
    let responseData = null;
    if (contentType.includes('application/json')) {
      responseData = await res.json();
    } else {
      responseData = await res.text();
    }

    recordAuditLog({
      action: options.method || 'GET',
      endpoint,
      requestId,
      payload: options.body ? JSON.parse(options.body) : null,
      status: res.status,
    });

    if (!res.ok) {
      const errorMsg =
        (responseData && (responseData.error || responseData.message || responseData.detail)) ||
        `Request failed with status ${res.status}`;
      const err = new Error(errorMsg);
      err.status = res.status;
      err.data = responseData;
      throw err;
    }

    return { data: responseData, success: true, requestId, status: res.status };
  } catch (error) {
    recordAuditLog({
      action: options.method || 'GET',
      endpoint,
      requestId,
      payload: options.body ? JSON.parse(options.body) : null,
      status: error.status || 500,
    });
    throw error;
  }
}

export const apiClient = {
  get(endpoint, params = {}) {
    const { signal, headers, ...queryParams } = params || {};
    let url = endpoint;
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null) {
        query.append(k, typeof v === 'object' ? JSON.stringify(v) : v);
      }
    }
    const qStr = query.toString();
    if (qStr) url += (url.includes('?') ? '&' : '?') + qStr;

    return request(url, { method: 'GET', signal, headers });
  },

  post(endpoint, payload = {}) {
    return request(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  put(endpoint, payload = {}) {
    return request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  delete(endpoint) {
    return request(endpoint, { method: 'DELETE' });
  },

  // Auth helper
  async login(username, password) {
    const res = await request('/api/auth/login/', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    const payload = res.data;
    const token = payload.accessToken || payload.token || payload.data?.token || payload.data?.accessToken;
    const user = payload.data?.user || payload.user;

    if (token) {
      setAdminSession(token, user);
    }

    return { token, user, success: true };
  },

  async logout() {
    try {
      if (getAdminToken()) {
        await request('/api/auth/logout/', { method: 'POST' });
      }
    } catch {
      // Proceed with local session cleanup even if backend logout fails
    } finally {
      clearAdminSession();
    }
    return { success: true };
  },

  async changePassword(oldPassword, newPassword) {
    return request('/api/auth/change-password/', {
      method: 'POST',
      body: JSON.stringify({ oldPassword, newPassword }),
    });
  },

  // Populate helper methods
  populateRead(model, options = {}) {
    return apiClient.get(`/api/populate/read/${model}`, options);
  },

  populateCreate(model, data) {
    return apiClient.post(`/api/populate/create/${model}`, data);
  },

  populateUpdate(model, id, data) {
    return apiClient.post(`/api/populate/update/${model}/${id}`, data);
  },

  populateDelete(model, id) {
    return apiClient.post(`/api/populate/delete/${model}/${id}`);
  },
};
