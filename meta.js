const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');

router.get('/lookups', eventController.getLookups);

module.exports = router;
