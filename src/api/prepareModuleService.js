import api from './api';

// Fetch prepare module configuration by projectTypeId
export const getPrepareModule = async (projectTypeId) => {
    const response = await api.get(`/prepareModules/${projectTypeId}`);
    return response.data;
};

// Save prepare module configuration (admin only)
export const savePrepareModule = async (data) => {
    const response = await api.post('/prepareModules', data);
    return response.data;
};
