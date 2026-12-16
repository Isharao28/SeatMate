const mongoose = require('mongoose');
const { Event, EVENT_CATEGORIES, EVENT_STATUSES } = require('../models/Event');
const { Seat } = require('../models/Seat');
const { Booking } = require('../models/Booking');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { runInTransaction } = require('../utils/transaction');
const { generateSeatsForEvent, validateLayoutConfig } = require('../utils/seatLayout');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isValidHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const parseNonNegativePrice = (value, fieldName) => {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(`${fieldName} must be a non-negative number`, 400);
  }
  return Math.round(num * 100) / 100;
};

const buildSeatSummaryMap = async (eventIds) => {
  if (!eventIds.length) return new Map();

  const now = new Date();
  const rows = await Seat.aggregate([
    { $match: { eventId: { $in: eventIds } } },
    {
      $project: {
        eventId: 1,
        effectiveStatus: {
          $cond: [
            {
              $and: [{ $eq: ['$status', 'held'] }, { $lte: ['$holdExpiresAt', now] }],
            },
            'available',
            '$status',
          ],
        },
      },
    },
    {
      $group: {
        _id: { eventId: '$eventId', status: '$effectiveStatus' },
        count: { $sum: 1 },
      },
    },
  ]);

  const map = new Map();
  for (const id of eventIds) {
    map.set(id.toString(), { available: 0, held: 0, booked: 0 });
  }

  for (const row of rows) {
    const key = row._id.eventId.toString();
    const entry = map.get(key) || { available: 0, held: 0, booked: 0 };
    entry[row._id.status] = row.count;
    map.set(key, entry);
  }

  return map;
};

const SORT_OPTIONS = {
  date_asc: { date: 1, createdAt: -1 },
  date_desc: { date: -1, createdAt: -1 },
  price_asc: { price: 1, date: 1 },
  price_desc: { price: -1, date: 1 },
  newest: { createdAt: -1 },
  title_asc: { title: 1 },
};

