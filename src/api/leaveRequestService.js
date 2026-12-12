import api from "./api";

export const getLeaveRequests = async () => {
  const response = await api.get('/leaveRequest/all');
  return response.data;
};

export const getEmployeeLeaveRequests = async () => {
  const response = await api.get('/leaveRequest/employee');
  return response.data;
};

export const addLeaveRequest = async (leaveRequestData) => {
  const response = await api.post('/leaveRequest/create', leaveRequestData);
  return response.data;
};

export const updateLeaveRequest = async (id, leaveRequestData) => {
  const response = await api.put(`/leaveRequest/${id}`, leaveRequestData);
  return response.data;
};

export const updateEmployeeLeaveRequest = async (id, leaveRequestData) => {
  const response = await api.put(`/leaveRequest/employee/${id}`, leaveRequestData);
  return response.data;
};

export const deleteLeaveRequest = async (id) => {
  const response = await api.delete(`/leaveRequest/${id}`);
  return response.data;
};
