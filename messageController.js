const { db } = require('../database');

// GET /api/messages
async function getMessages(req, res) {
    try {
        const [rows] = await db.query('SELECT * FROM messages ORDER BY created_at ASC');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getMessages };
