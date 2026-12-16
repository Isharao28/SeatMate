const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'seatmate_unit_test_secret_32_characters_min';
process.env.JWT_EXPIRES_IN = '1h';

const { createApp } = require('../app');
const { User } = require('../models/User');
const { Event } = require('../models/Event');
const { Seat } = require('../models/Seat');
const { Booking } = require('../models/Booking');
const { signToken } = require('../utils/jwt');
const { generateSeatsForEvent, validateLayoutConfig } = require('../utils/seatLayout');

const startTestServer = async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

test('Seat layout validation and generation produce unique seats with tier pricing', () => {
  const invalid = validateLayoutConfig({ rows: 4, seatsPerRow: 5, vipRows: 3, premiumRows: 2 });
  assert.equal(invalid.valid, false);

  const valid = validateLayoutConfig({ rows: 4, seatsPerRow: 5, vipRows: 1, premiumRows: 1 });
  assert.equal(valid.valid, true);
  assert.equal(valid.totalSeats, 20);

  const eventId = new mongoose.Types.ObjectId();
  const seats = generateSeatsForEvent({
    eventId,
    rows: 4,
    seatsPerRow: 5,
    basePrice: 20,
    vipRows: 1,
    premiumRows: 1,
    vipPrice: 40,
    premiumPrice: 30,
    standardPrice: 20,
  });

  assert.equal(seats.length, 20);
  const uniqueNumbers = new Set(seats.map((s) => s.seatNumber));
  assert.equal(uniqueNumbers.size, 20);
  assert.equal(seats.find((s) => s.seatNumber === 'A1').category, 'vip');
  assert.equal(seats.find((s) => s.seatNumber === 'A1').price, 40);
  assert.equal(seats.find((s) => s.seatNumber === 'B1').category, 'premium');
  assert.equal(seats.find((s) => s.seatNumber === 'B1').price, 30);
  assert.equal(seats.find((s) => s.seatNumber === 'C1').category, 'standard');
  assert.equal(seats.find((s) => s.seatNumber === 'C1').price, 20);
});

