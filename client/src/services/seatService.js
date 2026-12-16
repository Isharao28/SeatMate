import api from './api';

export const getEventSeats = async (eventId) => {
  const { data } = await api.get(`/events/${eventId}/seats`);
  return data;
};

export const holdSeats = async (eventId, seatIds) => {
  const { data } = await api.post(`/events/${eventId}/holds`, { seatIds });
  return data;
};

export const releaseHold = async (eventId, holdToken) => {
  const { data } = await api.delete(`/events/${eventId}/holds/${holdToken}`);
  return data;
};

