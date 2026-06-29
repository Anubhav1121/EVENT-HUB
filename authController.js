const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { db } = require('../database');
const { JWT_SECRET } = require('../middleware/auth');
const { sendEmail } = require('./notificationController');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '7d';

// POST /api/auth/login
async function login(req, res) {
    try {
        const { username, password, role } = req.body;
        const [rows] = await db.query('SELECT * FROM users WHERE username = ? AND role = ?', [username, role]);

        if (rows.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid credentials.' });
        }

        const user = rows[0];
        const validPassword = await bcrypt.compare(password, user.password);

        if (!validPassword) {
            return res.status(401).json({ success: false, message: 'Invalid credentials.' });
        }

        const token = jwt.sign(
            { username: user.username, role: user.role, name: user.name, email: user.email },
            JWT_SECRET,
            { expiresIn: JWT_EXPIRES }
        );

        // Don't send password back
        const { password: _, ...safeUser } = user;

        res.json({ success: true, token, user: safeUser });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

// POST /api/auth/register
async function register(req, res) {
    try {
        const { username, password, role, name, email, phone, photo, branch, college } = req.body;

        if (role === 'admin') {
            return res.status(400).json({ success: false, message: 'Cannot register as Admin.' });
        }

        const [existing] = await db.query('SELECT username FROM users WHERE username = ?', [username]);
        if (existing.length > 0) {
            return res.status(400).json({ success: false, message: 'Username already exists.' });
        }

        const [emailCheck] = await db.query('SELECT username FROM users WHERE email = ?', [email]);
        if (emailCheck.length > 0) {
            return res.status(400).json({ success: false, message: 'Email already registered.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(
            'INSERT INTO users (username, password, role, name, email, phone, photo, branch, college) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [username, hashedPassword, role, name, email, phone || '', photo || '', branch || '', college || '']
        );

        // Send welcome email
        try {
            await sendEmail(email, 'Welcome to EduFlow! 🎓', `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
                    <h2 style="color:#6366f1">Welcome to EduFlow, ${name}!</h2>
                    <p>Your account has been created successfully.</p>
                    <p><strong>Username:</strong> ${username}</p>
                    <p><strong>Role:</strong> ${role}</p>
                    <p>Log in now to explore events on your campus!</p>
                    <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0">
                    <p style="color:#94a3b8;font-size:12px">EduFlow — College Event Management System</p>
                </div>
            `);
        } catch (e) { /* Email optional */ }

        res.json({ success: true, message: 'Registration successful!' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

// POST /api/auth/forgot-password
async function forgotPassword(req, res) {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

        const [users] = await db.query('SELECT username, name FROM users WHERE email = ?', [email]);
        if (users.length === 0) {
            return res.json({ success: true, message: 'If this email exists, a reset link has been sent.' });
        }

        const user = users[0];
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 3600000); // 1 hour

        await db.query(
            'INSERT INTO password_resets (username, token, expires_at) VALUES (?, ?, ?)',
            [user.username, token, expiresAt]
        );

        try {
            await sendEmail(email, 'EduFlow — Password Reset', `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px">
                    <h2 style="color:#6366f1">Password Reset Request</h2>
                    <p>Hello ${user.name},</p>
                    <p>Your password reset token is:</p>
                    <div style="background:#f1f5f9;padding:15px;border-radius:8px;font-family:monospace;font-size:18px;text-align:center;letter-spacing:2px;margin:20px 0">
                        ${token}
                    </div>
                    <p>This token expires in 1 hour. Copy and paste it in the reset form.</p>
                    <p style="color:#94a3b8;font-size:12px;margin-top:30px">If you didn't request this, ignore this email.</p>
                </div>
            `);
        } catch (e) { /* Email optional */ }

        // In dev mode, return token directly so it works without email
        res.json({
            success: true,
            message: 'If this email exists, a reset link has been sent.',
            ...(process.env.NODE_ENV !== 'production' ? { token, username: user.username } : {})
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

// POST /api/auth/reset-password
async function resetPassword(req, res) {
    try {
        const { token, newPassword } = req.body;
        if (!token || !newPassword) {
            return res.status(400).json({ success: false, message: 'Token and new password are required.' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
        }

        const [resets] = await db.query(
            'SELECT * FROM password_resets WHERE token = ? AND used = FALSE AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
            [token]
        );

        if (resets.length === 0) {
            return res.status(400).json({ success: false, message: 'Invalid or expired reset token.' });
        }

        const reset = resets[0];
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        await db.query('UPDATE users SET password = ? WHERE username = ?', [hashedPassword, reset.username]);
        await db.query('UPDATE password_resets SET used = TRUE WHERE id = ?', [reset.id]);

        res.json({ success: true, message: 'Password reset successfully! Please login with your new password.' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

module.exports = { login, register, forgotPassword, resetPassword };