const validateEventPayload = (body, { isPartial = false } = {}) => {
  const {
    title,
    description,
    category,
    venue,
    address,
    date,
    startTime,
    image,
    price,
    status,
    featured,
    layoutConfig,
  } = body || {};

  const errors = [];
  const data = {};

  if (!isPartial || title !== undefined) {
    if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 140) {
      errors.push('Title must be between 3 and 140 characters');
    } else {
      data.title = title.trim();
    }
  }

  if (!isPartial || description !== undefined) {
    if (
      typeof description !== 'string' ||
      description.trim().length < 10 ||
      description.trim().length > 3000
    ) {
      errors.push('Description must be between 10 and 3000 characters');
    } else {
      data.description = description.trim();
    }
  }

  if (!isPartial || category !== undefined) {
    if (!EVENT_CATEGORIES.includes(category)) {
      errors.push(`Category must be one of: ${EVENT_CATEGORIES.join(', ')}`);
    } else {
      data.category = category;
    }
  }

  if (!isPartial || venue !== undefined) {
    if (typeof venue !== 'string' || venue.trim().length < 2 || venue.trim().length > 160) {
      errors.push('Venue must be between 2 and 160 characters');
    } else {
      data.venue = venue.trim();
    }
  }

  if (!isPartial || address !== undefined) {
    if (typeof address !== 'string' || address.trim().length < 3 || address.trim().length > 250) {
      errors.push('Address must be between 3 and 250 characters');
    } else {
      data.address = address.trim();
    }
  }

  if (!isPartial || date !== undefined) {
    const parsedDate = new Date(date);
    if (!date || Number.isNaN(parsedDate.getTime())) {
      errors.push('Please provide a valid event date');
    } else {
      data.date = parsedDate;
    }
  }

  if (!isPartial || startTime !== undefined) {
    if (typeof startTime !== 'string' || startTime.trim().length === 0) {
      errors.push('Start time is required');
    } else {
      data.startTime = startTime.trim();
    }
  }

  if (!isPartial || image !== undefined) {
    if (typeof image !== 'string' || !isValidHttpUrl(image.trim())) {
      errors.push('Image must be a valid http or https URL');
    } else {
      data.image = image.trim();
    }
  }

  if (!isPartial || price !== undefined) {
    const parsedPrice = Number(price);
    if (price === undefined || price === null || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      errors.push('Base ticket price must be a non-negative number');
    } else {
      data.price = Math.round(parsedPrice * 100) / 100;
    }
  }

  if (status !== undefined) {
    if (!EVENT_STATUSES.includes(status)) {
      errors.push(`Status must be one of: ${EVENT_STATUSES.join(', ')}`);
    } else {
      data.status = status;
    }
  }

  if (featured !== undefined) {
    data.featured = Boolean(featured);
  }

  if (errors.length > 0) {
    throw new AppError(errors[0], 400, errors);
  }

  let seatLayout = null;
  if (!isPartial || layoutConfig !== undefined) {
    const rawLayout = layoutConfig || {};
    const layoutCheck = validateLayoutConfig({
      rows: rawLayout.rows ?? 6,
      seatsPerRow: rawLayout.seatsPerRow ?? 10,
      vipRows: rawLayout.vipRows ?? 1,
      premiumRows: rawLayout.premiumRows ?? 2,
    });
    if (!layoutCheck.valid) {
      throw new AppError(layoutCheck.message, 400);
    }

    const vipPrice = parseNonNegativePrice(rawLayout.vipPrice, 'VIP seat price');
    const premiumPrice = parseNonNegativePrice(rawLayout.premiumPrice, 'Premium seat price');
    const standardPrice = parseNonNegativePrice(rawLayout.standardPrice, 'Standard seat price');

    data.totalSeats = layoutCheck.totalSeats;
    data.layoutConfig = {
      rows: layoutCheck.rows,
      seatsPerRow: layoutCheck.seatsPerRow,
      screenLabel:
        typeof rawLayout.screenLabel === 'string' && rawLayout.screenLabel.trim()
          ? rawLayout.screenLabel.trim()
          : 'MAIN STAGE / SCREEN',
    };

    seatLayout = {
      ...layoutCheck,
      vipPrice,
      premiumPrice,
      standardPrice,
    };
  }

  return { data, seatLayout };
};

const getEvents = asyncHandler(async (req, res) => {
  const {
    search,
    category,
    date,
    dateFrom,
    dateTo,
    status,
    featured,
    sort = 'date_asc',
    page = '1',
    limit = '9',
  } = req.query;

  const filter = {};

  if (typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ title: regex }, { venue: regex }, { address: regex }];
  }

  if (category && category !== 'All') {
    if (!EVENT_CATEGORIES.includes(category)) {
      throw new AppError(`Invalid event category: ${category}`, 400);
    }
    filter.category = category;
  }

  if (status && status !== 'all') {
    if (!EVENT_STATUSES.includes(status)) {
      throw new AppError(`Invalid event status: ${status}`, 400);
    }
    filter.status = status;
  } else if (status !== 'all') {
    filter.status = { $ne: 'cancelled' };
  }

  if (featured === 'true') {
    filter.featured = true;
  } else if (featured === 'false') {
    filter.featured = false;
  }

  if (date) {
    const startOfDay = new Date(`${date}T00:00:00.000Z`);
    if (Number.isNaN(startOfDay.getTime())) {
      throw new AppError('Invalid date filter format. Use YYYY-MM-DD.', 400);
    }
    const endOfDay = new Date(startOfDay);
    endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);
    filter.date = { $gte: startOfDay, $lt: endOfDay };
  } else if (dateFrom || dateTo) {
    filter.date = {};
    if (dateFrom) {
      const from = new Date(dateFrom);
      if (Number.isNaN(from.getTime())) {
        throw new AppError('Invalid dateFrom parameter', 400);
      }
      filter.date.$gte = from;
    }
    if (dateTo) {
      const to = new Date(dateTo);
      if (Number.isNaN(to.getTime())) {
        throw new AppError('Invalid dateTo parameter', 400);
      }
      filter.date.$lte = to;
    }
  }

  const pageNum = Math.max(Number.parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(Number.parseInt(limit, 10) || 9, 1), 50);
  const skip = (pageNum - 1) * limitNum;
  const sortOrder = SORT_OPTIONS[sort] || SORT_OPTIONS.date_asc;

  const [events, total] = await Promise.all([
    Event.find(filter).sort(sortOrder).skip(skip).limit(limitNum),
    Event.countDocuments(filter),
  ]);

  const summaryMap = await buildSeatSummaryMap(events.map((e) => e._id));

  const enrichedEvents = events.map((event) => {
    const counts = summaryMap.get(event._id.toString()) || {
      available: event.totalSeats,
      held: 0,
      booked: 0,
    };
    return {
      ...event.toJSON(),
      seatSummary: {
        totalSeats: event.totalSeats,
        availableSeats: counts.available,
        heldSeats: counts.held,
        bookedSeats: counts.booked,
      },
    };
  });

  const totalPages = Math.max(Math.ceil(total / limitNum), 1);

  res.status(200).json({
    success: true,
    events: enrichedEvents,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
  });
});

