const express = require('express');
const {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
} = require('../controllers/eventController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', getEvents);
router.get('/:id', getEventById);
router.post('/', protect, requireAdmin, createEvent);
router.put('/:id', protect, requireAdmin, updateEvent);
router.delete('/:id', protect, requireAdmin, deleteEvent);

module.exports = router;

