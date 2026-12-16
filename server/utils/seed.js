const crypto = require('crypto');
const { connectDB, disconnectDB } = require('../config/db');
const { env } = require('../config/env');
const { User } = require('../models/User');
const { Event } = require('../models/Event');
const { Seat } = require('../models/Seat');
const { Booking } = require('../models/Booking');
const { generateSeatsForEvent } = require('./seatLayout');

const daysFromNow = (days) => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
};

const SAMPLE_EVENTS = [
  {
    title: 'Midnight Horizon: IMAX Premiere Screening',
    description:
      'Experience the sci-fi epic Midnight Horizon in laser IMAX with Dolby Atmos surround sound, director Q&A intro, and commemorative digital ticket.',
    category: 'Cinema screenings',
    venue: 'Starlight IMAX Theatre - Hall 1',
    address: '420 Cinema Boulevard, Downtown',
    date: daysFromNow(5),
    startTime: '19:30',
    image:
      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1200&q=80',
    price: 18,
    featured: true,
    status: 'upcoming',
    layoutConfig: { rows: 6, seatsPerRow: 10, screenLabel: 'IMAX SCREEN' },
    vipRows: 1,
    premiumRows: 2,
  },
  {
    title: 'Aurora Live: Neon Echoes World Tour',
    description:
      'An electrifying evening of synth-pop and live orchestral arrangements featuring immersive LED stage visuals and acoustic encore sets.',
    category: 'Concerts',
    venue: 'Grand Metro Arena',
    address: '88 Waterfront Parkway, North District',
    date: daysFromNow(12),
    startTime: '20:00',
    image:
      'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
    price: 55,
    featured: true,
    status: 'upcoming',
    layoutConfig: { rows: 7, seatsPerRow: 12, screenLabel: 'MAIN CONCERT STAGE' },
    vipRows: 2,
    premiumRows: 2,
  },
  {
    title: 'Full-Stack React & Real-Time Architecture Workshop',
    description:
      'Hands-on technical workshop covering WebSockets, optimistic locking, distributed state synchronization, and resilient API design.',
    category: 'Workshops',
    venue: 'Innovation Lab Studio B',
    address: '15 Tech Park Avenue, Suite 300',
    date: daysFromNow(8),
    startTime: '10:00',
    image:
      'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1200&q=80',
    price: 35,
    featured: true,
    status: 'upcoming',
    layoutConfig: { rows: 4, seatsPerRow: 8, screenLabel: 'WORKSHOP PODIUM' },
    vipRows: 1,
    premiumRows: 1,
  },
  {
    title: 'Annual Tech & Cultural Fest: Horizon 2026',
    description:
      'Flagship university showcase featuring keynote spotlights, robotics demos, live campus bands, and inter-college cultural finals.',
    category: 'College events',
    venue: 'University Central Auditorium',
    address: '100 Campus Drive, West Wing',
    date: daysFromNow(15),
    startTime: '16:30',
    image:
      'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=1200&q=80',
    price: 12,
    featured: false,
    status: 'upcoming',
    layoutConfig: { rows: 6, seatsPerRow: 10, screenLabel: 'AUDITORIUM STAGE' },
    vipRows: 1,
    premiumRows: 2,
  },
  {
    title: 'AI Systems & Cloud Scalability Seminar',
    description:
      'Deep-dive industry seminar examining fault-tolerant microservices, database ACID guarantees, and low-latency event streaming.',
    category: 'Seminars',
    venue: 'Civic Knowledge Center - Hall A',
    address: '210 Summit Street, Midtown',
    date: daysFromNow(20),
    startTime: '14:00',
    image:
      'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1200&q=80',
    price: 25,
    featured: false,
    status: 'upcoming',
    layoutConfig: { rows: 5, seatsPerRow: 8, screenLabel: 'SEMINAR STAGE' },
    vipRows: 1,
    premiumRows: 1,
  },
  {
    title: 'NextGen Engineering Summit 2026',
    description:
      'Two-track national software engineering conference uniting platform architects, security leads, and frontend pioneers.',
    category: 'Conferences',
    venue: 'Convention Center - Ballroom 2',
    address: '500 Harbor Plaza, Convention District',
    date: daysFromNow(27),
    startTime: '09:00',
    image:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
    price: 85,
    featured: true,
    status: 'upcoming',
    layoutConfig: { rows: 7, seatsPerRow: 10, screenLabel: 'KEYNOTE STAGE' },
    vipRows: 2,
    premiumRows: 2,
  },
  {
    title: 'Sunset Acoustic & Indie Arts Showcase',
    description:
      'Community evening spotlighting independent acoustic performers, spoken word artists, and local visual creators.',
    category: 'General events',
    venue: 'Riverfront Pavilion',
    address: '19 Riverside Walk, Arts Quarter',
    date: daysFromNow(10),
    startTime: '18:00',
    image:
      'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200&q=80',
    price: 20,
    featured: false,
    status: 'upcoming',
    layoutConfig: { rows: 5, seatsPerRow: 8, screenLabel: 'PAVILION STAGE' },
    vipRows: 1,
    premiumRows: 1,
  },
];

