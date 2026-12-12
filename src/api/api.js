// src/api/api.js
import axios from "axios";
import { toastEmitter } from "../context/ToastContext";
import { generateIdempotencyKey } from "../utils/idempotency";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true, // Browser automatically sends the httpOnly cookie with every request
});

// ─── Request interceptor — attach role context, Authorization header & Idempotency Key ─────────────
api.interceptors.request.use((config) => {
  const isEmployeePath = window.location.pathname.includes('/employee') && !window.location.pathname.startsWith('/admin');
  config.headers['X-Role-Context'] = isEmployeePath ? 'employee' : 'admin';

  // Attach fallback Authorization Bearer header if token exists in localStorage
  const employeeToken = localStorage.getItem('pm_employee_token');
  const adminToken = localStorage.getItem('pm_admin_token');
  const token = isEmployeePath ? employeeToken : (adminToken || employeeToken);
  if (token && !config.headers['Authorization'] && !config.headers['authorization']) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }

  // Attach X-Idempotency-Key on mutation requests (POST, PUT, PATCH, DELETE)
  const method = (config.method || 'get').toLowerCase();
  const isMutation = ['post', 'put', 'patch', 'delete'].includes(method);

  if (isMutation) {
    const existingKey = config.headers['X-Idempotency-Key'] || config.headers['x-idempotency-key'] || config._idempotencyKey;
    if (existingKey) {
      config.headers['X-Idempotency-Key'] = existingKey;
      config._idempotencyKey = existingKey;
    } else {
      const newKey = generateIdempotencyKey();
      config.headers['X-Idempotency-Key'] = newKey;
      config._idempotencyKey = newKey;
    }
  }

  return config;
});

// ─── Response interceptor — handle 401 Unauthorized & Offline mode ──────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Detect network / offline failures
    const isOffline = !navigator.onLine || error.code === 'ERR_NETWORK' || !error.response;

    if (isOffline) {
      error.isOffline = true;
      console.warn("API request failed (offline / network error):", error.config?.url);
    } else if (error.response && error.response.status === 401) {
      const basename = (import.meta.env.BASE_URL || "").replace(/\/$/, "");
      const isEmployeePath = window.location.pathname.includes('/employees') || window.location.pathname.includes('/employee');
      const lastEmpId = localStorage.getItem('lastEmployeeId');

      if (isEmployeePath) {
        localStorage.removeItem('pm_employee_token');
      } else {
        localStorage.removeItem('pm_admin_token');
      }

      let loginPath = `${basename}/admin/login`;
      if (isEmployeePath && lastEmpId && /^[0-9a-fA-F]{24}$/.test(lastEmpId)) {
        loginPath = `${basename}/employee/${lastEmpId}`;
      }

      const isIntentionalLogout = sessionStorage.getItem('intentional_logout') === 'true';

      if (!isIntentionalLogout && !window.location.pathname.includes('/admin/login') && !window.location.pathname.includes('/employee/')) {
        const isAutoLogout = error.response?.data?.isAutoLoggedOut ||
          error.response?.data?.message?.includes('automatically logged out') ||
          error.response?.data?.message?.includes('shift has ended');
        const notifyMsg = isAutoLogout
          ? (error.response?.data?.message || "Your shift has ended. You have been automatically logged out.")
          : "Session expired. Please log in again.";

        toastEmitter.error(notifyMsg);
        try {
          sessionStorage.setItem('logout_notification', notifyMsg);
        } catch (_) { }
        window.location.href = loginPath;
      }
    }
    return Promise.reject(error);
  },
);

export default api;

