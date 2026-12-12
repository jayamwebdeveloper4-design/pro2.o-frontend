import api from "./api";

// Create Task Submission (Employee)
export const createTaskSubmission = async (submissionData) => {
  const response = await api.post("/task-submissions", submissionData);
  return response.data;
};

// Get Task Submissions (Admin)
export const getTaskSubmissions = async (params = {}) => {
  const response = await api.get("/task-submissions", { params });
  return response.data;
};

// Mark Task Submission as Read / Unread (Admin)
export const markTaskSubmissionAsRead = async (id, isRead = true, extraData = {}) => {
  const response = await api.put(`/task-submissions/${id}/read`, { isRead, ...extraData });
  return response.data;
};

// Delete Task Submission
export const deleteTaskSubmission = async (id) => {
  const response = await api.delete(`/task-submissions/${id}`);
  return response.data;
};

// Bulk Delete Task Submissions
export const deleteMultipleTaskSubmissions = async (ids) => {
  const response = await api.post("/task-submissions/bulk-delete", { ids });
  return response.data;
};

// Send direct email to client
export const sendClientEmail = async ({ to, subject, body }) => {
  const response = await api.post("/task-submissions/send-client-email", { to, subject, body });
  return response.data;
};
