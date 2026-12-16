const mongoose = require('mongoose');

const SEAT_STATUSES = ['available', 'held', 'booked'];
const SEAT_CATEGORIES = ['standard', 'premium', 'vip'];

const seatSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event reference is required'],
      index: true,
    },
    seatNumber: {
      type: String,
      required: [true, 'Seat number is required'],
      trim: true,
      uppercase: true,
    },
    row: {
      type: String,
      required: [true, 'Row is required'],
      trim: true,
      uppercase: true,
    },
    category: {
      type: String,
      enum: {
        values: SEAT_CATEGORIES,
        message: `Seat category must be one of: ${SEAT_CATEGORIES.join(', ')}`,
      },
      default: 'standard',
    },
    price: {
      type: Number,
      required: [true, 'Seat price is required'],
      min: [0, 'Seat price cannot be negative'],
    },
    status: {
      type: String,
      enum: {
        values: SEAT_STATUSES,
        message: `Seat status must be one of: ${SEAT_STATUSES.join(', ')}`,
      },
      default: 'available',
    },
    heldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    holdToken: {
      type: String,
      default: null,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Required unique compound index preventing duplicate seat numbers per event
seatSchema.index({ eventId: 1, seatNumber: 1 }, { unique: true });
seatSchema.index({ eventId: 1, status: 1, holdExpiresAt: 1 });
seatSchema.index({ holdToken: 1 });

seatSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

const Seat = mongoose.model('Seat', seatSchema);

module.exports = { Seat, SEAT_STATUSES, SEAT_CATEGORIES };

