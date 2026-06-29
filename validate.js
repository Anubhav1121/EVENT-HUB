const { body, validationResult } = require('express-validator');

// Common validation rules
const loginRules = [
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required'),
    body('role').isIn(['admin', 'organizer', 'student']).withMessage('Invalid role')
];

const registerRules = [
    body('username').trim().isLength({ min: 3, max: 50 }).withMessage('Username must be 3-50 characters'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('role').isIn(['organizer', 'student']).withMessage('Invalid role (cannot register as admin)'),
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required')
];

const eventRules = [
    body('title').trim().notEmpty().withMessage('Title is required'),
    body('date').isDate().withMessage('Valid date is required'),
    body('time').notEmpty().withMessage('Time is required'),
    body('venue').trim().notEmpty().withMessage('Venue is required'),
    body('capacity').isInt({ min: 1 }).withMessage('Capacity must be at least 1')
];

const feedbackRules = [
    body('event_id').isInt().withMessage('Valid event_id is required'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1-5')
];

// Middleware: Check validation result
function validate(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array().map(e => e.msg).join(', '),
            errors: errors.array()
        });
    }
    next();
}

module.exports = { loginRules, registerRules, eventRules, feedbackRules, validate };
