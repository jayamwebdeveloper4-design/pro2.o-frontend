import api from "./api";

export const getTechnologies = async () => {
  const response = await api.get('/technologies');
  return response.data;
};

export const addTechnology = async (technologyData) => {
  const response = await api.post('/technologies', technologyData);
  return response.data;
};

export const updateTechnology = async (id, technologyData) => {
  const response = await api.put(`/technologies/${id}`, technologyData);
  return response.data;
};

export const deleteTechnology = async (id) => {
  const response = await api.delete(`/technologies/${id}`);
  return response.data;
};
