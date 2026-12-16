const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'seatmate_unit_test_secret_32_characters_min';
process.env.JWT_EXPIRES_IN = '1h';
process.env.SEAT_HOLD_DURATION_MINUTES = '5';

const { createApp } = require('../app');
const { User } = require('../models/User');
const { Event } = require('../models/Event');
const { Seat } = require('../models/Seat');
const { Booking } = require('../models/Booking');
const { signToken } = require('../utils/jwt');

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

test('Milestone 5 Seat Hold & Booking Workflow Tests (mocked DB/session)', async (t) => {
  const userA = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Alice Customer',
    email: 'alice@seatmate.test',
    role: 'customer',
  };
  const userB = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Bob Customer',
    email: 'bob@seatmate.test',
    role: 'customer',
  };
  const adminUser = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Admin User',
    email: 'admin@seatmate.test',
    role: 'admin',
  };

  const tokenA = signToken(userA);
  const tokenB = signToken(userB);
  const adminToken = signToken(adminUser);

  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const eventId = new mongoose.Types.ObjectId();
  const pastEventId = new mongoose.Types.ObjectId();
  const eventsStore = [
    {
      _id: eventId,
      title: 'Live Synth Concert',
      category: 'Concerts',
      venue: 'Metro Arena',
      address: '88 Waterfront',
      date: futureDate,
      startTime: '20:00',
      image: 'https://example.com/concert.jpg',
      totalSeats: 4,
      price: 50,
      status: 'upcoming',
    },
    {
      _id: pastEventId,
      title: 'Past Tech Talk',
      category: 'Seminars',
      venue: 'Old Hall',
      address: '10 Main St',
      date: pastDate,
      startTime: '10:00',
      image: 'https://example.com/talk.jpg',
      totalSeats: 2,
      price: 20,
      status: 'completed',
    },
  ];

  let seatsStore = [
    {
      _id: new mongoose.Types.ObjectId(),
      eventId,
      seatNumber: 'A1',
      row: 'A',
      category: 'vip',
      price: 75,
      status: 'available',
      heldBy: null,
      holdToken: null,
      holdExpiresAt: null,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      eventId,
      seatNumber: 'A2',
      row: 'A',
      category: 'vip',
      price: 75,
      status: 'available',
      heldBy: null,
      holdToken: null,
      holdExpiresAt: null,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      eventId,
      seatNumber: 'B1',
      row: 'B',
      category: 'standard',
      price: 50,
      status: 'available',
      heldBy: null,
      holdToken: null,
      holdExpiresAt: null,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      eventId,
      seatNumber: 'B2',
      row: 'B',
      category: 'standard',
      price: 50,
      status: 'booked',
      heldBy: null,
      holdToken: null,
      holdExpiresAt: null,
    },
  ];

  let bookingsStore = [];

  const matchesCondition = (doc, query) => {
    for (const [key, cond] of Object.entries(query)) {
      if (key === '$or') {
        const anyMatch = cond.some((sub) => matchesCondition(doc, sub));
        if (!anyMatch) return false;
        continue;
      }
      const val = doc[key];
      if (cond && typeof cond === 'object' && !(cond instanceof Date) && !(cond instanceof mongoose.Types.ObjectId)) {
        if ('$in' in cond) {
          const allowed = cond.$in.map((x) => String(x));
          if (!allowed.includes(String(val))) return false;
        }
        if ('$lte' in cond) {
          if (!val || new Date(val).getTime() > new Date(cond.$lte).getTime()) return false;
        }
        if ('$gt' in cond) {
          if (!val || new Date(val).getTime() <= new Date(cond.$gt).getTime()) return false;
        }
      } else {
        if (String(val) !== String(cond)) return false;
      }
    }
    return true;
  };

  const wrapDoc = (doc) => ({
    ...doc,
    toJSON: () => ({ ...doc }),
  });

  const origStartSession = mongoose.startSession;
  const origUserFindById = User.findById;
  const origEventFindById = Event.findById;
  const origSeatFind = Seat.find;
  const origSeatCount = Seat.countDocuments;
  const origSeatFindOneAndUpdate = Seat.findOneAndUpdate;
  const origSeatUpdateMany = Seat.updateMany;
  const origBookingCreate = Booking.create;
  const origBookingFind = Booking.find;
  const origBookingFindById = Booking.findById;
  const origBookingUpdateOne = Booking.updateOne;
  const origBookingCount = Booking.countDocuments;

  const cloneValue = (val) => {
    if (val instanceof mongoose.Types.ObjectId) {
      return new mongoose.Types.ObjectId(val.toString());
    }
    if (val instanceof Date) {
      return new Date(val.getTime());
    }
    if (Array.isArray(val)) {
      return val.map(cloneValue);
    }
    if (val && typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = cloneValue(v);
      }
      return out;
    }
    return val;
  };

  // Transactional snapshot/rollback simulation for mocked tests
  mongoose.startSession = async () => ({
    withTransaction: async (fn) => {
      const seatSnapshot = cloneValue(seatsStore);
      const bookingSnapshot = cloneValue(bookingsStore);
      try {
        return await fn();
      } catch (err) {
        seatsStore = seatSnapshot;
        bookingsStore = bookingSnapshot;
        throw err;
      }
    },
    endSession: async () => {},
  });

  User.findById = async (id) => {
    const match = [userA, userB, adminUser].find((u) => u._id.toString() === String(id)) || null;
    return match ? wrapDoc(match) : null;
  };

  Event.findById = (id) => {
    const match = eventsStore.find((e) => e._id.toString() === String(id)) || null;
    const wrapped = match ? wrapDoc(match) : null;
    return {
      session: async () => wrapped,
      then: (resolve, reject) => Promise.resolve(wrapped).then(resolve, reject),
    };
  };

  Seat.find = (query = {}) => {
    const list = seatsStore.filter((s) => matchesCondition(s, query)).map(wrapDoc);
    return {
      session: async () => list,
      then: (resolve, reject) => Promise.resolve(list).then(resolve, reject),
    };
  };

  Seat.countDocuments = async (query = {}) =>
    seatsStore.filter((s) => matchesCondition(s, query)).length;

  Seat.findOneAndUpdate = async (filter, update) => {
    const match = seatsStore.find((s) => matchesCondition(s, filter));
    if (!match) return null;
    Object.assign(match, update.$set);
    return wrapDoc(match);
  };

  Seat.updateMany = async (filter, update) => {
    let modifiedCount = 0;
    for (const s of seatsStore) {
      if (matchesCondition(s, filter)) {
        Object.assign(s, update.$set);
        modifiedCount += 1;
      }
    }
    return { modifiedCount };
  };

  Booking.create = async (docs) => {
    const created = docs.map((d) => {
      const record = {
        ...d,
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
      };
      bookingsStore.push(record);
      return wrapDoc(record);
    });
    return created;
  };

  Booking.find = (query = {}) => {
    let list = bookingsStore.filter((b) => matchesCondition(b, query));
    const hydrate = (b) => ({
      ...b,
      eventId: eventsStore.find((e) => e._id.toString() === String(b.eventId)) || b.eventId,
      userId: [userA, userB, adminUser].find((u) => u._id.toString() === String(b.userId)) || b.userId,
      toJSON: () => ({ ...b }),
    });
    const chain = {
      populate() {
        return chain;
      },
      sort() {
        list = [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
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
        return Promise.resolve(list.map(hydrate)).then(resolve, reject);
      },
    };
    return chain;
  };

  Booking.findById = (id) => {
    const found = bookingsStore.find((b) => b._id.toString() === String(id)) || null;
    const hydrate = (b, doPopulate) => {
      if (!b) return null;
      if (!doPopulate) return wrapDoc(b);
      return {
        ...b,
        eventId: eventsStore.find((e) => e._id.toString() === String(b.eventId)) || b.eventId,
        userId: [userA, userB, adminUser].find((u) => u._id.toString() === String(b.userId)) || b.userId,
        toJSON: () => ({ ...b }),
      };
    };
    let populated = false;
    const chain = {
      populate() {
        populated = true;
        return chain;
      },
      session: async () => hydrate(found, populated),
      then: (resolve, reject) => Promise.resolve(hydrate(found, populated)).then(resolve, reject),
    };
    return chain;
  };

  Booking.updateOne = async (filter, update) => {
    const found = bookingsStore.find((b) => matchesCondition(b, filter));
    if (!found) return { modifiedCount: 0 };
    Object.assign(found, update.$set);
    return { modifiedCount: 1 };
  };

  Booking.countDocuments = async (query = {}) =>
    bookingsStore.filter((b) => matchesCondition(b, query)).length;

  t.after(() => {
    mongoose.startSession = origStartSession;
    User.findById = origUserFindById;
    Event.findById = origEventFindById;
    Seat.find = origSeatFind;
    Seat.countDocuments = origSeatCount;
    Seat.findOneAndUpdate = origSeatFindOneAndUpdate;
    Seat.updateMany = origSeatUpdateMany;
    Booking.create = origBookingCreate;
    Booking.find = origBookingFind;
    Booking.findById = origBookingFindById;
    Booking.updateOne = origBookingUpdateOne;
    Booking.countDocuments = origBookingCount;
  });

  const srv = await startTestServer();
  t.after(async () => srv.close());

  const [seatA1, seatA2, seatB1, seatB2] = seatsStore;

  await t.test('GET /api/events/:id/seats returns ordered seats without leaking hold tokens', async () => {
    const res = await fetch(`${srv.baseUrl}/api/events/${eventId}/seats`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.seats.length, 4);
    assert.deepEqual(
      body.seats.map((s) => s.seatNumber),
      ['A1', 'A2', 'B1', 'B2']
    );
    assert.equal(body.seatSummary.availableSeats, 3);
    assert.equal(body.seatSummary.bookedSeats, 1);
    assert.equal(body.seats[0].holdToken, undefined);
  });

  await t.test('POST /api/events/:id/holds requires auth and rolls back partial hold failures', async () => {
    const unauth = await fetch(`${srv.baseUrl}/api/events/${eventId}/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seatIds: [seatA1._id] }),
    });
    assert.equal(unauth.status, 401);

    // Selecting one available seat (A1) + one booked seat (B2) must fail AND keep A1 available
    const partialFail = await fetch(`${srv.baseUrl}/api/events/${eventId}/holds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ seatIds: [seatA1._id, seatB2._id] }),
    });
    assert.equal(partialFail.status, 409);
    assert.equal(seatA1.status, 'available');
    assert.equal(seatA1.holdToken, null);
  });

  await t.test('Concurrent hold attempts for the same seat allow only one user to win', async () => {
    const [resA, resB] = await Promise.all([
      fetch(`${srv.baseUrl}/api/events/${eventId}/holds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenA}`,
        },
        body: JSON.stringify({ seatIds: [seatB1._id] }),
      }),
      fetch(`${srv.baseUrl}/api/events/${eventId}/holds`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenB}`,
        },
        body: JSON.stringify({ seatIds: [seatB1._id] }),
      }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const winnerBody = resA.status === 201 ? await resA.json() : await resB.json();
    const winnerToken = resA.status === 201 ? tokenA : tokenB;
    const loserToken = resA.status === 201 ? tokenB : tokenA;

    // Loser cannot release winner's hold
    const forbiddenRelease = await fetch(
      `${srv.baseUrl}/api/events/${eventId}/holds/${winnerBody.holdToken}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${loserToken}` },
      }
    );
    assert.equal(forbiddenRelease.status, 403);

    // Winner can release their own hold
    const releaseRes = await fetch(
      `${srv.baseUrl}/api/events/${eventId}/holds/${winnerBody.holdToken}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${winnerToken}` },
      }
    );
    assert.equal(releaseRes.status, 200);
    assert.equal(seatB1.status, 'available');
  });

  await t.test('Expired hold cannot be confirmed and becomes available again', async () => {
    const holdRes = await fetch(`${srv.baseUrl}/api/events/${eventId}/holds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ seatIds: [seatB1._id] }),
    });
    assert.equal(holdRes.status, 201);
    const { holdToken } = await holdRes.json();

    // Simulate hold timeout expiration
    seatB1.holdExpiresAt = new Date(Date.now() - 1000);

    const confirmExpired = await fetch(`${srv.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ eventId, holdToken }),
    });
    assert.equal(confirmExpired.status, 409);
    assert.equal(seatB1.status, 'available');
  });

  let bookingIdA;
  await t.test('POST /api/bookings enforces hold ownership, backend pricing, and transaction rollback', async () => {
    const holdRes = await fetch(`${srv.baseUrl}/api/events/${eventId}/holds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ seatIds: [seatA1._id, seatA2._id] }),
    });
    assert.equal(holdRes.status, 201);
    const { holdToken } = await holdRes.json();

    // User B cannot confirm User A's hold
    const stolenConfirm = await fetch(`${srv.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ eventId, holdToken }),
    });
    assert.equal(stolenConfirm.status, 403);

    // Simulate Booking.create failure mid-transaction -> seats must roll back to 'held'
    const realCreate = Booking.create;
    Booking.create = async () => {
      throw new Error('Simulated DB write error');
    };
    const txFail = await fetch(`${srv.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ eventId, holdToken }),
    });
    assert.equal(txFail.status, 500);
    assert.equal(seatsStore.find((s) => s.seatNumber === 'A1').status, 'held');
    Booking.create = realCreate;

    // Tampered totalAmount in body must be ignored; backend sums 75 + 75 = 150
    const confirmOk = await fetch(`${srv.baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ eventId, holdToken, totalAmount: 1, userId: userB._id }),
    });
    assert.equal(confirmOk.status, 201);
    const bookingBody = await confirmOk.json();
    assert.equal(bookingBody.booking.totalAmount, 150);
    assert.equal(bookingBody.booking.userId.toString(), userA._id.toString());
    assert.match(bookingBody.booking.bookingReference, /^SM-\d{8}-[A-F0-9]{6}$/);
    assert.equal(seatsStore.find((s) => s.seatNumber === 'A1').status, 'booked');
    assert.equal(seatsStore.find((s) => s.seatNumber === 'A2').status, 'booked');
    bookingIdA = bookingBody.booking._id;
  });

  await t.test('Booking history and details are isolated per user', async () => {
    const myA = await fetch(`${srv.baseUrl}/api/bookings/my`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(myA.status, 200);
    const dataA = await myA.json();
    assert.equal(dataA.bookings.length, 1);

    const myB = await fetch(`${srv.baseUrl}/api/bookings/my`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(myB.status, 200);
    const dataB = await myB.json();
    assert.equal(dataB.bookings.length, 0);

    const forbiddenDetail = await fetch(`${srv.baseUrl}/api/bookings/${bookingIdA}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(forbiddenDetail.status, 403);

    const adminDetail = await fetch(`${srv.baseUrl}/api/bookings/${bookingIdA}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminDetail.status, 200);
  });

  await t.test('PATCH /api/bookings/:id/cancel releases seats and rejects unauthorized/duplicate cancels', async () => {
    const forbiddenCancel = await fetch(`${srv.baseUrl}/api/bookings/${bookingIdA}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(forbiddenCancel.status, 403);

    const okCancel = await fetch(`${srv.baseUrl}/api/bookings/${bookingIdA}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(okCancel.status, 200);
    const cancelBody = await okCancel.json();
    assert.equal(cancelBody.booking.status, 'cancelled');
    assert.equal(seatsStore.find((s) => s.seatNumber === 'A1').status, 'available');
    assert.equal(seatsStore.find((s) => s.seatNumber === 'A2').status, 'available');

    // Repeated cancellation rejected safely
    const repeatCancel = await fetch(`${srv.baseUrl}/api/bookings/${bookingIdA}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(repeatCancel.status, 409);

    // Completed/past event cancellation rejected
    const pastBookingId = new mongoose.Types.ObjectId();
    bookingsStore.push({
      _id: pastBookingId,
      userId: userA._id,
      eventId: pastEventId,
      seats: [],
      totalAmount: 20,
      bookingReference: 'SM-PAST-0001',
      status: 'confirmed',
      createdAt: pastDate,
    });
    const pastCancel = await fetch(`${srv.baseUrl}/api/bookings/${pastBookingId}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(pastCancel.status, 409);
  });
});
