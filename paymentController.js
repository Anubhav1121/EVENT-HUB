const { db } = require('../database');
const crypto = require('crypto');
const { sendEmail } = require('./notificationController');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

let razorpayInstance = null;

// Initialize Razorpay only if keys are set
function getRazorpay() {
    if (razorpayInstance) return razorpayInstance;
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || keyId === 'rzp_test_DEMO_KEY' || !keySecret || keySecret === 'DEMO_SECRET') {
        return null; // Demo mode
    }
    try {
        const Razorpay = require('razorpay');
        razorpayInstance = new Razorpay({ key_id: keyId, key_secret: keySecret });
        return razorpayInstance;
    } catch (e) {
        return null;
    }
}

// POST /api/payments/create-order
async function createOrder(req, res) {
    try {
        const { event_id } = req.body;
        const username = req.user.username;

        const [events] = await db.query('SELECT * FROM events WHERE id = ?', [event_id]);
        if (events.length === 0) return res.status(404).json({ success: false, message: 'Event not found' });

        const event = events[0];
        const amount = parseFloat(event.price) || 0;

        if (amount <= 0) {
            return res.status(400).json({ success: false, message: 'This event is free. No payment needed.' });
        }

        // Check already registered
        const [existing] = await db.query('SELECT id FROM registrations WHERE event_id = ? AND username = ?', [event_id, username]);
        if (existing.length > 0) return res.status(400).json({ success: false, message: 'Already registered.' });

        const razorpay = getRazorpay();

        if (razorpay) {
            // Real Razorpay order
            const order = await razorpay.orders.create({
                amount: Math.round(amount * 100), // in paise
                currency: 'INR',
                receipt: `evt_${event_id}_${username}_${Date.now()}`,
                notes: { event_id: String(event_id), username, event_title: event.title }
            });

            // Store pending payment
            await db.query(
                'INSERT INTO payments (username, event_id, amount, razorpay_order_id, status) VALUES (?, ?, ?, ?, ?)',
                [username, event_id, amount, order.id, 'pending']
            );

            return res.json({
                success: true,
                order_id: order.id,
                amount: amount,
                currency: 'INR',
                key_id: process.env.RAZORPAY_KEY_ID,
                event_title: event.title,
                user: req.user
            });
        } else {
            // DEMO MODE: simulate payment
            const demoOrderId = 'demo_order_' + Date.now();
            const demoTxnId = 'demo_txn_' + crypto.randomBytes(8).toString('hex');

            await db.query(
                'INSERT INTO payments (username, event_id, amount, razorpay_order_id, transaction_id, status) VALUES (?, ?, ?, ?, ?, ?)',
                [username, event_id, amount, demoOrderId, demoTxnId, 'pending']
            );

            return res.json({
                success: true,
                demo_mode: true,
                order_id: demoOrderId,
                transaction_id: demoTxnId,
                amount: amount,
                currency: 'INR',
                event_title: event.title,
                message: 'Demo mode: Click "Confirm Payment" to simulate a successful payment.'
            });
        }
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

// POST /api/payments/verify
async function verifyPayment(req, res) {
    try {
        const { event_id, order_id, razorpay_payment_id, razorpay_signature, demo } = req.body;
        const username = req.user.username;

        if (demo) {
            // Demo mode verification
            const [payments] = await db.query(
                'SELECT * FROM payments WHERE razorpay_order_id = ? AND username = ? AND status = ?',
                [order_id, username, 'pending']
            );
            if (payments.length === 0) return res.status(400).json({ success: false, message: 'Payment not found.' });

            const payment = payments[0];
            await db.query('UPDATE payments SET status = ?, transaction_id = ? WHERE id = ?',
                ['success', payment.transaction_id || ('demo_' + Date.now()), payment.id]);

            // Register user
            await db.query('INSERT INTO registrations (event_id, username) VALUES (?, ?)', [event_id, username]);
            const [regRows] = await db.query('SELECT id FROM registrations WHERE event_id = ? AND username = ?', [event_id, username]);
            await db.query('UPDATE payments SET registration_id = ? WHERE id = ?', [regRows[0].id, payment.id]);

            // Remove from waitlist if on it
            await db.query('DELETE FROM waitlist WHERE event_id = ? AND username = ?', [event_id, username]);

            return res.json({
                success: true,
                message: 'Demo payment successful! Registration confirmed.',
                payment_id: payment.id,
                transaction_id: payment.transaction_id
            });
        }

        // Real Razorpay verification
        const razorpay = getRazorpay();
        if (!razorpay) return res.status(500).json({ success: false, message: 'Payment gateway not configured.' });

        const generated_signature = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(order_id + '|' + razorpay_payment_id)
            .digest('hex');

        if (generated_signature !== razorpay_signature) {
            await db.query('UPDATE payments SET status = ? WHERE razorpay_order_id = ?', ['failed', order_id]);
            return res.status(400).json({ success: false, message: 'Payment verification failed.' });
        }

        // Update payment
        await db.query(
            'UPDATE payments SET status = ?, razorpay_payment_id = ?, razorpay_signature = ?, transaction_id = ? WHERE razorpay_order_id = ?',
            ['success', razorpay_payment_id, razorpay_signature, razorpay_payment_id, order_id]
        );

        // Register user
        await db.query('INSERT IGNORE INTO registrations (event_id, username) VALUES (?, ?)', [event_id, username]);
        const [regRows] = await db.query('SELECT id FROM registrations WHERE event_id = ? AND username = ?', [event_id, username]);
        if (regRows.length > 0) {
            await db.query('UPDATE payments SET registration_id = ? WHERE razorpay_order_id = ?', [regRows[0].id, order_id]);
        }

        // Remove from waitlist
        await db.query('DELETE FROM waitlist WHERE event_id = ? AND username = ?', [event_id, username]);

        // Send payment confirmation email
        try {
            const [user] = await db.query('SELECT email, name FROM users WHERE username = ?', [username]);
            const [ev] = await db.query('SELECT title, date, time, venue FROM events WHERE id = ?', [event_id]);
            if (user.length > 0 && user[0].email && ev.length > 0) {
                await sendEmail(user[0].email, `Payment Confirmed — ${ev[0].title}`, `
                    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
                        <h2 style="color:#10b981">💳 Payment Successful!</h2>
                        <p>Hello ${user[0].name},</p>
                        <p>Your payment for <strong>${ev[0].title}</strong> has been confirmed.</p>
                        <p><strong>Transaction ID:</strong> ${razorpay_payment_id}</p>
                        <p>You can download your receipt from the dashboard.</p>
                    </div>
                `);
            }
        } catch (e) { /* */ }

        res.json({
            success: true,
            message: 'Payment verified and registration confirmed!',
            payment_id: razorpay_payment_id
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.json({ success: true, message: 'Already registered.' });
        }
        res.status(500).json({ success: false, error: err.message });
    }
}

// GET /api/payments/my
async function getMyPayments(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT p.*, e.title as event_title, e.date as event_date, e.venue as event_venue
            FROM payments p
            JOIN events e ON p.event_id = e.id
            WHERE p.username = ?
            ORDER BY p.created_at DESC
        `, [req.user.username]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// GET /api/payments (admin)
async function getAllPayments(req, res) {
    try {
        const [rows] = await db.query(`
            SELECT p.*, e.title as event_title, u.name as user_name
            FROM payments p
            JOIN events e ON p.event_id = e.id
            JOIN users u ON p.username = u.username
            ORDER BY p.created_at DESC
        `);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { createOrder, verifyPayment, getMyPayments, getAllPayments };
