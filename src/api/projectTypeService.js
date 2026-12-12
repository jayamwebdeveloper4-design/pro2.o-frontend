import api from "./api";

export const getProjectTypes = async () => {
  const response = await api.get('/projectTypes');
  return response.data;
};

export const addProjectType = async (projectTypeData) => {
  const response = await api.post('/projectTypes', projectTypeData);
  return response.data;
};

export const updateProjectType = async (id, projectTypeData) => {
  const response = await api.put(`/projectTypes/${id}`, projectTypeData);
  return response.data;
};

export const deleteProjectType = async (id) => {
  const response = await api.delete(`/projectTypes/${id}`);
  return response.data;
};