test('Milestone 4 Event CRUD, Search/Filter, Authorization & Guards (mocked DB/session)', async (t) => {
  const adminUser = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Admin',
    email: 'admin@seatmate.test',
    role: 'admin',
  };
  const customerUser = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Customer',
    email: 'customer@seatmate.test',
    role: 'customer',
  };

  const adminToken = signToken(adminUser);
  const customerToken = signToken(customerUser);

  const eventsStore = [];
  const seatsStore = [];
  const bookingsStore = [];

  const origStartSession = mongoose.startSession;
  const origUserFindById = User.findById;
  const origEventCreate = Event.create;
  const origEventFind = Event.find;
  const origEventCount = Event.countDocuments;
  const origEventFindById = Event.findById;
  const origEventDeleteOne = Event.deleteOne;
  const origSeatInsertMany = Seat.insertMany;
  const origSeatAggregate = Seat.aggregate;
  const origSeatCount = Seat.countDocuments;
  const origSeatDeleteMany = Seat.deleteMany;
  const origBookingCount = Booking.countDocuments;

  mongoose.startSession = async () => ({
    withTransaction: async (fn) => fn(),
    endSession: async () => {},
  });

  User.findById = async (id) => {
    const match = [adminUser, customerUser].find((u) => u._id.toString() === String(id)) || null;
    if (!match) return null;
    return { ...match, toJSON: () => ({ ...match }) };
  };

  const wrapEventDoc = (doc) => ({
    ...doc,
    toJSON: () => ({ ...doc }),
    save: async () => doc,
  });

  Event.create = async (docs) => {
    const created = docs.map((d) => {
      const record = {
        ...d,
        _id: new mongoose.Types.ObjectId(),
        status: d.status || 'upcoming',
        featured: Boolean(d.featured),
        createdAt: new Date(),
      };
      eventsStore.push(record);
      return wrapEventDoc(record);
    });
    return created;
  };

  const matchesFilter = (ev, filter) => {
    if (filter.category && ev.category !== filter.category) return false;
    if (filter.status) {
      if (typeof filter.status === 'string' && ev.status !== filter.status) return false;
      if (filter.status.$ne && ev.status === filter.status.$ne) return false;
    }
    if (filter.featured !== undefined && ev.featured !== filter.featured) return false;
    if (filter.$or) {
      const matched = filter.$or.some((cond) => {
        if (cond.title) return cond.title.test(ev.title);
        if (cond.venue) return cond.venue.test(ev.venue);
        if (cond.address) return cond.address.test(ev.address);
        return false;
      });
      if (!matched) return false;
    }
    if (filter.date) {
      const time = new Date(ev.date).getTime();
      if (filter.date.$gte && time < filter.date.$gte.getTime()) return false;
      if (filter.date.$lt && time >= filter.date.$lt.getTime()) return false;
    }
    return true;
  };

  Event.find = (filter = {}) => {
    let list = eventsStore.filter((e) => matchesFilter(e, filter));
    const chain = {
      sort(sortObj) {
        const [[field, dir]] = Object.entries(sortObj);
        list = [...list].sort((a, b) => {
          const av = a[field] instanceof Date ? a[field].getTime() : a[field];
          const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
          if (av < bv) return -1 * dir;
          if (av > bv) return 1 * dir;
          return 0;
        });
        return chain;
      },
      skip(n) {
        list = list.slice(n);
        return chain;
      },
      limit(n) {
        list = list.slice(0, n);
        return chain;
      },
      then(resolve, reject) {
        return Promise.resolve(list.map(wrapEventDoc)).then(resolve, reject);
      },
    };
    return chain;
  };

  Event.countDocuments = async (filter = {}) =>
    eventsStore.filter((e) => matchesFilter(e, filter)).length;

  Event.findById = (id) => {
    const found = eventsStore.find((e) => e._id.toString() === String(id)) || null;
    const wrapped = found ? wrapEventDoc(found) : null;
    return {
      session: async () => wrapped,
      then: (resolve, reject) => Promise.resolve(wrapped).then(resolve, reject),
    };
  };

  Event.deleteOne = async ({ _id }) => {
    const idx = eventsStore.findIndex((e) => e._id.toString() === String(_id));
    if (idx !== -1) eventsStore.splice(idx, 1);
  };

  Seat.insertMany = async (seats) => {
    const inserted = seats.map((s) => ({ ...s, _id: new mongoose.Types.ObjectId() }));
    seatsStore.push(...inserted);
    return inserted;
  };

  Seat.aggregate = async (pipeline) => {
    const ids = pipeline[0].$match.eventId.$in.map((id) => id.toString());
    const counts = [];
    for (const id of ids) {
      const eventSeats = seatsStore.filter((s) => s.eventId.toString() === id);
      for (const status of ['available', 'held', 'booked']) {
        const c = eventSeats.filter((s) => s.status === status).length;
        if (c > 0) {
          counts.push({ _id: { eventId: new mongoose.Types.ObjectId(id), status }, count: c });
        }
      }
    }
    return counts;
  };

  Seat.countDocuments = (query) => {
    const count = seatsStore.filter((s) => {
      if (query.eventId && s.eventId.toString() !== String(query.eventId)) return false;
      if (query.status && s.status !== query.status) return false;
      if (query.$or) {
        return s.status === 'booked' || s.status === 'held';
      }
      return true;
    }).length;
    return {
      session: async () => count,
      then: (resolve, reject) => Promise.resolve(count).then(resolve, reject),
    };
  };

  Seat.deleteMany = async ({ eventId }) => {
    for (let i = seatsStore.length - 1; i >= 0; i -= 1) {
      if (seatsStore[i].eventId.toString() === String(eventId)) {
        seatsStore.splice(i, 1);
      }
    }
  };

  Booking.countDocuments = (query) => {
    const count = bookingsStore.filter((b) => {
      if (query.eventId && b.eventId.toString() !== String(query.eventId)) return false;
      if (query.status && b.status !== query.status) return false;
      return true;
    }).length;
    return {
      session: async () => count,
      then: (resolve, reject) => Promise.resolve(count).then(resolve, reject),
    };
  };

  t.after(() => {
    mongoose.startSession = origStartSession;
    User.findById = origUserFindById;
    Event.create = origEventCreate;
    Event.find = origEventFind;
    Event.countDocuments = origEventCount;
    Event.findById = origEventFindById;
    Event.deleteOne = origEventDeleteOne;
    Seat.insertMany = origSeatInsertMany;
    Seat.aggregate = origSeatAggregate;
    Seat.countDocuments = origSeatCount;
    Seat.deleteMany = origSeatDeleteMany;
    Booking.countDocuments = origBookingCount;
  });

  const srv = await startTestServer();
  t.after(async () => srv.close());

  const validEventPayload = {
    title: 'React Summit Live',
    description: 'Full day of modern React architecture talks and workshops.',
    category: 'Conferences',
    venue: 'Grand Metro Hall',
    address: '100 Main Street, Downtown',
    date: '2026-12-28T00:00:00.000Z',
    startTime: '09:30',
    image: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87',
    price: 50,
    totalSeats: 9999, // Must be ignored by backend
    layoutConfig: {
      rows: 3,
      seatsPerRow: 4,
      vipRows: 1,
      premiumRows: 1,
      screenLabel: 'MAIN STAGE',
    },
  };

  await t.test('POST /api/events rejects unauthenticated and non-admin requests', async () => {
    const noAuth = await fetch(`${srv.baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validEventPayload),
    });
    assert.equal(noAuth.status, 401);

    const customerRes = await fetch(`${srv.baseUrl}/api/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerToken}`,
      },
      body: JSON.stringify(validEventPayload),
    });
    assert.equal(customerRes.status, 403);
  });

  let createdEventId;
  await t.test('POST /api/events creates event and generates seats atomically', async () => {
    const res = await fetch(`${srv.baseUrl}/api/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(validEventPayload),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.event.totalSeats, 12);
    assert.equal(body.event.seatSummary.availableSeats, 12);
    createdEventId = body.event._id;
    assert.equal(seatsStore.filter((s) => s.eventId.toString() === createdEventId).length, 12);
  });

  await t.test('GET /api/events supports search, category, date, sorting, and pagination', async () => {
    // Add second event in another category/date/price
    await fetch(`${srv.baseUrl}/api/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        ...validEventPayload,
        title: 'Indie Cinema Night',
        category: 'Cinema screenings',
        venue: 'Starlight Theatre',
        date: '2026-12-30T00:00:00.000Z',
        price: 15,
      }),
    });

    const searchVenue = await fetch(`${srv.baseUrl}/api/events?search=Starlight`);
    assert.equal(searchVenue.status, 200);
    const venueData = await searchVenue.json();
    assert.equal(venueData.events.length, 1);
    assert.equal(venueData.events[0].title, 'Indie Cinema Night');

    const filterCatDate = await fetch(
      `${srv.baseUrl}/api/events?category=Conferences&date=2026-12-28`
    );
    const catDateData = await filterCatDate.json();
    assert.equal(catDateData.events.length, 1);
    assert.equal(catDateData.events[0].title, 'React Summit Live');

    const paginated = await fetch(`${srv.baseUrl}/api/events?sort=price_asc&page=1&limit=1`);
    const pageData = await paginated.json();
    assert.equal(pageData.events.length, 1);
    assert.equal(pageData.events[0].price, 15);
    assert.equal(pageData.pagination.total, 2);
    assert.equal(pageData.pagination.totalPages, 2);
    assert.equal(pageData.pagination.hasNextPage, true);
  });

  await t.test('GET /api/events/:id validates ID format and returns 404 when missing', async () => {
    const badId = await fetch(`${srv.baseUrl}/api/events/not-an-object-id`);
    assert.equal(badId.status, 400);

    const missingId = new mongoose.Types.ObjectId().toString();
    const notFound = await fetch(`${srv.baseUrl}/api/events/${missingId}`);
    assert.equal(notFound.status, 404);
  });

  await t.test('PUT & DELETE /api/events/:id block destructive changes when confirmed bookings exist', async () => {
    bookingsStore.push({
      _id: new mongoose.Types.ObjectId(),
      eventId: new mongoose.Types.ObjectId(createdEventId),
      status: 'confirmed',
    });

    const layoutChangeBlocked = await fetch(`${srv.baseUrl}/api/events/${createdEventId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        layoutConfig: { rows: 2, seatsPerRow: 2, vipRows: 0, premiumRows: 0 },
      }),
    });
    assert.equal(layoutChangeBlocked.status, 409);

    const deleteBlocked = await fetch(`${srv.baseUrl}/api/events/${createdEventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(deleteBlocked.status, 409);

    // Non-destructive metadata edit succeeds
    const metadataEdit = await fetch(`${srv.baseUrl}/api/events/${createdEventId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ title: 'React Summit Live - Updated' }),
    });
    assert.equal(metadataEdit.status, 200);
  });

  await t.test('DELETE /api/events/:id deletes eligible event and its seats', async () => {
    const eligibleEvent = eventsStore.find((e) => e.title === 'Indie Cinema Night');
    const delRes = await fetch(`${srv.baseUrl}/api/events/${eligibleEvent._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delRes.status, 200);
    assert.equal(
      seatsStore.filter((s) => s.eventId.toString() === eligibleEvent._id.toString()).length,
      0
    );
  });
});

