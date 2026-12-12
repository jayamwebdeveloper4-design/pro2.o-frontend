import api from "./api";

export const getCoordinatorTasks = async (params = {}) => {
  const response = await api.get("/coordinator-tasks", { params });
  return response.data;
};

export const createCoordinatorTask = async (taskData) => {
  const response = await api.post("/coordinator-tasks", taskData);
  return response.data;
};

export const updateCoordinatorTask = async (id, taskData) => {
  const response = await api.put(`/coordinator-tasks/${id}`, taskData);
  return response.data;
};

export const deleteCoordinatorTask = async (id) => {
  const response = await api.delete(`/coordinator-tasks/${id}`);
  return response.data;
};

export const getCoordinatorAccess = async () => {
  const response = await api.get("/coordinator-tasks/access");
  return response.data;
};

export const updateCoordinatorAccess = async (accessData) => {
  const response = await api.put("/coordinator-tasks/access", accessData);
  return response.data;
};

export const getCoordinatorDashboard = async (params = {}) => {
  const response = await api.get("/coordinator-tasks/dashboard", { params });
  return response.data;
};

export const getCoordinatorProjects = async () => {
  const response = await api.get("/coordinator-tasks/projects");
  return response.data;
};

