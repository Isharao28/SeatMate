import api from './api';

export const getEvents = async (params = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null)
  );
  const { data } = await api.get('/events', { params: cleanParams });
  return data;
};

export const getEventById = async (eventId) => {
  const { data } = await api.get(`/events/${eventId}`);
  return data;
};

export const createEvent = async (payload) => {
  const { data } = await api.post('/events', payload);
  return data;
};

export const updateEvent = async (eventId, payload) => {
  const { data } = await api.put(`/events/${eventId}`, payload);
  return data;
};

export const deleteEvent = async (eventId) => {
  const { data } = await api.delete(`/events/${eventId}`);
  return data;
};

