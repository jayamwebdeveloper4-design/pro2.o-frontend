import api from "./api";

// Get all requests (Admin)
export const getAdminRequests = async () => {
  const response = await api.get('/requests/admin/all');
  return response.data;
};

// Dedicated lightweight API to get chat conversations list for Admin Message page
export const getAdminChatConversations = async () => {
  const response = await api.get('/requests/admin/conversations');
  return response.data;
};


// Get employee's own requests
export const getEmployeeRequests = async () => {
  const response = await api.get('/requests/employee/my');
  return response.data;
};

// Create a new request (supports file attachments via FormData)
export const addRequest = async (formData) => {
  const response = await api.post('/requests/create', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Get communications / multi-message chat thread for a request
export const getRequestCommunications = async (id, role, extraParams = {}) => {
  const params = new URLSearchParams();
  if (role) params.append('role', role);
  if (extraParams.employeeId) params.append('employeeId', extraParams.employeeId);
  if (extraParams.employeeName) params.append('employeeName', extraParams.employeeName);
  if (extraParams.requestIds) params.append('requestIds', extraParams.requestIds);
  if (extraParams.limit) params.append('limit', extraParams.limit);
  if (extraParams.before) params.append('before', extraParams.before);
  const qStr = params.toString();
  const response = await api.get(`/requests/${id}/communications${qStr ? `?${qStr}` : ''}`);
  return response.data;
};

// Send a new message / communication into the request thread
export const sendCommunication = async (id, formData) => {
  const response = await api.post(`/requests/${id}/communications`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Delete communication message(s) from a request thread (Admin only)
export const deleteCommunications = async (id, communicationIds, extraData = {}) => {
  const response = await api.delete(`/requests/${id}/communications`, {
    data: { communicationIds, ...extraData }
  });
  return response.data;
};

// Update request status (Open, Replied, Closed)
export const updateRequestStatus = async (id, status) => {
  const response = await api.put(`/requests/${id}/status`, { status });
  return response.data;
};

// Legacy reply API (redirects to sendCommunication pattern if needed)
export const replyRequest = async (id, formData) => {
  const response = await api.post(`/requests/${id}/communications`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Delete a request
export const deleteRequest = async (id) => {
  const response = await api.delete(`/requests/${id}`);
  return response.data;
};
