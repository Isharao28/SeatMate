const crypto = require('crypto');
const mongoose = require('mongoose');
const { env } = require('../config/env');
const { Event } = require('../models/Event');
const { Seat } = require('../models/Seat');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { emitSeatEvent } = require('../socket/seatEvents');

const MAX_SEATS_PER_HOLD = 10;

const parseSeatSortKey = (seatNumber) => {
  const match = String(seatNumber).match(/^([A-Z]+)(\d+)$/i);
  if (!match) return { row: String(seatNumber), col: 0 };
  return { row: match[1].toUpperCase(), col: Number.parseInt(match[2], 10) };
};

const sortSeatsNaturally = (seats) =>
  [...seats].sort((a, b) => {
    const ka = parseSeatSortKey(a.seatNumber);
    const kb = parseSeatSortKey(b.seatNumber);
    if (ka.row !== kb.row) return ka.row.localeCompare(kb.row);
    return ka.col - kb.col;
  });

const sanitizeSeatForResponse = (seat, currentUserId = null) => {
  const plain = typeof seat.toJSON === 'function' ? seat.toJSON() : { ...seat };
  const isHeldByCurrentUser = Boolean(
    currentUserId &&
      plain.status === 'held' &&
      plain.heldBy &&
      plain.heldBy.toString() === currentUserId.toString()
  );

  return {
    _id: plain._id,
    eventId: plain.eventId,
    seatNumber: plain.seatNumber,
    row: plain.row,
    category: plain.category,
    price: plain.price,
    status: plain.status,
    holdExpiresAt: plain.status === 'held' ? plain.holdExpiresAt : null,
    isHeldByCurrentUser,
  };
};

const releaseExpiredHoldsForEvent = async (eventId) => {
  const now = new Date();
  const expiredSeats = await Seat.find({
    eventId,
    status: 'held',
    holdExpiresAt: { $lte: now },
  });

  if (!expiredSeats.length) return [];

  const expiredIds = expiredSeats.map((s) => s._id);
  await Seat.updateMany(
    { _id: { $in: expiredIds }, status: 'held', holdExpiresAt: { $lte: now } },
    { $set: { status: 'available', heldBy: null, holdToken: null, holdExpiresAt: null } }
  );

  return expiredSeats;
};

const getEventSeats = asyncHandler(async (req, res) => {
  const { id: eventId } = req.params;
  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError('Invalid event ID format', 400);
  }

  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  const expiredSeats = await releaseExpiredHoldsForEvent(event._id);
  if (expiredSeats.length > 0) {
    emitSeatEvent(req, 'seat-released', event._id, {
      seatIds: expiredSeats.map((s) => s._id.toString()),
      seatNumbers: expiredSeats.map((s) => s.seatNumber),
      reason: 'expired',
    });
  }

  const rawSeats = await Seat.find({ eventId: event._id });
  const sortedSeats = sortSeatsNaturally(rawSeats);
  const currentUserId = req.user ? req.user._id : null;
  const seats = sortedSeats.map((seat) => sanitizeSeatForResponse(seat, currentUserId));

  const seatSummary = seats.reduce(
    (acc, seat) => {
      acc.totalSeats += 1;
      if (seat.status === 'available') acc.availableSeats += 1;
      else if (seat.status === 'held') acc.heldSeats += 1;
      else if (seat.status === 'booked') acc.bookedSeats += 1;
      return acc;
    },
    { totalSeats: 0, availableSeats: 0, heldSeats: 0, bookedSeats: 0 }
  );

  res.status(200).json({
    success: true,
    event: event.toJSON(),
    seats,
    seatSummary,
  });
});

