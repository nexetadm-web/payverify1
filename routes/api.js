const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const csv = require('csv-parser');
const db = require('../config/db');

// Setup Multer for file uploads (screenshots & CSVs)
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dest = file.fieldname === 'csv' ? 'uploads/csv/' : 'uploads/screenshots/';
        // Ensure directories exist
        fs.mkdirSync(path.join(__dirname, '..', dest), { recursive: true });
        cb(null, dest);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage });

// ----------------------------------------------------
// JWT Middleware
// ----------------------------------------------------
const authenticateJWT = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader) {
        const token = authHeader.split(' ')[1];
        jwt.verify(token, process.env.JWT_SECRET || 'supersecretjwtkey2026', (err, user) => {
            if (err) return res.status(403).json({ error: 'Invalid or expired token' });
            req.user = user;
            next();
        });
    } else {
        res.status(401).json({ error: 'Authorization header missing' });
    }
};

// ----------------------------------------------------
// Student Routes
// ----------------------------------------------------

// Submit Payment Form
router.post('/submit-payment', upload.single('screenshot'), async (req, res) => {
    const { studentName, studentId, course, amount, paymentMethod, transactionId } = req.body;
    const screenshot = req.file ? `/uploads/screenshots/${req.file.filename}` : null;

    if (!studentName || !studentId || !amount || !paymentMethod || !transactionId) {
        return res.status(400).json({ error: 'Please provide all required fields.' });
    }

    try {
        // Ensure student exists (or insert minimal details)
        const [studentRows] = await db.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
        if (studentRows.length === 0) {
            await db.query('INSERT INTO students (student_name, student_id, course) VALUES (?, ?, ?)', [studentName, studentId, course]);
        }

        // Insert payment
        await db.query(`
            INSERT INTO payments (student_id, student_name, course, amount, payment_method, transaction_id, screenshot, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending Verification')
        `, [studentId, studentName, course, amount, paymentMethod, transactionId, screenshot]);

        res.json({ success: true, message: 'Payment submitted successfully. Awaiting verification.' });
    } catch (err) {
        // Handle duplicate transaction_id error (MySQL Error 1062)
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Transaction ID already exists. Duplicate submissions are not allowed.' });
        }
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// ----------------------------------------------------
// Admin Routes
// ----------------------------------------------------

// Admin Login
router.post('/admin/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const [rows] = await db.query('SELECT * FROM admins WHERE username = ?', [username]);
        if (rows.length === 0) {
            return res.status(401).json({ error: 'Invalid username or password' });
        }

        const admin = rows[0];
        const match = await bcrypt.compare(password, admin.password);
        if (match) {
            const token = jwt.sign({ id: admin.id, username: admin.username }, process.env.JWT_SECRET || 'supersecretjwtkey2026', { expiresIn: '12h' });
            res.json({ success: true, token });
        } else {
            res.status(401).json({ error: 'Invalid username or password' });
        }
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Admin Dashboard - Get Payments & Stats
router.get('/admin/payments', authenticateJWT, async (req, res) => {
    try {
        const [payments] = await db.query('SELECT * FROM payments ORDER BY submission_date DESC');

        // Calculate stats
        const total = payments.length;
        const pending = payments.filter(p => p.status === 'Pending Verification').length;
        const verified = payments.filter(p => p.status === 'Verified').length;
        const rejected = payments.filter(p => p.status === 'Rejected').length;

        res.json({
            success: true,
            stats: { total, pending, verified, rejected },
            payments
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Admin - Manual Verify/Reject
router.post('/admin/verify', authenticateJWT, async (req, res) => {
    const { id, status } = req.body;
    if (!['Verified', 'Rejected'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
    }

    try {
        await db.query('UPDATE payments SET status = ? WHERE id = ?', [status, id]);
        res.json({ success: true, message: `Payment ${status.toLowerCase()} successfully.` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Admin - Upload CSV & Auto Match
router.post('/admin/upload-csv', authenticateJWT, upload.single('csv'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No CSV file uploaded' });

    const results = [];
    const filePath = req.file.path;

    // Parse CSV
    fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (data) => results.push(data))
        .on('end', async () => {
            let matchesFound = 0;
            try {
                // Determine CSV structure (Headers can be Transaction ID, TID, Amount, etc.)
                // Expecting exactly or loosely 'transaction_id' or similar. We'll find dynamically.
                const headers = Object.keys(results[0] || {}).map(k => k.toLowerCase().trim());

                let tidKey = Object.keys(results[0]).find(k => k.toLowerCase().includes('transaction') || k.toLowerCase().includes('tid') || k.toLowerCase().includes('id'));
                let amountKey = Object.keys(results[0]).find(k => k.toLowerCase().includes('amount') || k.toLowerCase().includes('rs') || k.toLowerCase().includes('paid'));

                if (!tidKey) {
                    return res.status(400).json({ error: 'Could not detect Transaction ID column in CSV' });
                }

                for (const row of results) {
                    const tid = row[tidKey];
                    const amount = amountKey ? row[amountKey] : 0;

                    if (tid) {
                        const cleanTid = tid.toString().trim();
                        // Insert into transactions ignoring duplicates
                        await db.query('INSERT IGNORE INTO transactions (transaction_id, amount, matched) VALUES (?, ?, ?)', [cleanTid, amount, true]);

                        // Auto Match with Pending Payments
                        const [updateResult] = await db.query('UPDATE payments SET status = ? WHERE transaction_id = ? AND status = ?', ['Verified', cleanTid, 'Pending Verification']);
                        if (updateResult.affectedRows > 0) {
                            matchesFound++;
                        }
                    }
                }

                // Cleanup temp file
                fs.unlinkSync(filePath);

                res.json({ success: true, message: `CSV processed. ${matchesFound} payments auto-verified!` });
            } catch (err) {
                console.error(err);
                res.status(500).json({ error: 'Error processing CSV data' });
            }
        });
});

// Admin - Export Verified Payments to CSV
router.get('/admin/export', authenticateJWT, async (req, res) => {
    try {
        const [payments] = await db.query('SELECT student_name, student_id, course, amount, payment_method, transaction_id, status, submission_date FROM payments WHERE status = "Verified"');

        if (payments.length === 0) {
            return res.status(404).json({ error: 'No verified payments to export' });
        }

        const json2csv = require('csv-parser'); // Just mimicking CSV generation simply
        const headers = Object.keys(payments[0]).join(',') + '\n';
        const rows = payments.map(p =>
            `"${p.student_name}","${p.student_id}","${p.course}",${p.amount},"${p.payment_method}","${p.transaction_id}","${p.status}","${p.submission_date}"`
        ).join('\n');

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=verified_payments.csv');
        res.send(headers + rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
