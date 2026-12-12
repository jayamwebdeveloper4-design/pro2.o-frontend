import api from "./api";

// Fetch all guides (Admin & Employee can view)
export const getGuides = async (params = {}) => {
  const response = await api.get('/guides', { params });
  return response.data;
};

// Fetch a single guide by category (e.g. 'ports')
export const getGuideByCategory = async (category) => {
  const response = await api.get(`/guides/category/${category}`);
  return response.data;
};

// Fetch a single guide by ID
export const getGuideById = async (id) => {
  const response = await api.get(`/guides/${id}`);
  return response.data;
};

// Save/Update port registry guide data (Admin only)
export const savePortGuide = async (ports) => {
  const response = await api.put('/guides/ports/save', { ports });
  return response.data;
};

// Create a new guide (Admin only)
export const createGuide = async (guideData) => {
  const response = await api.post('/guides', guideData);
  return response.data;
};

// Update an existing guide (Admin only)
export const updateGuide = async (id, guideData) => {
  const response = await api.put(`/guides/${id}`, guideData);
  return response.data;
};

// Update guide access & employee permissions (Admin only)
export const updateGuideAccess = async (id, accessData) => {
  const response = await api.put(`/guides/${id}/access`, accessData);
  return response.data;
};

// Delete a guide (Admin only)
export const deleteGuide = async (id) => {
  const response = await api.delete(`/guides/${id}`);
  return response.data;
};
