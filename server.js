const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const http = require('http');
const { Server } = require('socket.io');
const nodemailer = require('nodemailer');
const multer = require('multer');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { db, initializeDatabase } = require('./database');
const { getLanIP } = require('./utils/helpers');

const { authenticateToken, JWT_SECRET } = require('./middleware/auth');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: '*' }
});

// Import Routes
const authRoutes = require('./routes/auth');
const eventRoutes = require('./routes/events');
const regRoutes = require('./routes/registrations');
const paymentRoutes = require('./routes/payments');
const statRoutes = require('./routes/stats');
const feedbackRoutes = require('./routes/feedback');
const certRoutes = require('./routes/certificates');
const qrRoutes = require('./routes/qr');
const receiptRoutes = require('./routes/receipts');
const userRoutes = require('./routes/user');
const metaRoutes = require('./routes/meta');
const messageRoutes = require('./routes/messages');

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Serve uploaded files separately so saved image paths can be used directly in <img src>.
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Serve frontend files using absolute path (works from any working directory)
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// --- ROUTES ---
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/registrations', regRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/stats', statRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/certificates', certRoutes);
app.use('/api/qr', qrRoutes);
app.use('/api/receipts', receiptRoutes);
app.use('/api/user', userRoutes);
app.use('/api/meta', metaRoutes);
app.use('/api/messages', messageRoutes);

// --- LOOKUP / META ---
// Profile and Meta routes moved to routes/user.js and routes/meta.js


// Events related logic moved to controllers/eventController.js



// Registrations and Stats logic moved to controllers/


// Messages logic moved to routes/messages.js

// --- SOCKET.IO LIVE CHAT ---
io.on('connection', (socket) => {
    console.log('💬 User connected to chat:', socket.id);

    // Send last 50 global chat messages
    db.query('SELECT * FROM messages WHERE event_id IS NULL ORDER BY created_at DESC LIMIT 50')
        .then(([rows]) => {
            socket.emit('load_messages', rows.reverse());
        })
        .catch(console.error);

    socket.on('send_message', async (data) => {
        try {
            const { text, sender } = data;
            const [result] = await db.query('INSERT INTO messages (text, sender) VALUES (?, ?)', [text, sender]);
            const newMsg = { id: result.insertId, text, sender, created_at: new Date() };
            io.emit('receive_message', newMsg);
        } catch (err) {
            console.error('Chat error:', err);
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected from chat:', socket.id);
    });
});

// --- EMAIL HELPERS ---
const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASS,
    SMTP_FROM = 'noreply@eduflow.com'
} = process.env;

function getMailer() {
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
    return nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT || 587),
        secure: false,
        auth: { user: SMTP_USER, pass: SMTP_PASS }
    });
}

async function sendEventAnnouncement(event) {
    const transporter = getMailer();
    if (!transporter) {
        console.log('Skipping email: SMTP not configured.');
        return;
    }

    // Fetch eligible students by course + college filters (AND) with fallback to all students
    const targetCourses = new Set(event.target_branches || []);
    if (event.course) targetCourses.add(event.course);
    const coursesArr = Array.from(targetCourses).filter(Boolean);

    const targetColleges = new Set(event.target_colleges || []);
    if (event.college) targetColleges.add(event.college);
    const collegesArr = Array.from(targetColleges).filter(Boolean);

    const params = [];
    let where = '1=1';

    if (coursesArr.length > 0) {
        where += ` AND course IN (${coursesArr.map(() => '?').join(',')})`;
        params.push(...coursesArr);
    }
    if (collegesArr.length > 0) {
        where += ` AND college IN (${collegesArr.map(() => '?').join(',')})`;
        params.push(...collegesArr);
    }

    const [students] = await db.query(`SELECT name, email, course, college FROM students WHERE ${where}`, params);
    
    // Only include syntactically valid email formats
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const recipients = students.filter(s => s.email && emailRegex.test(s.email));
    
    if (recipients.length === 0) {
        console.log('No valid eligible student emails found to notify.');
        return;
    }

    const subject = `New Event: ${event.title}`;
    const registerLink = `http://${getLanIP()}:${PORT}/dashboard.html?event=${event.id}`;
    const html = `
        <p>Hi there,</p>
        <p>A new event has been created for your college/course.</p>
        <table style="border-collapse:collapse">
            <tr><td style="padding:4px 8px"><strong>Title</strong></td><td>${event.title}</td></tr>
            <tr><td style="padding:4px 8px"><strong>Date</strong></td><td>${event.date}</td></tr>
            <tr><td style="padding:4px 8px"><strong>Description</strong></td><td>${event.description || ''}</td></tr>
            <tr><td style="padding:4px 8px"><strong>College</strong></td><td>${event.college || 'All'}</td></tr>
            <tr><td style="padding:4px 8px"><strong>Course</strong></td><td>${event.course || 'All'}</td></tr>
        </table>
        <p style="margin-top:12px">
            <a href="${registerLink}" style="background:#2563eb;color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600">Register Now</a>
        </p>
    `;

    const bccList = recipients.map(r => r.email).join(',');
    
    try {
        await transporter.sendMail({
            from: SMTP_FROM || SMTP_USER,
            bcc: bccList, // Use BCC so students don't see each other's emails
            subject,
            html
        });
        console.log(`Notification email successfully sent to ${recipients.length} students.`);
    } catch (err) {
        console.error('Failed to send mass email:', err.message);
    }
}

// Helpers moved to specific controllers or helpers.js

// --- START SERVER (with DB init) ---
const PORT = process.env.PORT || 3000;

async function startServer() {
    await initializeDatabase();
    server.listen(PORT, '0.0.0.0', () => {
        const LAN_IP = getLanIP();
        console.log(`\n🚀 Server running!`);
        console.log(`   Local  : http://localhost:${PORT}`);
        console.log(`   Network: http://${LAN_IP}:${PORT}  ← share this with other devices on your WiFi\n`);
        console.log('   Default logins:');
        console.log('   Admin    → username: admin    | password: admin@123');
        console.log('   Organizer→ username: org1     | password: orgpass');
        console.log('   Student  → username: student1 | password: studpass\n');
    });
}

startServer();
