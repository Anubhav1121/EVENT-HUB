const express = require('express');
const router = express.Router();
const certController = require('../controllers/certificateController');
const { authenticateToken } = require('../middleware/auth');

router.get('/:eventId/:username', authenticateToken, certController.generateCertificate);

module.exports = router;
