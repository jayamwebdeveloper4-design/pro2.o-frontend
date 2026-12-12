import api from "./api";

export const getAdminTodos = async (date) => {
  const response = await api.get("/admin-todo", {
    params: date ? { date } : {},
  });
  return response.data;
};

export const createAdminTodo = async (todoData) => {
  const response = await api.post("/admin-todo", todoData);
  return response.data;
};

export const updateAdminTodo = async (id, todoData) => {
  const response = await api.put(`/admin-todo/${id}`, todoData);
  return response.data;
};

export const toggleAdminTodoStatus = async (id, status) => {
  const response = await api.patch(`/admin-todo/${id}/status`, { status });
  return response.data;
};

export const postponeAdminTodo = async (id, newDate) => {
  const response = await api.patch(`/admin-todo/${id}/postpone`, { newDate });
  return response.data;
};

export const deleteAdminTodo = async (id) => {
  const response = await api.delete(`/admin-todo/${id}`);
  return response.data;
};
