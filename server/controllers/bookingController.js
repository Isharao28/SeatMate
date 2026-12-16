const crypto = require('crypto');
const mongoose = require('mongoose');
const { Event } = require('../models/Event');
const { Seat } = require('../models/Seat');
const { Booking } = require('../models/Booking');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { runInTransaction } = require('../utils/transaction');
const { releaseExpiredHoldsForEvent } = require('./seatController');
const { emitSeatEvent } = require('../socket/seatEvents');

const generateBookingReference = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SM-${datePart}-${randomPart}`;
};

const isEventInPast = (event) => {
  if (!event || !event.date) return false;
  const eventDay = new Date(event.date);
  if (Number.isNaN(eventDay.getTime())) return false;

  // Combine event date with startTime (HH:mm) if present; otherwise use end of event day
  const timeMatch = String(event.startTime || '').match(/^(\d{1,2}):(\d{2})$/);
  if (timeMatch) {
    const hours = Number.parseInt(timeMatch[1], 10);
    const minutes = Number.parseInt(timeMatch[2], 10);
    eventDay.setUTCHours(hours, minutes, 0, 0);
  } else {
    eventDay.setUTCHours(23, 59, 59, 999);
  }

  return eventDay.getTime() < Date.now();
};

const createBooking = asyncHandler(async (req, res) => {
  const { eventId, holdToken, seatIds } = req.body || {};

  if (!eventId || !mongoose.isValidObjectId(eventId)) {
    throw new AppError('Valid eventId is required', 400);
  }
  if (typeof holdToken !== 'string' || !holdToken.trim()) {
    throw new AppError('Valid holdToken is required to confirm a booking', 400);
  }

  const trimmedToken = holdToken.trim();

  // Clean up expired holds outside the transaction first so expired seats return to available
  const expiredSeats = await releaseExpiredHoldsForEvent(eventId);
  if (expiredSeats.length > 0) {
    emitSeatEvent(req, 'seat-released', eventId, {
      seatIds: expiredSeats.map((s) => s._id.toString()),
      seatNumbers: expiredSeats.map((s) => s.seatNumber),
      reason: 'expired',
    });
  }

  const result = await runInTransaction(async (session) => {
    const event = await Event.findById(eventId).session(session);
    if (!event) {
      throw new AppError('Event not found', 404);
    }
    if (event.status === 'cancelled' || event.status === 'completed') {
      throw new AppError(`Cannot confirm bookings for a ${event.status} event`, 409);
    }

    const tokenSeats = await Seat.find({
      eventId,
      holdToken: trimmedToken,
      status: 'held',
    }).session(session);

    if (tokenSeats.length === 0) {
      throw new AppError(
        'Your seat hold has expired or is no longer active. Please select seats again.',
        409
      );
    }

    const ownsAllSeats = tokenSeats.every(
      (s) => s.heldBy && s.heldBy.toString() === req.user._id.toString()
    );
    if (!ownsAllSeats) {
      throw new AppError('You can only confirm bookings for seats held by your account', 403);
    }

    const now = new Date();
    const hasExpiredSeat = tokenSeats.some(
      (s) => !s.holdExpiresAt || new Date(s.holdExpiresAt) <= now
    );
    if (hasExpiredSeat) {
      throw new AppError('Your seat hold has expired. Please select available seats again.', 409);
    }

    if (Array.isArray(seatIds) && seatIds.length > 0) {
      const requestedSet = new Set(seatIds.map((id) => String(id).trim()));
      const heldSet = new Set(tokenSeats.map((s) => s._id.toString()));
      const exactMatch =
        requestedSet.size === heldSet.size && [...requestedSet].every((id) => heldSet.has(id));
      if (!exactMatch) {
        throw new AppError(
          'Requested seats do not match the active seats held under this token',
          400
        );
      }
    }

    const heldSeatIds = tokenSeats.map((s) => s._id);
    const seatUpdate = await Seat.updateMany(
      {
        _id: { $in: heldSeatIds },
        eventId,
        status: 'held',
        heldBy: req.user._id,
        holdToken: trimmedToken,
        holdExpiresAt: { $gt: now },
      },
      {
        $set: {
          status: 'booked',
          heldBy: null,
          holdToken: null,
          holdExpiresAt: null,
        },
      },
      { session }
    );

    if (seatUpdate.modifiedCount !== tokenSeats.length) {
      throw new AppError(
        'One or more held seats expired or changed state during confirmation. Please try again.',
        409
      );
    }

    // Derive totalAmount strictly from database seat prices
    const totalAmount =
      Math.round(tokenSeats.reduce((sum, s) => sum + Number(s.price), 0) * 100) / 100;

    const bookingReference = generateBookingReference();
    const [booking] = await Booking.create(
      [
        {
          userId: req.user._id,
          eventId: event._id,
          seats: tokenSeats.map((s) => ({
            seatId: s._id,
            seatNumber: s.seatNumber,
            row: s.row,
            category: s.category,
            price: s.price,
          })),
          totalAmount,
          bookingReference,
          status: 'confirmed',
        },
      ],
      { session }
    );

    return { booking, event, tokenSeats };
  });

  emitSeatEvent(req, 'seat-booked', eventId, {
    seatIds: result.tokenSeats.map((s) => s._id.toString()),
    seatNumbers: result.tokenSeats.map((s) => s.seatNumber),
  });

  res.status(201).json({
    success: true,
    message: 'Booking confirmed successfully',
    booking: {
      ...result.booking.toJSON(),
      event: result.event.toJSON(),
    },
  });
});

const getMyBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ userId: req.user._id })
    .populate('eventId', 'title category venue address date startTime image status price')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    bookings,
  });
});

const getBookingById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid booking ID format', 400);
  }

  const booking = await Booking.findById(id)
    .populate('eventId', 'title category venue address date startTime image status price')
    .populate('userId', 'name email role');

  if (!booking) {
    throw new AppError('Booking not found', 404);
  }

  const ownerId = booking.userId?._id ? booking.userId._id.toString() : booking.userId.toString();
  const isOwner = ownerId === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    throw new AppError('You are not authorized to view this booking', 403);
  }

  res.status(200).json({
    success: true,
    booking,
  });
});

const getAllBookings = asyncHandler(async (req, res) => {
  const { eventId, status, page = '1', limit = '25' } = req.query;
  const filter = {};

  if (eventId) {
    if (!mongoose.isValidObjectId(eventId)) {
      throw new AppError('Invalid eventId filter format', 400);
    }
    filter.eventId = eventId;
  }

  if (status && status !== 'all') {
    if (!['confirmed', 'cancelled'].includes(status)) {
      throw new AppError('Invalid booking status filter', 400);
    }
    filter.status = status;
  }

  const pageNum = Math.max(Number.parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(Number.parseInt(limit, 10) || 25, 1), 100);
  const skip = (pageNum - 1) * limitNum;

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('userId', 'name email')
      .populate('eventId', 'title category venue date startTime status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Booking.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    bookings,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(Math.ceil(total / limitNum), 1),
    },
  });
});

const cancelBooking = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid booking ID format', 400);
  }

  const result = await runInTransaction(async (session) => {
    const booking = await Booking.findById(id).session(session);
    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    const isOwner = booking.userId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      throw new AppError('You are not authorized to cancel this booking', 403);
    }

    if (booking.status === 'cancelled') {
      throw new AppError('This booking has already been cancelled', 409);
    }

    const event = await Event.findById(booking.eventId).session(session);
    if (event) {
      if (event.status === 'completed') {
        throw new AppError('Cannot cancel a booking for a completed event', 409);
      }
      if (isEventInPast(event)) {
        throw new AppError('Past events are not eligible for booking cancellation', 409);
      }
    }

    const bookingUpdate = await Booking.updateOne(
      { _id: booking._id, status: 'confirmed' },
      { $set: { status: 'cancelled', cancelledAt: new Date() } },
      { session }
    );

    if (bookingUpdate.modifiedCount !== 1) {
      throw new AppError('Booking could not be cancelled because its status already changed', 409);
    }

    const seatIds = booking.seats.map((s) => s.seatId);
    await Seat.updateMany(
      {
        _id: { $in: seatIds },
        eventId: booking.eventId,
        status: 'booked',
      },
      {
        $set: {
          status: 'available',
          heldBy: null,
          holdToken: null,
          holdExpiresAt: null,
        },
      },
      { session }
    );

    const updatedBooking = await Booking.findById(booking._id)
      .populate('eventId', 'title category venue address date startTime image status')
      .session(session);

    return {
      booking: updatedBooking,
      eventId: booking.eventId,
      seatIds: seatIds.map((sid) => sid.toString()),
      seatNumbers: booking.seats.map((s) => s.seatNumber),
    };
  });

  emitSeatEvent(req, 'seat-cancelled', result.eventId, {
    seatIds: result.seatIds,
    seatNumbers: result.seatNumbers,
  });

  res.status(200).json({
    success: true,
    message: 'Booking cancelled and seats released successfully',
    booking: result.booking,
  });
});

module.exports = {
  createBooking,
  getMyBookings,
  getBookingById,
  getAllBookings,
  cancelBooking,
};