const seedDatabase = async () => {
  const forceReset = process.argv.includes('--force');

  if (env.nodeEnv === 'production' && !process.argv.includes('--allow-prod')) {
    throw new Error('Refusing to run demo seed script in production without --allow-prod');
  }

  await connectDB();

  const existingEvents = await Event.countDocuments();
  if (existingEvents > 0 && !forceReset) {
    console.log(
      `Database already contains ${existingEvents} event(s). Re-run with --force to reset sample data safely.`
    );
    return;
  }

  if (forceReset) {
    await Promise.all([
      Booking.deleteMany({}),
      Seat.deleteMany({}),
      Event.deleteMany({}),
      User.deleteMany({
        email: { $in: ['admin@seatmate.demo', 'customer@seatmate.demo'] },
      }),
    ]);
  }

  // Non-production demo accounts for evaluation only
  let adminDoc = await User.findOne({ email: 'admin@seatmate.demo' });
  if (!adminDoc) {
    adminDoc = await User.create({
      name: 'SeatMate Admin',
      email: 'admin@seatmate.demo',
      password: 'AdminDemo!2026',
      role: 'admin',
    });
  }

  let customerDoc = await User.findOne({ email: 'customer@seatmate.demo' });
  if (!customerDoc) {
    customerDoc = await User.create({
      name: 'Alex Rivera',
      email: 'customer@seatmate.demo',
      password: 'CustomerDemo!2026',
      role: 'customer',
    });
  }

  const createdEvents = [];
  for (const item of SAMPLE_EVENTS) {
    const { vipRows, premiumRows, ...eventData } = item;
    const totalSeats = eventData.layoutConfig.rows * eventData.layoutConfig.seatsPerRow;

    const event = await Event.create({
      ...eventData,
      totalSeats,
    });

    const seats = generateSeatsForEvent({
      eventId: event._id,
      rows: eventData.layoutConfig.rows,
      seatsPerRow: eventData.layoutConfig.seatsPerRow,
      basePrice: eventData.price,
      vipRows,
      premiumRows,
    });

    await Seat.insertMany(seats);
    createdEvents.push(event);
  }

  // Create one initial sample booking on the first event for demo visibility
  if (createdEvents.length > 0 && customerDoc) {
    const firstEvent = createdEvents[0];
    const sampleSeats = await Seat.find({
      eventId: firstEvent._id,
      seatNumber: { $in: ['B4', 'B5'] },
    });

    if (sampleSeats.length === 2) {
      const seatIds = sampleSeats.map((s) => s._id);
      await Seat.updateMany(
        { _id: { $in: seatIds } },
        { $set: { status: 'booked', heldBy: null, holdToken: null, holdExpiresAt: null } }
      );

      const totalAmount = sampleSeats.reduce((sum, s) => sum + s.price, 0);
      await Booking.create({
        userId: customerDoc._id,
        eventId: firstEvent._id,
        seats: sampleSeats.map((s) => ({
          seatId: s._id,
          seatNumber: s.seatNumber,
          row: s.row,
          category: s.category,
          price: s.price,
        })),
        totalAmount,
        bookingReference: `SM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status: 'confirmed',
      });
    }
  }

  console.log(`Seeded ${createdEvents.length} events, seat layouts, demo users, and sample booking.`);
};

if (require.main === module) {
  seedDatabase()
    .then(async () => {
      await disconnectDB();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('Seed failed:', error.message);
      await disconnectDB();
      process.exit(1);
    });
}

module.exports = { seedDatabase };
