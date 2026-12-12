import api from "./api";

export const getAllowedIPs = async (params = {}) => {
  const response = await api.get("/allowed-ips", { params });
  return response.data;
};

export const createAllowedIP = async (data) => {
  const response = await api.post("/allowed-ips", data);
  return response.data;
};

export const updateAllowedIP = async (id, data) => {
  const response = await api.put(`/allowed-ips/${id}`, data);
  return response.data;
};

export const deleteAllowedIP = async (id) => {
  const response = await api.delete(`/allowed-ips/${id}`);
  return response.data;
};

export const approvePendingIP = async (id, data = {}) => {
  const response = await api.put(`/allowed-ips/${id}/approve`, data);
  return response.data;
};

export const rejectPendingIP = async (id) => {
  const response = await api.put(`/allowed-ips/${id}/reject`);
  return response.data;
};

export const verifyIpToken = async (token, action = null) => {
  const params = { token };
  if (action) params.action = action;
  const response = await api.get("/allowed-ips/verify-token", { params });
  return response.data;
};

export const checkClientIpStatus = async () => {
  const response = await api.get("/allowed-ips/check-status");
  return response.data;
};

