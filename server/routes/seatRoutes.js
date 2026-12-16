const express = require('express');
const { getEventSeats, holdSeats, releaseHold } = require('../controllers/seatController');
const { protect, optionalProtect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/:id/seats', optionalProtect, getEventSeats);
router.post('/:id/holds', protect, holdSeats);
router.delete('/:id/holds/:token', protect, releaseHold);

module.exports = router;

