import api from "./api";

export const getOtherTasks = async (params = {}) => {
  const response = await api.get("/other-tasks", { params });
  return response.data;
};

export const createOtherTask = async (taskData) => {
  const response = await api.post("/other-tasks", taskData);
  return response.data;
};

export const updateOtherTask = async (id, taskData) => {
  const response = await api.put(`/other-tasks/${id}`, taskData);
  return response.data;
};

export const deleteOtherTask = async (id) => {
  const response = await api.delete(`/other-tasks/${id}`);
  return response.data;
};

export const uploadOtherTaskAttachment = async (file) => {
  const formData = new FormData();
  formData.append("file", file);
  const response = await api.post("/other-tasks/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
};