const holdSeats = asyncHandler(async (req, res) => {
  const { id: eventId } = req.params;
  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError('Invalid event ID format', 400);
  }

  const { seatIds } = req.body || {};
  if (!Array.isArray(seatIds) || seatIds.length === 0) {
    throw new AppError('Please select at least one seat to hold', 400);
  }

  const normalizedIds = [...new Set(seatIds.map((id) => String(id).trim()))];
  if (normalizedIds.length > MAX_SEATS_PER_HOLD) {
    throw new AppError(`You can hold at most ${MAX_SEATS_PER_HOLD} seats in a single request`, 400);
  }

  for (const seatId of normalizedIds) {
    if (!mongoose.isValidObjectId(seatId)) {
      throw new AppError(`Invalid seat ID format: ${seatId}`, 400);
    }
  }

  const event = await Event.findById(eventId);
  if (!event) {
    throw new AppError('Event not found', 404);
  }
  if (event.status === 'cancelled' || event.status === 'completed') {
    throw new AppError(`Cannot hold seats for a ${event.status} event`, 409);
  }

  // Clean up any expired holds for this event before acquiring new holds
  const expiredSeats = await releaseExpiredHoldsForEvent(event._id);
  if (expiredSeats.length > 0) {
    emitSeatEvent(req, 'seat-released', event._id, {
      seatIds: expiredSeats.map((s) => s._id.toString()),
      seatNumbers: expiredSeats.map((s) => s.seatNumber),
      reason: 'expired',
    });
  }

  const matchingSeatsCount = await Seat.countDocuments({
    _id: { $in: normalizedIds },
    eventId: event._id,
  });
  if (matchingSeatsCount !== normalizedIds.length) {
    throw new AppError('One or more requested seats do not belong to this event', 404);
  }

  // Sort IDs deterministically to reduce lock contention across concurrent requests
  const sortedSeatIds = [...normalizedIds].sort();
  const holdToken = crypto.randomBytes(24).toString('hex');
  const now = new Date();
  const holdExpiresAt = new Date(now.getTime() + env.seatHoldDurationMinutes * 60 * 1000);

  const acquiredSeats = [];

  for (const seatId of sortedSeatIds) {
    const lockedSeat = await Seat.findOneAndUpdate(
      {
        _id: seatId,
        eventId: event._id,
        $or: [
          { status: 'available' },
          { status: 'held', holdExpiresAt: { $lte: now } },
        ],
      },
      {
        $set: {
          status: 'held',
          heldBy: req.user._id,
          holdToken,
          holdExpiresAt,
        },
      },
      { new: true }
    );

    if (!lockedSeat) {
      // Partial hold failure: release any seats already locked by this same request
      if (acquiredSeats.length > 0) {
        await Seat.updateMany(
          {
            _id: { $in: acquiredSeats.map((s) => s._id) },
            eventId: event._id,
            holdToken,
            heldBy: req.user._id,
          },
          {
            $set: {
              status: 'available',
              heldBy: null,
              holdToken: null,
              holdExpiresAt: null,
            },
          }
        );
      }

      throw new AppError(
        'One or more selected seats are already held or booked. Please choose available seats.',
        409
      );
    }

    acquiredSeats.push(lockedSeat);
  }

  const orderedAcquired = sortSeatsNaturally(acquiredSeats);
  const totalAmount =
    Math.round(orderedAcquired.reduce((sum, s) => sum + Number(s.price), 0) * 100) / 100;

  emitSeatEvent(req, 'seat-held', event._id, {
    seatIds: orderedAcquired.map((s) => s._id.toString()),
    seatNumbers: orderedAcquired.map((s) => s.seatNumber),
    holdExpiresAt,
  });

  res.status(201).json({
    success: true,
    message: `Seats held for ${env.seatHoldDurationMinutes} minutes`,
    holdToken,
    holdExpiresAt,
    expiresInSeconds: env.seatHoldDurationMinutes * 60,
    seats: orderedAcquired.map((s) => sanitizeSeatForResponse(s, req.user._id)),
    totalAmount,
  });
});

const releaseHold = asyncHandler(async (req, res) => {
  const { id: eventId, token } = req.params;
  if (!mongoose.isValidObjectId(eventId)) {
    throw new AppError('Invalid event ID format', 400);
  }
  if (typeof token !== 'string' || !token.trim()) {
    throw new AppError('Hold token is required', 400);
  }

  const matchingSeats = await Seat.find({
    eventId,
    holdToken: token.trim(),
    status: 'held',
  });

  if (matchingSeats.length === 0) {
    throw new AppError('No active seat hold found for this token', 404);
  }

  const ownsAllSeats = matchingSeats.every(
    (s) => s.heldBy && s.heldBy.toString() === req.user._id.toString()
  );
  if (!ownsAllSeats) {
    throw new AppError('You are not authorized to release another user\'s seat hold', 403);
  }

  const seatIds = matchingSeats.map((s) => s._id);
  const updateResult = await Seat.updateMany(
    {
      _id: { $in: seatIds },
      eventId,
      holdToken: token.trim(),
      heldBy: req.user._id,
      status: 'held',
    },
    {
      $set: {
        status: 'available',
        heldBy: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    }
  );

  if (updateResult.modifiedCount > 0) {
    emitSeatEvent(req, 'seat-released', eventId, {
      seatIds: seatIds.map((id) => id.toString()),
      seatNumbers: matchingSeats.map((s) => s.seatNumber),
      reason: 'released',
    });
  }

  res.status(200).json({
    success: true,
    message: 'Seat hold released successfully',
    releasedCount: updateResult.modifiedCount,
    seatIds: seatIds.map((id) => id.toString()),
  });
});

module.exports = {
  getEventSeats,
  holdSeats,
  releaseHold,
  releaseExpiredHoldsForEvent,
};

