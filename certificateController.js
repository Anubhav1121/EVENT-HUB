const PDFDocument = require('pdfkit');
const { db } = require('../database');

// GET /api/certificates/:eventId/:username
async function generateCertificate(req, res) {
    try {
        const { eventId, username } = req.params;

        // Verify registration
        const [regs] = await db.query(`
            SELECT r.*, e.title as event_title, e.date as event_date, e.venue as event_venue,
                   e.organizer, u.name as user_name
            FROM registrations r
            JOIN events e ON r.event_id = e.id
            JOIN users u ON r.username = u.username
            WHERE r.event_id = ? AND r.username = ?
        `, [eventId, username]);

        if (regs.length === 0) {
            return res.status(404).json({ success: false, message: 'Registration not found.' });
        }

        const reg = regs[0];

        // Only past events get certificates
        if (new Date(reg.event_date) >= new Date().setHours(0, 0, 0, 0)) {
            return res.status(400).json({ success: false, message: 'Certificates are available only after the event.' });
        }

        // Only owner or admin
        if (req.user.role !== 'admin' && req.user.username !== username) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40 });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=certificate_${eventId}_${username}.pdf`);
        doc.pipe(res);

        // ── Background ──
        doc.rect(0, 0, 842, 595).fill('#fafbff');

        // ── Decorative border ──
        doc.rect(20, 20, 802, 555).lineWidth(3).strokeColor('#6366f1').stroke();
        doc.rect(28, 28, 786, 539).lineWidth(1).strokeColor('#c7d2fe').stroke();

        // ── Corner ornaments ──
        const corners = [[30, 30], [810, 30], [30, 555], [810, 555]];
        corners.forEach(([x, y]) => {
            doc.circle(x, y, 8).fill('#6366f1');
            doc.circle(x, y, 4).fill('#ffffff');
        });

        // ── Header ──
        doc.fontSize(14).fillColor('#6366f1').text('EduFlow', 0, 55, { align: 'center', width: 842 });
        doc.fontSize(9).fillColor('#94a3b8').text('College Event Management System', 0, 73, { align: 'center', width: 842 });

        // ── Title ──
        doc.moveDown(2);
        doc.fontSize(36).fillColor('#1e293b').text('Certificate of Participation', 0, 110, { align: 'center', width: 842 });

        // ── Decorative line ──
        doc.moveTo(270, 158).lineTo(572, 158).lineWidth(2).strokeColor('#6366f1').stroke();

        // ── Body ──
        doc.fontSize(14).fillColor('#475569').text('This is to certify that', 0, 190, { align: 'center', width: 842 });

        doc.moveDown(1);
        doc.fontSize(30).fillColor('#6366f1').text(reg.user_name, 0, 222, { align: 'center', width: 842 });

        doc.moveDown(1);
        doc.fontSize(14).fillColor('#475569').text('has successfully participated in', 0, 270, { align: 'center', width: 842 });

        doc.moveDown(0.8);
        doc.fontSize(24).fillColor('#1e293b').text(`"${reg.event_title}"`, 0, 300, { align: 'center', width: 842 });

        doc.moveDown(1.5);
        doc.fontSize(12).fillColor('#64748b').text(
            `held on ${new Date(reg.event_date).toDateString()} at ${reg.event_venue}`,
            0, 348, { align: 'center', width: 842 }
        );

        // ── Signatures area ──
        doc.moveDown(4);
        const sigY = 430;

        // Left signature
        doc.moveTo(120, sigY + 20).lineTo(300, sigY + 20).lineWidth(1).strokeColor('#cbd5e1').stroke();
        doc.fontSize(10).fillColor('#475569').text('Event Organizer', 120, sigY + 28, { width: 180, align: 'center' });
        doc.fontSize(9).fillColor('#94a3b8').text(reg.organizer, 120, sigY + 43, { width: 180, align: 'center' });

        // Right signature
        doc.moveTo(542, sigY + 20).lineTo(722, sigY + 20).lineWidth(1).strokeColor('#cbd5e1').stroke();
        doc.fontSize(10).fillColor('#475569').text('College Authority', 542, sigY + 28, { width: 180, align: 'center' });
        doc.fontSize(9).fillColor('#94a3b8').text('EduFlow Administration', 542, sigY + 43, { width: 180, align: 'center' });

        // ── Footer ──
        doc.fontSize(8).fillColor('#cbd5e1').text(
            `Certificate ID: EDUFLOW-${eventId}-${reg.id} | Generated: ${new Date().toLocaleDateString()}`,
            0, 535, { align: 'center', width: 842 }
        );

        doc.end();
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

module.exports = { generateCertificate };
