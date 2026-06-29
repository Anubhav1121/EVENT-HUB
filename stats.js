const express = require('express');
const router = express.Router();
const statsController = require('../controllers/statsController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.get('/', authenticateToken, statsController.getDashboardStats);
router.get('/users', authenticateToken, requireRole('admin'), statsController.getAllUsers);

module.exports = router;
