const PDFDocument = require('pdfkit');
const { db } = require('../database');

// GET /api/receipts/:paymentId
async function generateReceipt(req, res) {
    try {
        const [payments] = await db.query(`
            SELECT p.*, e.title as event_title, e.date as event_date, e.time as event_time,
                   e.venue as event_venue, u.name as user_name, u.email as user_email, u.phone as user_phone
            FROM payments p
            JOIN events e ON p.event_id = e.id
            JOIN users u ON p.username = u.username
            WHERE p.id = ?
        `, [req.params.paymentId]);

        if (payments.length === 0) {
            return res.status(404).json({ success: false, message: 'Payment not found.' });
        }

        const payment = payments[0];

        // Only allow owner or admin to download
        if (req.user.role !== 'admin' && req.user.username !== payment.username) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }

        const doc = new PDFDocument({ size: 'A4', margin: 50 });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=receipt_${payment.id}.pdf`);
        doc.pipe(res);

        // Header gradient bar
        doc.rect(0, 0, 595, 8).fill('#6366f1');

        // Logo area
        doc.fontSize(28).fillColor('#6366f1').text('EduFlow', 50, 40, { align: 'left' });
        doc.fontSize(10).fillColor('#94a3b8').text('College Event Management System', 50, 72);

        // Receipt title
        doc.moveDown(2);
        doc.fontSize(20).fillColor('#1e293b').text('Payment Receipt', { align: 'center' });
        doc.moveDown(0.5);
        doc.fontSize(10).fillColor('#64748b').text(`Receipt #${String(payment.id).padStart(6, '0')}`, { align: 'center' });

        // Divider
        doc.moveDown(1);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#e2e8f0').lineWidth(1).stroke();
        doc.moveDown(1);

        // Details table
        const leftCol = 50;
        const rightCol = 250;
        let y = doc.y;

        const details = [
            ['Student Name', payment.user_name],
            ['Email', payment.user_email],
            ['Phone', payment.user_phone || 'N/A'],
            ['Event', payment.event_title],
            ['Event Date', new Date(payment.event_date).toDateString()],
            ['Event Time', payment.event_time],
            ['Venue', payment.event_venue],
            ['Amount Paid', `₹${parseFloat(payment.amount).toFixed(2)}`],
            ['Transaction ID', payment.transaction_id || payment.razorpay_payment_id || 'N/A'],
            ['Payment Method', (payment.payment_method || 'razorpay').toUpperCase()],
            ['Payment Status', payment.status.toUpperCase()],
            ['Payment Date', new Date(payment.created_at).toLocaleString()]
        ];

        details.forEach(([label, value]) => {
            doc.fontSize(10).fillColor('#64748b').text(label + ':', leftCol, y);
            doc.fontSize(10).fillColor('#1e293b').text(String(value), rightCol, y);
            y += 22;
        });

        // Status badge
        doc.moveDown(2);
        const statusColor = payment.status === 'success' ? '#10b981' : '#ef4444';
        doc.rect(200, doc.y, 195, 35).fill(statusColor);
        doc.fontSize(14).fillColor('#ffffff').text(
            payment.status === 'success' ? '✓  PAYMENT CONFIRMED' : '✗  PAYMENT FAILED',
            200, doc.y - 28, { width: 195, align: 'center' }
        );

        // Footer
        doc.fontSize(8).fillColor('#94a3b8').text(
            'This is a computer-generated receipt and does not require a signature.',
            50, 750, { align: 'center', width: 495 }
        );
        doc.text(`Generated on ${new Date().toLocaleString()} | EduFlow © ${new Date().getFullYear()}`, {
            align: 'center', width: 495
        });

        doc.end();
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
}

module.exports = { generateReceipt };
