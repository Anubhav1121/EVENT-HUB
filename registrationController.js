const { db } = require('../database');
const { sendEmail } = require('./notificationController');

// GET /api/registrations
async function getAll(req, res) {
    try {
        let query = `
            SELECT r.*, e.title as event_title, e.date as event_date, e.time as event_time,
                   e.venue as event_venue, e.price as event_price, e.category as event_category,
                   u.name as user_name, u.email as user_email, u.phone as user_phone,
                   u.photo as user_photo, u.branch as user_branch, u.college as user_college
            FROM registrations r
            JOIN events e ON r.event_id = e.id
            JOIN users u ON r.username = u.username
        `;
        const params = [];

        // Organizers see only their events' registrations
        if (req.user.role === 'organizer') {
            query += ' WHERE e.organizer = ?';
            params.push(req.user.username);
        }

        query += ' ORDER BY r.created_at DESC';
        const [rows] = await db.query(query, params);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/registrations/event/:eventId
async function getByEvent(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT r.*, u.name as user_name, u.email as user_email, u.phone as user_phone,
                   u.branch as user_branch, u.college as user_college
            FROM registrations r
            JOIN users u ON r.username = u.username
            WHERE r.event_id = ?
        `, [req.params.eventId]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/registrations/my
async function getMyRegistrations(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT r.*, e.title as event_title, e.date as event_date, e.time as event_time,
                   e.venue as event_venue, e.price as event_price, e.category as event_category,
                   e.organizer as event_organizer
            FROM registrations r
            JOIN events e ON r.event_id = e.id
            WHERE r.username = ?
            ORDER BY r.created_at DESC
        `, [req.user.username]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function ensureStudent(username) {
    const [existing] = await db.query('SELECT id FROM students WHERE user_username = ?', [username]);
    if (existing.length) return existing[0].id;
    const [userRows] = await db.query('SELECT name, email, branch, college FROM users WHERE username = ?', [username]);
    if (!userRows.length) return null;
    const user = userRows[0];
    const [result] = await db.query('INSERT INTO students (user_username, name, email, course, college) VALUES (?, ?, ?, ?, ?)', [username, user.name, user.email, user.branch || null, user.college || null]);
    return result.insertId;
}

// POST /api/registrations
async function register(req, res) {
    try {
        const { event_id } = req.body;
        const username = req.user.username;

        // Check event exists
        const [eventRows] = await db.query('SELECT * FROM events WHERE id = ?', [event_id]);
        if (eventRows.length === 0) return res.status(404).json({ success: false, message: 'Event not found' });
        const event = eventRows[0];

        // Check already registered
        const [existing] = await db.query('SELECT id FROM registrations WHERE event_id = ? AND username = ?', [event_id, username]);
        if (existing.length > 0) return res.status(400).json({ success: false, message: 'Already registered for this event.' });

        // Ensure student id mapping
        const studentId = await ensureStudent(username);

        // Check capacity
        const [regCount] = await db.query('SELECT COUNT(*) as count FROM registrations WHERE event_id = ?', [event_id]);
        if (regCount[0].count >= event.capacity) {
            // Add to waitlist instead
            const [waitExists] = await db.query('SELECT id FROM waitlist WHERE event_id = ? AND username = ?', [event_id, username]);
            if (waitExists.length > 0) {
                return res.status(400).json({ success: false, message: 'You are already on the waitlist.' });
            }
            await db.query('INSERT INTO waitlist (event_id, username) VALUES (?, ?)', [event_id, username]);

            const [waitPos] = await db.query('SELECT COUNT(*) as pos FROM waitlist WHERE event_id = ? AND created_at <= (SELECT created_at FROM waitlist WHERE event_id = ? AND username = ?)', [event_id, event_id, username]);

            return res.json({
                success: true,
                waitlisted: true,
                position: waitPos[0].pos,
                message: `Event is full. You've been added to the waitlist at position #${waitPos[0].pos}.`
            });
        }

        // If event has a price > 0, require payment first (just mark as pending)
        const price = parseFloat(event.price) || 0;
        if (price > 0) {
            return res.json({
                success: true,
                requires_payment: true,
                amount: price,
                event_id: event.id,
                message: `This event costs ₹${price}. Please complete payment to confirm registration.`
            });
        }

        // Register (free event)
        const [result] = await db.query('INSERT INTO registrations (event_id, username, student_id) VALUES (?, ?, ?)', [event_id, username, studentId]);

        // Send confirmation email
        try {
            const [user] = await db.query('SELECT email, name FROM users WHERE username = ?', [username]);
            if (user.length > 0 && user[0].email) {
                await sendEmail(user[0].email, `Registration Confirmed — ${event.title}`, `
                    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
                        <h2 style="color:#10b981">✅ Registration Confirmed!</h2>
                        <p>Hello ${user[0].name},</p>
                        <p>You have successfully registered for:</p>
                        <div style="background:#f1f5f9;padding:15px;border-radius:8px;margin:15px 0">
                            <h3 style="margin:0;color:#1e293b">${event.title}</h3>
                            <p style="margin:5px 0;color:#64748b">📅 ${event.date} • ⏰ ${event.time} • 📍 ${event.venue}</p>
                        </div>
                        <p style="color:#94a3b8;font-size:12px;margin-top:30px">EduFlow — College Event Management System</p>
                    </div>
                `);
            }
        } catch (e) { /* Email optional */ }

        res.json({ success: true, registration_id: result.insertId, message: 'Registration successful!', student_id: studentId });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ success: false, message: 'Already registered.' });
        res.status(500).json({ success: false, error: err.message });
    }
}


// DELETE /api/registrations/:event_id/:username
async function cancel(req, res) {
    try {
        const { event_id, username } = req.params;

        // Only allow self-cancel or admin cancel
        if (req.user.role === 'student' && req.user.username !== username) {
            return res.status(403).json({ success: false, message: 'Cannot cancel another user\'s registration.' });
        }

        await db.query('DELETE FROM registrations WHERE event_id = ? AND username = ?', [event_id, username]);

        // Auto-promote from waitlist
        const [waitlisted] = await db.query('SELECT * FROM waitlist WHERE event_id = ? ORDER BY created_at ASC LIMIT 1', [event_id]);
        if (waitlisted.length > 0) {
            const promoted = waitlisted[0];
            try {
                await db.query('INSERT INTO registrations (event_id, username) VALUES (?, ?)', [event_id, promoted.username]);
                await db.query('DELETE FROM waitlist WHERE id = ?', [promoted.id]);

                // Notify promoted user
                const [promotedUser] = await db.query('SELECT email, name FROM users WHERE username = ?', [promoted.username]);
                const [ev] = await db.query('SELECT title FROM events WHERE id = ?', [event_id]);
                if (promotedUser.length > 0 && promotedUser[0].email) {
                    try {
                        await sendEmail(promotedUser[0].email, `You're in! — ${ev[0]?.title || 'Event'}`, `
                            <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
                                <h2 style="color:#10b981">🎉 Great News!</h2>
                                <p>Hello ${promotedUser[0].name},</p>
                                <p>A spot opened up and you've been automatically registered for <strong>${ev[0]?.title || 'the event'}</strong>!</p>
                            </div>
                        `);
                    } catch (e) { /* */ }
                }
            } catch (e) { /* Already registered somehow */ }
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/registrations/waitlist/:eventId
async function getWaitlist(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT w.*, u.name as user_name, u.email as user_email
            FROM waitlist w
            JOIN users u ON w.username = u.username
            WHERE w.event_id = ?
            ORDER BY w.created_at ASC
        `, [req.params.eventId]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/registrations/user/:username
async function getByUser(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT r.*, e.title as event_title, e.date as event_date, e.time as event_time, e.venue as event_venue,
                   e.course as event_course, e.college as event_college, e.image as event_image,
                   u.profile_image as user_profile_image, u.photo as user_photo, u.name as user_name
            FROM registrations r 
            JOIN events e ON r.event_id = e.id
            JOIN users u ON r.username = u.username
            WHERE r.username = ?
            ORDER BY r.created_at DESC
        `, [req.params.username]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getAll, getByEvent, getMyRegistrations, getByUser, register, cancel, getWaitlist };

