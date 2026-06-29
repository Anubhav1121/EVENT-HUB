const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Public: browse events
router.get('/', eventController.getAll);
router.get('/:id', eventController.getById);

// Protected: create/update/delete
router.post('/', authenticateToken, requireRole('admin', 'organizer'), eventController.create);
router.put('/:id', authenticateToken, requireRole('admin', 'organizer'), eventController.update);
router.delete('/:id', authenticateToken, requireRole('admin', 'organizer'), eventController.remove);

module.exports = router;

