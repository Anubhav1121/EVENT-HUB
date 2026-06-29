const express = require('express');
const router = express.Router();
const receiptController = require('../controllers/receiptController');
const { authenticateToken } = require('../middleware/auth');

router.get('/:paymentId', authenticateToken, receiptController.generateReceipt);

module.exports = router;
