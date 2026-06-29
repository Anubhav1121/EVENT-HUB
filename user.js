const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticateToken } = require('../middleware/auth');

router.post('/profile-image', authenticateToken, userController.uploadImage);
router.delete('/profile-image', authenticateToken, userController.deleteImage);
router.get('/profile/:id', authenticateToken, userController.getProfile);

module.exports = router;
