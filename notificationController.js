const nodemailer = require('nodemailer');
const { db } = require('../database');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

let transporter = null;

function getTransporter() {
    if (transporter) return transporter;

    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (!host || !user || !pass) return null;

    transporter = nodemailer.createTransport({
        host,
        port: parseInt(process.env.SMTP_PORT) || 587,
        secure: false,
        auth: { user, pass }
    });
    return transporter;
}

async function sendEmail(to, subject, html) {
    const t = getTransporter();
    if (!t) {
        console.log(`📧 [Skipped] Email to ${to}: ${subject} (SMTP not configured)`);
        return false;
    }

    try {
        await t.sendMail({
            from: process.env.SMTP_FROM || 'noreply@eduflow.com',
            to,
            subject,
            html
        });
        console.log(`📧 Email sent to ${to}: ${subject}`);
        return true;
    } catch (err) {
        console.error(`📧 Email failed to ${to}:`, err.message);
        return false;
    }
}

async function sendEventAnnouncement(event, lanIP, port) {
    const t = getTransporter();
    if (!t) return;

    try {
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

        const [students] = await db.query(`SELECT email FROM students WHERE ${where}`, params);
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const recipients = students.filter(s => s.email && emailRegex.test(s.email)).map(s => s.email);

        if (recipients.length === 0) return;

        const subject = `New Event: ${event.title}`;
        const registerLink = `http://${lanIP}:${port}/dashboard.html?event=${event.id}`;
        const html = `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px">
                <h2 style="color:#6366f1">New Event Announced! 🎊</h2>
                <p>Hello! A new event has been created that matches your profile.</p>
                <div style="background:#f8fafc;padding:15px;border-radius:8px;margin:20px 0">
                    <h3 style="margin:0;color:#1e293b">${event.title}</h3>
                    <p style="margin:10px 0;color:#64748b">📅 ${event.date} • 📍 ${event.venue}</p>
                    <p style="color:#475569">${event.description || 'No description provided.'}</p>
                </div>
                <a href="${registerLink}" style="display:inline-block;background:#6366f1;color:white;padding:12px 24px;text-decoration:none;border-radius:8px;font-weight:bold">View Event & Register</a>
                <p style="color:#94a3b8;font-size:12px;margin-top:30px">EduFlow — College Event Management System</p>
            </div>
        `;

        await t.sendMail({
            from: process.env.SMTP_FROM || 'noreply@eduflow.com',
            bcc: recipients.join(','),
            subject,
            html
        });
        console.log(`📧 Notification sent to ${recipients.length} students for event: ${event.title}`);
    } catch (err) {
        console.error('📧 Mass email failed:', err.message);
    }
}

module.exports = { sendEmail, sendEventAnnouncement };

