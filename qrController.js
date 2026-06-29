const QRCode = require('qrcode');
const { db } = require('../database');

// GET /api/qr/registration/:regId
async function generateQR(req, res) {
    try {
        const [regs] = await db.query(`
            SELECT r.*, e.title as event_title, e.date as event_date, e.time as event_time, e.venue as event_venue,
                   u.name as user_name
            FROM registrations r
            JOIN events e ON r.event_id = e.id
            JOIN users u ON r.username = u.username
            WHERE r.id = ?
        `, [req.params.regId]);

        if (regs.length === 0) return res.status(404).json({ success: false, message: 'Registration not found.' });
        const reg = regs[0];

        if (req.user.role !== 'admin' && req.user.username !== reg.username) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const qrData = JSON.stringify({
            type: 'EDUFLOW_ENTRY',
            registration_id: reg.id,
            event_id: reg.event_id,
            username: reg.username,
            event: reg.event_title,
            name: reg.user_name,
            date: reg.event_date,
            venue: reg.event_venue
        });

        const qrImage = await QRCode.toDataURL(qrData, {
            width: 300,
            margin: 2,
            color: { dark: '#1e293b', light: '#ffffff' }
        });

        res.json({
            success: true,
            qr_code: qrImage,
            registration: {
                id: reg.id,
                event_title: reg.event_title,
                event_date: reg.event_date,
                event_time: reg.event_time,
                venue: reg.event_venue,
                user_name: reg.user_name
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

// POST /api/qr/verify
async function verifyQR(req, res) {
    try {
        const { registration_id, event_id, username } = req.body;

        // Only admin or organizer can verify
        if (req.user.role === 'student') {
            return res.status(403).json({ success: false, message: 'Only organizers and admins can verify QR codes.' });
        }

        const [regs] = await db.query(`
            SELECT r.*, e.title as event_title, u.name as user_name
            FROM registrations r
            JOIN events e ON r.event_id = e.id
            JOIN users u ON r.username = u.username
            WHERE r.id = ? AND r.event_id = ? AND r.username = ?
        `, [registration_id, event_id, username]);

        if (regs.length === 0) {
            return res.json({ success: false, valid: false, message: 'Invalid QR code. Registration not found.' });
        }

        res.json({
            success: true,
            valid: true,
            message: 'Valid entry! ✓',
            registration: {
                user_name: regs[0].user_name,
                event_title: regs[0].event_title,
                registered_at: regs[0].created_at
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

module.exports = { generateQR, verifyQR };
