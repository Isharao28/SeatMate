/**
 * Broadcasts authoritative seat state changes to all clients in an event room
 * after the corresponding database operation has succeeded.
 */
const emitSeatEvent = (req, eventName, eventId, payload) => {
  const io = req?.app?.get?.('io');
  if (!io || !eventId) return;

  io.to(`event:${eventId.toString()}`).emit(eventName, {
    eventId: eventId.toString(),
    timestamp: new Date().toISOString(),
    ...payload,
  });
};

module.exports = { emitSeatEvent };

