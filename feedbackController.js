const { db } = require('../database');

// POST /api/feedback
async function submit(req, res) {
    try {
        const { event_id, rating, review } = req.body;
        const username = req.user.username;

        // Verify user was registered for this event
        const [reg] = await db.query('SELECT id FROM registrations WHERE event_id = ? AND username = ?', [event_id, username]);
        if (reg.length === 0) {
            return res.status(400).json({ success: false, message: 'You can only give feedback for events you attended.' });
        }

        // Verify event is in the past
        const [ev] = await db.query('SELECT date FROM events WHERE id = ?', [event_id]);
        if (ev.length === 0) return res.status(404).json({ success: false, message: 'Event not found.' });
        if (new Date(ev[0].date) >= new Date().setHours(0, 0, 0, 0)) {
            return res.status(400).json({ success: false, message: 'Feedback can only be given for past events.' });
        }

        // Check existing feedback
        const [existing] = await db.query('SELECT id FROM feedback WHERE event_id = ? AND username = ?', [event_id, username]);
        if (existing.length > 0) {
            // Update existing
            await db.query('UPDATE feedback SET rating = ?, review = ? WHERE event_id = ? AND username = ?',
                [rating, review || '', event_id, username]);
            return res.json({ success: true, message: 'Feedback updated!' });
        }

        await db.query(
            'INSERT INTO feedback (event_id, username, rating, review) VALUES (?, ?, ?, ?)',
            [event_id, username, rating, review || '']
        );

        res.json({ success: true, message: 'Thank you for your feedback!' });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'You have already given feedback.' });
        }
        res.status(500).json({ success: false, error: err.message });
    }
}

// GET /api/feedback/event/:eventId
async function getByEvent(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT f.*, u.name as user_name
            FROM feedback f
            JOIN users u ON f.username = u.username
            WHERE f.event_id = ?
            ORDER BY f.created_at DESC
        `, [req.params.eventId]);

        // Get average
        const [avg] = await db.query('SELECT AVG(rating) as avg_rating, COUNT(*) as count FROM feedback WHERE event_id = ?', [req.params.eventId]);

        res.json({
            feedback: rows,
            avg_rating: avg[0].avg_rating ? parseFloat(avg[0].avg_rating).toFixed(1) : null,
            total_reviews: avg[0].count
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/feedback/my
async function getMyFeedback(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT f.*, e.title as event_title
            FROM feedback f
            JOIN events e ON f.event_id = e.id
            WHERE f.username = ?
            ORDER BY f.created_at DESC
        `, [req.user.username]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { submit, getByEvent, getMyFeedback };
