import api from './api';

// ─── Auth ──────────────────────────────────────────────────────────────────────

export const sendAdminOtp = async ({ email }) => {
  const response = await api.post('/admin/send-otp', { email });
  return response.data;
};

export const loginAdmin = async ({ email, otp }) => {
  const response = await api.post('/admin/login', { email, otp });
  return response.data;
};

export const logoutAdmin = async () => {
  try {
    // Server clears the httpOnly cookie
    await api.post('/admin/logout');
  } finally {
    localStorage.removeItem('pm_admin_token');
  }
};

export const getAdminMe = async () => {
  const response = await api.get('/admin/me');
  return response.data;
};

// ─── Profile ───────────────────────────────────────────────────────────────────

export const updateAdminProfile = async ({ name, email, autoBackupEmailEnabled }) => {
  const response = await api.put('/admin/profile', { name, email, autoBackupEmailEnabled });
  return response.data;
};

export const triggerTestBackup = async () => {
  const response = await api.post('/admin/trigger-backup');
  return response.data;
};

export const changeAdminPassword = async ({ oldPassword, newPassword, confirmPassword }) => {
  const response = await api.put('/admin/change-password', { oldPassword, newPassword, confirmPassword });
  return response.data;
};

export const changeAdminEmails = async ({ emails }) => {
  const response = await api.put('/admin/change-emails', { emails });
  return response.data;
};

export const getAdminDashboard = async () => {
  const response = await api.get('/admin/dashboard');
  return response.data;
};

export const getAdminDashboardCompletedProjects = async () => {
  const response = await api.get('/admin/dashboard/completed');
  return response.data;
};

export const getAdminBadgeCounts = async () => {
  const response = await api.get('/admin/badge-counts');
  return response.data;
};
