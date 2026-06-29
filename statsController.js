const { db } = require('../database');

// GET /api/stats
async function getDashboardStats(req, res) {
    try {
        const [users] = await db.query("SELECT COUNT(*) as count FROM users WHERE role != 'admin'");
        const [events] = await db.query('SELECT COUNT(*) as count FROM events');
        const [regs] = await db.query('SELECT COUNT(*) as count FROM registrations');
        const [upcoming] = await db.query('SELECT COUNT(*) as count FROM events WHERE date >= CURDATE()');
        const [students] = await db.query("SELECT COUNT(*) as count FROM users WHERE role = 'student'");
        const [organizers] = await db.query("SELECT COUNT(*) as count FROM users WHERE role = 'organizer'");

        // Revenue
        const [revenue] = await db.query("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'success'");

        // Monthly registration trend
        const [monthlyRegs] = await db.query(`
            SELECT DATE_FORMAT(created_at, '%Y-%m') as month, COUNT(*) as count
            FROM registrations
            WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
            GROUP BY month ORDER BY month ASC
        `);

        // Popular events (top 5)
        const [popularEvents] = await db.query(`
            SELECT e.title, COUNT(r.id) as reg_count
            FROM events e
            LEFT JOIN registrations r ON e.id = r.event_id
            GROUP BY e.id, e.title
            ORDER BY reg_count DESC
            LIMIT 5
        `);

        // Revenue by event
        const [revenueByEvent] = await db.query(`
            SELECT e.title, COALESCE(SUM(p.amount), 0) as revenue
            FROM events e
            LEFT JOIN payments p ON e.id = p.event_id AND p.status = 'success'
            GROUP BY e.id, e.title
            HAVING revenue > 0
            ORDER BY revenue DESC
            LIMIT 5
        `);

        // Category distribution
        const [categoryDist] = await db.query(`
            SELECT category, COUNT(*) as count FROM events GROUP BY category
        `);

        // Registrations per event
        const [regsPerEvent] = await db.query(`
            SELECT e.title, e.capacity, COUNT(r.id) as registered,
                   (SELECT COUNT(*) FROM waitlist w WHERE w.event_id = e.id) as waitlisted
            FROM events e
            LEFT JOIN registrations r ON e.id = r.event_id
            WHERE e.date >= CURDATE()
            GROUP BY e.id, e.title, e.capacity
            ORDER BY registered DESC
        `);

        res.json({
            users: users[0].count,
            events: events[0].count,
            registrations: regs[0].count,
            upcoming: upcoming[0].count,
            students: students[0].count,
            organizers: organizers[0].count,
            total_revenue: parseFloat(revenue[0].total) || 0,
            monthlyRegs,
            popularEvents,
            revenueByEvent,
            categoryDist,
            regsPerEvent
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/stats/users (admin)
async function getAllUsers(req, res) {
    try {
        const [rows] = await db.query('SELECT username, role, name, email, phone, branch, college, created_at FROM users');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getDashboardStats, getAllUsers };
