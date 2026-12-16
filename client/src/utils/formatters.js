export const EVENT_CATEGORIES = [
  'Cinema screenings',
  'College events',
  'Workshops',
  'Seminars',
  'Conferences',
  'Concerts',
  'General events',
];

export const formatCurrency = (value) => {
  const amount = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
};

export const formatEventDate = (dateValue) => {
  if (!dateValue) return 'TBA';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return 'TBA';
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

export const formatDateInputValue = (dateValue) => {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

export const formatCountdown = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export const isBookingUpcoming = (booking) => {
  const event = booking?.eventId;
  if (!event || booking.status === 'cancelled') return false;
  if (event.status === 'completed' || event.status === 'cancelled') return false;
  if (!event.date) return true;

  const eventDate = new Date(event.date);
  if (Number.isNaN(eventDate.getTime())) return true;

  const timeMatch = String(event.startTime || '').match(/^(\d{1,2}):(\d{2})$/);
  if (timeMatch) {
    eventDate.setUTCHours(Number(timeMatch[1]), Number(timeMatch[2]), 0, 0);
  } else {
    eventDate.setUTCHours(23, 59, 59, 999);
  }

  return eventDate.getTime() >= Date.now();
};

export const getErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
};

