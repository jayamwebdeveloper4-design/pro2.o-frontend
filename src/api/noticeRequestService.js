import api from './api';

export const createNoticeRequest = async (data) => {
  const response = await api.post('/notice-requests/create', data);
  return response.data;
};

export const getEmployeeNoticeRequests = async () => {
  const response = await api.get('/notice-requests/my-requests');
  return response.data;
};

export const withdrawNoticeRequest = async (id) => {
  const response = await api.put(`/notice-requests/${id}/withdraw`);
  return response.data;
};

export const getAllNoticeRequests = async (params = {}) => {
  const response = await api.get('/notice-requests/all', { params });
  return response.data;
};

export const reviewNoticeRequest = async (id, data) => {
  const response = await api.put(`/notice-requests/${id}/review`, data);
  return response.data;
};

export const modifyNoticeRequest = async (id, data) => {
  const response = await api.put(`/notice-requests/${id}/modify`, data);
  return response.data;
};

export const cancelNoticeRequest = async (id, data) => {
  const response = await api.put(`/notice-requests/${id}/cancel`, data);
  return response.data;
};

export const completeNoticeRequest = async (id, data = {}) => {
  const response = await api.put(`/notice-requests/${id}/complete`, data);
  return response.data;
};

export const requestNoticeWithdrawal = async (id, data) => {
  const response = await api.post(`/notice-requests/${id}/request-withdrawal`, data);
  return response.data;
};

export const reviewNoticeWithdrawal = async (id, data) => {
  const response = await api.put(`/notice-requests/${id}/review-withdrawal`, data);
  return response.data;
};

export const getNoticeStats = async () => {
  const response = await api.get('/notice-requests/stats');
  return response.data;
};
