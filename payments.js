const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.post('/create-order', authenticateToken, paymentController.createOrder);
router.post('/verify', authenticateToken, paymentController.verifyPayment);
router.get('/my', authenticateToken, paymentController.getMyPayments);
router.get('/', authenticateToken, requireRole('admin'), paymentController.getAllPayments);

module.exports = router;
