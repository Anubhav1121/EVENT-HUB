const express = require('express');
const router = express.Router();
const regController = require('../controllers/registrationController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.get('/', authenticateToken, regController.getAll);
router.get('/my', authenticateToken, regController.getMyRegistrations);
router.get('/event/:eventId', authenticateToken, regController.getByEvent);
router.get('/waitlist/:eventId', authenticateToken, regController.getWaitlist);
router.post('/', authenticateToken, regController.register);
router.get('/user/:username', authenticateToken, regController.getByUser);
router.delete('/:event_id/:username', authenticateToken, regController.cancel);


module.exports = router;
