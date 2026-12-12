import api from "./api";


export const getDesignations = async () => {
  const response = await api.get('/designations');
  return response.data;
};

export const addDesignation = async (designationData) => {
  const response = await api.post('/designations', designationData);
  return response.data;
};

export const updateDesignation = async (id, designationData) => {
  const response = await api.put(`/designations/${id}`, designationData);
  return response.data;
};

export const deleteDesignation = async (id) => {
  const response = await api.delete(`/designations/${id}`);
  return response.data;
};