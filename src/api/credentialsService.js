import api from "./api";

// Fetch all credentials (Admin gets all, Employee gets only assigned ones)
export const getCredentials = async (params) => {
  const response = await api.get('/credentials', { params });
  return response.data;
};

// Employee explicit fetch
export const getEmployeeCredentials = async (params) => {
  const response = await api.get('/credentials/employee', { params });
  return response.data;
};

// Create new credential (Admin)
export const createCredential = async (credentialData) => {
  const response = await api.post('/credentials', credentialData);
  return response.data;
};

// Update credential (Admin)
export const updateCredential = async (id, credentialData) => {
  const response = await api.put(`/credentials/${id}`, credentialData);
  return response.data;
};

// Delete credential (Admin)
export const deleteCredential = async (id) => {
  const response = await api.delete(`/credentials/${id}`);
  return response.data;
};

// Bulk delete credentials (Admin)
export const bulkDeleteCredentials = async (ids) => {
  const response = await api.post('/credentials/bulk-delete', { ids });
  return response.data;
};

// Bulk assign employees to credentials (Admin)
export const bulkAssignEmployees = async ({ ids, employeeIds, mode = 'add' }) => {
  const response = await api.post('/credentials/bulk-assign', { ids, employeeIds, mode });
  return response.data;
};

