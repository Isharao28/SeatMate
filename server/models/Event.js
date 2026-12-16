const mongoose = require('mongoose');

const EVENT_CATEGORIES = [
  'Cinema screenings',
  'College events',
  'Workshops',
  'Seminars',
  'Conferences',
  'Concerts',
  'General events',
];

const EVENT_STATUSES = ['upcoming', 'ongoing', 'completed', 'cancelled'];

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [140, 'Title cannot exceed 140 characters'],
    },
    description: {
      type: String,
      required: [true, 'Event description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [3000, 'Description cannot exceed 3000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Event category is required'],
      enum: {
        values: EVENT_CATEGORIES,
        message: `Category must be one of: ${EVENT_CATEGORIES.join(', ')}`,
      },
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
      maxlength: [160, 'Venue cannot exceed 160 characters'],
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
      maxlength: [250, 'Address cannot exceed 250 characters'],
    },
    date: {
      type: Date,
      required: [true, 'Event date is required'],
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      trim: true,
    },
    image: {
      type: String,
      required: [true, 'Event image URL is required'],
      trim: true,
    },
    totalSeats: {
      type: Number,
      required: [true, 'Total seats is required'],
      min: [1, 'Event must have at least 1 seat'],
      max: [2000, 'Total seats cannot exceed 2000'],
    },
    price: {
      type: Number,
      required: [true, 'Base ticket price is required'],
      min: [0, 'Price cannot be negative'],
    },
    status: {
      type: String,
      enum: {
        values: EVENT_STATUSES,
        message: `Status must be one of: ${EVENT_STATUSES.join(', ')}`,
      },
      default: 'upcoming',
    },
    featured: {
      type: Boolean,
      default: false,
    },
    layoutConfig: {
      rows: { type: Number, default: 6, min: 1, max: 26 },
      seatsPerRow: { type: Number, default: 10, min: 1, max: 30 },
      screenLabel: { type: String, default: 'MAIN STAGE / SCREEN', trim: true },
    },
  },
  {
    timestamps: true,
  }
);

eventSchema.index({ category: 1, date: 1 });
eventSchema.index({ status: 1, date: 1 });
eventSchema.index({ title: 'text', description: 'text', venue: 'text', address: 'text' });

eventSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Event = mongoose.model('Event', eventSchema);

module.exports = { Event, EVENT_CATEGORIES, EVENT_STATUSES };

