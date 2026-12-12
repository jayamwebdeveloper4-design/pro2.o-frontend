import api from './api';

const BASE_URL = import.meta.env.VITE_IMAGE_URL

export const resolveAttachmentUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  return `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
};

export const getProjectTeamMembers = async (projectId) => {
  const response = await api.get(`/projects/${projectId}/team-chat/members`);
  return response.data;
};

export const getProjectChatMessages = async (projectId, threadId = 'group_main') => {
  const response = await api.get(`/projects/${projectId}/team-chat/messages`, {
    params: { threadId }
  });
  return response.data;
};

export const sendProjectChatMessage = async (projectId, formData) => {
  const response = await api.post(`/projects/${projectId}/team-chat/messages`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });
  return response.data;
};

export const markProjectChatSeen = async (projectId, threadId = 'group_main') => {
  const response = await api.post(`/projects/${projectId}/team-chat/seen`, { threadId });
  return response.data;
};

export const getProjectChatUnreadCounts = async () => {
  const response = await api.get('/projects/team-chat/unread-counts');
  return response.data;
};

export const deleteProjectChatMessage = async (projectId, messageIds) => {
  const response = await api.delete(`/projects/${projectId}/team-chat/messages`, {
    data: { messageIds: Array.isArray(messageIds) ? messageIds : [messageIds] }
  });
  return response.data;
};
