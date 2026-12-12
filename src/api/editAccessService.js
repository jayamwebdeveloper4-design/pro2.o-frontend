import api from "./api";

export const getEditAccesses = async (projectId = null) => {
    const url = projectId ? `/editAccess?projectId=${projectId}` : '/editAccess';
    const response = await api.get(url);
    return response.data;
};

export const updateEditAccess = async (id, editAccessData) => {
    const response = await api.put(`/editAccess/${id}`, editAccessData);
    return response.data;
};

