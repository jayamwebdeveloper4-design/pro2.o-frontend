import api from "./api";

export const getSubadmins = async () => {
  const response = await api.get('/admin/subadmins');
  return response.data;
};

export const addSubadmin = async (subadminData) => {
  const response = await api.post('/admin/subadmins', subadminData);
  return response.data;
};

export const updateSubadmin = async (id, subadminData) => {
  const response = await api.put(`/admin/subadmins/${id}`, subadminData);
  return response.data;
};

export const deleteSubadmin = async (id) => {
  const response = await api.delete(`/admin/subadmins/${id}`);
  return response.data;
};
