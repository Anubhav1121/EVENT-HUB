const express = require('express');
const router = express.Router();
const qrController = require('../controllers/qrController');
const { authenticateToken } = require('../middleware/auth');

router.get('/registration/:regId', authenticateToken, qrController.generateQR);
router.post('/verify', authenticateToken, qrController.verifyQR);

module.exports = router;
