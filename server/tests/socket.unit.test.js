const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { io: ioClient } = require('../../client/node_modules/socket.io-client');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'seatmate_unit_test_secret_32_characters_min';
process.env.JWT_EXPIRES_IN = '1h';

const { createApp } = require('../app');
const { initSocketServer } = require('../socket');
const { User } = require('../models/User');
const { Event } = require('../models/Event');
const { Seat } = require('../models/Seat');
const { Booking } = require('../models/Booking');
const { signToken } = require('../utils/jwt');

const waitForEvent = (socket, eventName, timeoutMs = 2000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event: ${eventName}`));
    }, timeoutMs);

    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(eventName, handler);
  });

test('Milestone 8 Socket.IO Real-Time Seat Room Broadcasts (mocked DB)', async (t) => {
  const userA = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Session One',
    email: 'one@seatmate.test',
    role: 'customer',
  };
  const tokenA = signToken(userA);

  const eventId = new mongoose.Types.ObjectId();
  const otherEventId = new mongoose.Types.ObjectId();
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const eventsStore = [
    {
      _id: eventId,
      title: 'Socket Live Concert',
      category: 'Concerts',
      venue: 'Main Arena',
      address: '100 Arena Way',
      date: futureDate,
      startTime: '20:00',
      image: 'https://example.com/live.jpg',
      totalSeats: 2,
      price: 40,
      status: 'upcoming',
    },
  ];

  const seatsStore = [
    {
      _id: new mongoose.Types.ObjectId(),
      eventId,
      seatNumber: 'A1',
      row: 'A',
      category: 'vip',
      price: 60,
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
      price: 60,
      status: 'booked',
      heldBy: null,
      holdToken: null,
      holdExpiresAt: null,
    },
  ];

  const bookingsStore = [];

  const matchesCondition = (doc, query) => {
    for (const [key, cond] of Object.entries(query)) {
      if (key === '$or') {
        if (!cond.some((sub) => matchesCondition(doc, sub))) return false;
        continue;
      }
      const val = doc[key];
      if (cond && typeof cond === 'object' && !(cond instanceof Date) && !(cond instanceof mongoose.Types.ObjectId)) {
        if ('$in' in cond && !cond.$in.map(String).includes(String(val))) return false;
        if ('$lte' in cond && (!val || new Date(val).getTime() > new Date(cond.$lte).getTime())) return false;
        if ('$gt' in cond && (!val || new Date(val).getTime() <= new Date(cond.$gt).getTime())) return false;
      } else if (String(val) !== String(cond)) {
        return false;
      }
    }
    return true;
  };

  const wrapDoc = (doc) => ({ ...doc, toJSON: () => ({ ...doc }) });

  const origStartSession = mongoose.startSession;
  const origUserFindById = User.findById;
  const origEventFindById = Event.findById;
  const origSeatFind = Seat.find;
  const origSeatCount = Seat.countDocuments;
  const origSeatFindOneAndUpdate = Seat.findOneAndUpdate;
  const origSeatUpdateMany = Seat.updateMany;
  const origBookingCreate = Booking.create;
  const origBookingFindById = Booking.findById;
  const origBookingUpdateOne = Booking.updateOne;

  mongoose.startSession = async () => ({
    withTransaction: async (fn) => fn(),
    endSession: async () => {},
  });
  User.findById = async (id) => (String(id) === String(userA._id) ? wrapDoc(userA) : null);
  Event.findById = (id) => {
    const found = eventsStore.find((e) => String(e._id) === String(id)) || null;
    const wrapped = found ? wrapDoc(found) : null;
    return {
      session: async () => wrapped,
      then: (resolve, reject) => Promise.resolve(wrapped).then(resolve, reject),
    };
  };
  Seat.find = (q = {}) => {
    const list = seatsStore.filter((s) => matchesCondition(s, q)).map(wrapDoc);
    return {
      session: async () => list,
      then: (resolve, reject) => Promise.resolve(list).then(resolve, reject),
    };
  };
  Seat.countDocuments = async (q = {}) => seatsStore.filter((s) => matchesCondition(s, q)).length;
  Seat.findOneAndUpdate = async (filter, update) => {
    const m = seatsStore.find((s) => matchesCondition(s, filter));
    if (!m) return null;
    Object.assign(m, update.$set);
    return wrapDoc(m);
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
  Booking.create = async (docs) =>
    docs.map((d) => {
      const rec = { ...d, _id: new mongoose.Types.ObjectId(), createdAt: new Date() };
      bookingsStore.push(rec);
      return wrapDoc(rec);
    });
  Booking.findById = (id) => {
    const found = bookingsStore.find((b) => String(b._id) === String(id)) || null;
    const chain = {
      populate: () => chain,
      session: async () => (found ? wrapDoc(found) : null),
      then: (resolve, reject) => Promise.resolve(found ? wrapDoc(found) : null).then(resolve, reject),
    };
    return chain;
  };
  Booking.updateOne = async (filter, update) => {
    const found = bookingsStore.find((b) => matchesCondition(b, filter));
    if (!found) return { modifiedCount: 0 };
    Object.assign(found, update.$set);
    return { modifiedCount: 1 };
  };

  const app = createApp();
  const server = http.createServer(app);
  const io = initSocketServer(server, app);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const client1 = ioClient(baseUrl, { transports: ['websocket'] });
  const client2 = ioClient(baseUrl, { transports: ['websocket'] });
  const clientOther = ioClient(baseUrl, { transports: ['websocket'] });

  t.after(async () => {
    client1.disconnect();
    client2.disconnect();
    clientOther.disconnect();
    io.close();
    await new Promise((resolve) => server.close(resolve));
    mongoose.startSession = origStartSession;
    User.findById = origUserFindById;
    Event.findById = origEventFindById;
    Seat.find = origSeatFind;
    Seat.countDocuments = origSeatCount;
    Seat.findOneAndUpdate = origSeatFindOneAndUpdate;
    Seat.updateMany = origSeatUpdateMany;
    Booking.create = origBookingCreate;
    Booking.findById = origBookingFindById;
    Booking.updateOne = origBookingUpdateOne;
  });

  await Promise.all([
    new Promise((resolve) => client1.on('connect', resolve)),
    new Promise((resolve) => client2.on('connect', resolve)),
    new Promise((resolve) => clientOther.on('connect', resolve)),
  ]);

  const joinRoom = (client, id) =>
    new Promise((resolve) => client.emit('join-event', id.toString(), resolve));

  const [j1, j2, jOther] = await Promise.all([
    joinRoom(client1, eventId),
    joinRoom(client2, eventId),
    joinRoom(clientOther, otherEventId),
  ]);
  assert.equal(j1.ok, true);
  assert.equal(j2.ok, true);
  assert.equal(jOther.ok, true);

  let otherRoomReceived = false;
  clientOther.on('seat-held', () => {
    otherRoomReceived = true;
  });

  await t.test('Broadcasts seat-held and seat-released to event room only', async () => {
    const heldPromise1 = waitForEvent(client1, 'seat-held');
    const heldPromise2 = waitForEvent(client2, 'seat-held');

    const holdRes = await fetch(`${baseUrl}/api/events/${eventId}/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ seatIds: [seatsStore[0]._id] }),
    });
    assert.equal(holdRes.status, 201);
    const { holdToken } = await holdRes.json();

    const [ev1, ev2] = await Promise.all([heldPromise1, heldPromise2]);
    assert.deepEqual(ev1.seatNumbers, ['A1']);
    assert.deepEqual(ev2.seatNumbers, ['A1']);
    assert.equal(otherRoomReceived, false);

    const releasedPromise = waitForEvent(client2, 'seat-released');
    const relRes = await fetch(`${baseUrl}/api/events/${eventId}/holds/${holdToken}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(relRes.status, 200);
    const relPayload = await releasedPromise;
    assert.deepEqual(relPayload.seatNumbers, ['A1']);
  });

  await t.test('Does not broadcast when hold fails and broadcasts seat-booked & seat-cancelled on success', async () => {
    let unexpectedBroadcast = false;
    client2.once('seat-held', () => {
      unexpectedBroadcast = true;
    });

    const failHold = await fetch(`${baseUrl}/api/events/${eventId}/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ seatIds: [seatsStore[1]._id] }), // already booked
    });
    assert.equal(failHold.status, 409);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(unexpectedBroadcast, false);

    const holdRes = await fetch(`${baseUrl}/api/events/${eventId}/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ seatIds: [seatsStore[0]._id] }),
    });
    const { holdToken } = await holdRes.json();

    const bookedPromise = waitForEvent(client2, 'seat-booked');
    const bookRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ eventId, holdToken }),
    });
    assert.equal(bookRes.status, 201);
    const { booking } = await bookRes.json();
    const bookedPayload = await bookedPromise;
    assert.deepEqual(bookedPayload.seatNumbers, ['A1']);

    const cancelledPromise = waitForEvent(client2, 'seat-cancelled');
    const cancelRes = await fetch(`${baseUrl}/api/bookings/${booking._id}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(cancelRes.status, 200);
    const cancelledPayload = await cancelledPromise;
    assert.deepEqual(cancelledPayload.seatNumbers, ['A1']);
  });
});

