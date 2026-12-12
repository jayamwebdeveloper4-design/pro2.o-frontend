import api from './api';

export const loginEmployee = async (credentials) => {
  const response = await api.post('/employee/login', credentials);
  return response.data;
};

export const logoutEmployee = async (data = {}) => {
  localStorage.removeItem('pm_employee_token');
  await api.post('/employee/logout', data);
};

export const getEmployeeMe = async () => {
  const response = await api.get('/employee/me');
  return response.data;
};


export const getEmployees = async (params = {}) => {
  const response = await api.get('/employee', { params });
  return response.data;
};

export const getEmployeeById = async (id, params = {}) => {
  const query = typeof params === 'string' ? { date: params } : params;
  const response = await api.get(`/employee/${id}`, { params: query });
  return response.data;
};

export const getEmployeeAttendance = async (id, params = {}) => {
  const response = await api.get(`/employee/${id}/attendance`, { params });
  return response.data;
};

export const getPublicEmployeeById = async (id) => {
  const response = await api.get(`/employee/public/${id}`);
  return response.data;
};

export const syncOfflineAttendance = async ({ employeeId, logs }) => {
  const response = await api.post('/employee/sync-attendance', { employeeId, logs });
  return response.data;
};


export const createEmployee = async (formData) => {
  const response = await api.post('/employee', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const updateEmployee = async (id, formData) => {
  const response = await api.put(`/employee/${id}`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const updateEmployeePriorities = async (id, projectPriorities, meta = {}) => {
  const response = await api.put(`/employee/${id}/project-priorities`, {
    projectPriorities,
    ...meta
  });
  return response.data;
};

export const toggleEmployeeReplyAccess = async (id, replyAccess) => {
  const response = await api.patch(`/employee/${id}/reply-access`, { replyAccess });
  return response.data;
};

export const updateEmployeeStatus = async (id, status, relievedDate = null) => {
  const payload = { status };
  if (relievedDate !== null && relievedDate !== undefined) {
    payload.relievedDate = relievedDate;
  }
  const response = await api.patch(`/employee/${id}/status`, payload);
  return response.data;
};

export const deleteEmployee = async (id) => {
  const response = await api.delete(`/employee/${id}`);
  return response.data;
};

export const createTimeSheet = async (formData) => {
  const response = await api.post('/employee/timesheet', formData);
  return response.data;
};

export const updateTimeSheet = async (id, formData) => {
  const response = await api.put(`/employee/timesheet/${id}`, formData);
  return response.data;
};

export const getTimeSheets = async (date) => {
  const response = await api.get('/employee/timesheet', { params: date ? { date } : {} });
  return response.data;
};

export const deleteTimeSheet = async (id) => {
  const response = await api.delete(`/employee/timesheet/${id}`);
  return response.data;
};

export const getEmployeeTimesheetProjects = async (id) => {
  const response = await api.get(`/employee/${id}/timesheet-projects`);
  return response.data;
};

export const sendTimeIntimation = async (data) => {
  const response = await api.post('/employee/time-intimation', data);
  return response.data;
};

export const getTimeIntimations = async () => {
  const response = await api.get('/employee/time-intimations');
  return response.data;
};

export const markTimeIntimationRead = async (id) => {
  const response = await api.patch(`/employee/time-intimations/${id}/read`);
  return response.data;
};

export const deleteTimeIntimation = async (id) => {
  const response = await api.delete(`/employee/time-intimations/${id}`);
  return response.data;
};

