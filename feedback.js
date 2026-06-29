const express = require('express');
const router = express.Router();
const feedbackController = require('../controllers/feedbackController');
const { authenticateToken } = require('../middleware/auth');
const { feedbackRules, validate } = require('../middleware/validate');

router.post('/', authenticateToken, feedbackRules, validate, feedbackController.submit);
router.get('/event/:eventId', feedbackController.getByEvent);
router.get('/my', authenticateToken, feedbackController.getMyFeedback);

module.exports = router;
