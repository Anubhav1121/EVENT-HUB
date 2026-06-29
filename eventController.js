const { db } = require('../database');
const { sendEventAnnouncement } = require('./notificationController');
const { getLanIP, safeJsonParse } = require('../utils/helpers');

// GET /api/events
async function getAll(req, res) {
    try {
        let query = 'SELECT * FROM events WHERE 1=1';
        const params = [];

        // Filters
        if (req.query.category && req.query.category !== 'all') {
            query += ' AND category = ?';
            params.push(req.query.category);
        }
        if (req.query.status) {
            query += ' AND status = ?';
            params.push(req.query.status);
        }
        if (req.query.search) {
            query += ' AND (title LIKE ? OR venue LIKE ? OR description LIKE ?)';
            const search = `%${req.query.search}%`;
            params.push(search, search, search);
        }
        if (req.query.upcoming === 'true') {
            query += ' AND date >= CURDATE()';
        }
        if (req.query.past === 'true') {
            query += ' AND date < CURDATE()';
        }
        if (req.query.organizer) {
            query += ' AND organizer = ?';
            params.push(req.query.organizer);
        }

        query += ' ORDER BY date ASC';

        const [rows] = await db.query(query, params);
        const parsed = rows.map(ev => ({
            ...ev,
            target_branches: safeJsonParse(ev.target_branches),
            target_colleges: safeJsonParse(ev.target_colleges),
            price: parseFloat(ev.price) || 0
        }));
        res.json(parsed);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/events/:id
async function getById(req, res) {
    try {
        const [rows] = await db.query('SELECT * FROM events WHERE id = ?', [req.params.id]);
        if (rows.length === 0) return res.status(404).json({ error: 'Event not found' });
        const ev = rows[0];
        ev.target_branches = safeJsonParse(ev.target_branches);
        ev.target_colleges = safeJsonParse(ev.target_colleges);
        ev.price = parseFloat(ev.price) || 0;

        // Get registration count
        const [regCount] = await db.query('SELECT COUNT(*) as count FROM registrations WHERE event_id = ?', [ev.id]);
        ev.registered_count = regCount[0].count;
        ev.seats_left = Math.max(0, ev.capacity - ev.registered_count);

        // Get waitlist count
        const [waitCount] = await db.query('SELECT COUNT(*) as count FROM waitlist WHERE event_id = ?', [ev.id]);
        ev.waitlist_count = waitCount[0].count;

        // Get average rating
        const [avgRating] = await db.query('SELECT AVG(rating) as avg_rating, COUNT(*) as review_count FROM feedback WHERE event_id = ?', [ev.id]);
        ev.avg_rating = avgRating[0].avg_rating ? parseFloat(avgRating[0].avg_rating).toFixed(1) : null;
        ev.review_count = avgRating[0].review_count;

        res.json(ev);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// POST /api/events
async function create(req, res) {
    try {
        const { title, date, time, venue, capacity, organizer, description, image, category, price, target_branches, target_colleges, course, college } = req.body;
        
        // Support both old and new field names
        const branches = target_branches || (course ? [course] : []);
        const colleges = target_colleges || (college ? [college] : []);

        const [result] = await db.query(
            `INSERT INTO events (title, date, time, venue, capacity, organizer, description, image, category, price, target_branches, target_colleges, course, college)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [title, date, time, venue, capacity, organizer || req.user.username, description || '', image || '',
             category || 'other', price || 0, JSON.stringify(branches), JSON.stringify(colleges), course || null, college || null]
        );

        const eventId = result.insertId;

        // Send notification emails as background task
        const port = process.env.PORT || 3000;
        const lanIP = getLanIP();
        
        setImmediate(() => {
            sendEventAnnouncement({
                id: eventId,
                title, date, time, venue, description,
                target_branches: branches,
                target_colleges: colleges,
                course, college
            }, lanIP, port).catch(err => console.error('Announcement error:', err.message));
        });

        res.json({ success: true, id: eventId });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

// PUT /api/events/:id
async function update(req, res) {
    try {
        const { title, date, time, venue, capacity, description, image, category, price, status, target_branches, target_colleges, course, college } = req.body;

        // Check ownership (organizers can only edit their own events)
        if (req.user.role === 'organizer') {
            const [ev] = await db.query('SELECT organizer FROM events WHERE id = ?', [req.params.id]);
            if (ev.length === 0) return res.status(404).json({ success: false, message: 'Event not found' });
            if (ev[0].organizer !== req.user.username) {
                return res.status(403).json({ success: false, message: 'You can only edit your own events.' });
            }
        }

        const branches = target_branches || (course ? [course] : []);
        const colleges = target_colleges || (college ? [college] : []);

        await db.query(
            `UPDATE events SET title=?, date=?, time=?, venue=?, capacity=?, description=?, image=?,
             category=?, price=?, status=?, target_branches=?, target_colleges=?, course=?, college=? WHERE id=?`,
            [title, date, time, venue, capacity, description || '', image || '',
             category || 'other', price || 0, status || 'approved',
             JSON.stringify(branches), JSON.stringify(colleges), course || null, college || null, req.params.id]
        );
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

// DELETE /api/events/:id
async function remove(req, res) {
    try {
        if (req.user.role === 'organizer') {
            const [ev] = await db.query('SELECT organizer FROM events WHERE id = ?', [req.params.id]);
            if (ev.length === 0) return res.status(404).json({ success: false, message: 'Event not found' });
            if (ev[0].organizer !== req.user.username) {
                return res.status(403).json({ success: false, message: 'You can only delete your own events.' });
            }
        }
        await db.query('DELETE FROM events WHERE id = ?', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/meta/lookups
async function getLookups(req, res) {
    try {
        const [courseRows] = await db.query(`SELECT DISTINCT course FROM students WHERE course IS NOT NULL AND course != '' ORDER BY course`);
        const [collegeRows] = await db.query(`SELECT DISTINCT college FROM students WHERE college IS NOT NULL AND college != '' ORDER BY college`);
        const courses = courseRows.map(r => r.course);
        const colleges = collegeRows.map(r => r.college);
        res.json({ courses, colleges });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getAll, getById, create, update, remove, getLookups };