const getEventById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid event ID format', 400);
  }

  const event = await Event.findById(id);
  if (!event) {
    throw new AppError('Event not found', 404);
  }

  const summaryMap = await buildSeatSummaryMap([event._id]);
  const counts = summaryMap.get(event._id.toString()) || {
    available: event.totalSeats,
    held: 0,
    booked: 0,
  };

  res.status(200).json({
    success: true,
    event: {
      ...event.toJSON(),
      seatSummary: {
        totalSeats: event.totalSeats,
        availableSeats: counts.available,
        heldSeats: counts.held,
        bookedSeats: counts.booked,
      },
    },
  });
});

const createEvent = asyncHandler(async (req, res) => {
  const { data, seatLayout } = validateEventPayload(req.body, { isPartial: false });

  const result = await runInTransaction(async (session) => {
    const [createdEvent] = await Event.create([data], { session });

    const seats = generateSeatsForEvent({
      eventId: createdEvent._id,
      rows: seatLayout.rows,
      seatsPerRow: seatLayout.seatsPerRow,
      basePrice: createdEvent.price,
      vipRows: seatLayout.vipRows,
      premiumRows: seatLayout.premiumRows,
      vipPrice: seatLayout.vipPrice,
      premiumPrice: seatLayout.premiumPrice,
      standardPrice: seatLayout.standardPrice,
    });

    await Seat.insertMany(seats, { session });

    return {
      event: createdEvent,
      seatsCount: seats.length,
    };
  });

  res.status(201).json({
    success: true,
    message: 'Event created successfully',
    event: {
      ...result.event.toJSON(),
      seatSummary: {
        totalSeats: result.seatsCount,
        availableSeats: result.seatsCount,
        heldSeats: 0,
        bookedSeats: 0,
      },
    },
  });
});

const updateEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid event ID format', 400);
  }

  const { data, seatLayout } = validateEventPayload(req.body, { isPartial: true });
  if (Object.keys(data).length === 0) {
    throw new AppError('No valid fields provided for update', 400);
  }

  const updatedEvent = await runInTransaction(async (session) => {
    const existingEvent = await Event.findById(id).session(session);
    if (!existingEvent) {
      throw new AppError('Event not found', 404);
    }

    const now = new Date();
    const [confirmedBookingsCount, activeSeatsCount] = await Promise.all([
      Booking.countDocuments({ eventId: id, status: 'confirmed' }).session(session),
      Seat.countDocuments({
        eventId: id,
        $or: [{ status: 'booked' }, { status: 'held', holdExpiresAt: { $gt: now } }],
      }).session(session),
    ]);

    if (data.status === 'cancelled' && confirmedBookingsCount > 0) {
      throw new AppError(
        'Cannot cancel an event that has active confirmed bookings. Cancel those bookings first.',
        409
      );
    }

    const priceChanged = data.price !== undefined && data.price !== existingEvent.price;
    const isLayoutOrPriceChange = Boolean(seatLayout) || priceChanged;
    if (isLayoutOrPriceChange && (confirmedBookingsCount > 0 || activeSeatsCount > 0)) {
      if (seatLayout) {
        throw new AppError(
          'Cannot reconfigure seat layout while confirmed bookings or active seat holds exist.',
          409
        );
      }
      // If only base price changed while bookings exist, keep booked/held seats untouched and update available seats
      const availablePrice = data.price;
      await Seat.updateMany(
        {
          eventId: id,
          status: 'available',
          category: 'standard',
        },
        { $set: { price: availablePrice } },
        { session }
      );
    } else if (seatLayout) {
      await Seat.deleteMany({ eventId: id }, { session });
      const regeneratedSeats = generateSeatsForEvent({
        eventId: existingEvent._id,
        rows: seatLayout.rows,
        seatsPerRow: seatLayout.seatsPerRow,
        basePrice: data.price ?? existingEvent.price,
        vipRows: seatLayout.vipRows,
        premiumRows: seatLayout.premiumRows,
        vipPrice: seatLayout.vipPrice,
        premiumPrice: seatLayout.premiumPrice,
        standardPrice: seatLayout.standardPrice,
      });
      await Seat.insertMany(regeneratedSeats, { session });
    } else if (priceChanged) {
      // No active holds/bookings: re-price seats consistently using existing layout dimensions
      const seats = generateSeatsForEvent({
        eventId: existingEvent._id,
        rows: existingEvent.layoutConfig?.rows || 6,
        seatsPerRow: existingEvent.layoutConfig?.seatsPerRow || 10,
        basePrice: data.price,
      });
      const bulkOps = seats.map((seat) => ({
        updateOne: {
          filter: { eventId: id, seatNumber: seat.seatNumber },
          update: { $set: { price: seat.price, category: seat.category } },
        },
      }));
      if (bulkOps.length > 0) {
        await Seat.bulkWrite(bulkOps, { session });
      }
    }

    Object.assign(existingEvent, data);
    await existingEvent.save({ session });
    return existingEvent;
  });

  const summaryMap = await buildSeatSummaryMap([updatedEvent._id]);
  const counts = summaryMap.get(updatedEvent._id.toString()) || {
    available: updatedEvent.totalSeats,
    held: 0,
    booked: 0,
  };

  res.status(200).json({
    success: true,
    message: 'Event updated successfully',
    event: {
      ...updatedEvent.toJSON(),
      seatSummary: {
        totalSeats: updatedEvent.totalSeats,
        availableSeats: counts.available,
        heldSeats: counts.held,
        bookedSeats: counts.booked,
      },
    },
  });
});

const deleteEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid event ID format', 400);
  }

  await runInTransaction(async (session) => {
    const existingEvent = await Event.findById(id).session(session);
    if (!existingEvent) {
      throw new AppError('Event not found', 404);
    }

    const now = new Date();
    const [confirmedBookingsCount, activeHoldsCount, totalBookingsCount] = await Promise.all([
      Booking.countDocuments({ eventId: id, status: 'confirmed' }).session(session),
      Seat.countDocuments({
        eventId: id,
        status: 'held',
        holdExpiresAt: { $gt: now },
      }).session(session),
      Booking.countDocuments({ eventId: id }).session(session),
    ]);

    if (confirmedBookingsCount > 0) {
      throw new AppError(
        'Cannot delete an event with confirmed bookings. Cancel all confirmed bookings first.',
        409
      );
    }

    if (activeHoldsCount > 0) {
      throw new AppError('Cannot delete an event while seats are actively held.', 409);
    }

    if (totalBookingsCount > 0) {
      throw new AppError(
        'Cannot delete an event that has historical booking records. Update its status to completed or cancelled instead.',
        409
      );
    }

    await Seat.deleteMany({ eventId: id }, { session });
    await Event.deleteOne({ _id: id }, { session });
  });

  res.status(200).json({
    success: true,
    message: 'Event and its seat layout deleted successfully',
  });
});

module.exports = {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
};

