const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { db } = require('../database');

const PROFILE_UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'profile-images');
fs.mkdirSync(PROFILE_UPLOAD_DIR, { recursive: true });

const allowedImageTypes = new Set(['image/jpeg', 'image/png']);
const allowedImageExts = new Set(['.jpg', '.jpeg', '.png']);

const profileImageStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PROFILE_UPLOAD_DIR),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const safeUsername = req.user.username.replace(/[^a-z0-9_-]/gi, '_');
        cb(null, `${safeUsername}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    }
});

const uploadProfileImage = multer({
    storage: profileImageStorage,
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (!allowedImageTypes.has(file.mimetype) || !allowedImageExts.has(ext)) {
            return cb(new Error('Only JPG, JPEG, and PNG images are allowed.'));
        }
        cb(null, true);
    }
});

async function getSafeProfile(username) {
    const [rows] = await db.query(
        `SELECT username, role, name, email, phone, photo, profile_image, branch, college
         FROM users WHERE username = ?`,
        [username]
    );
    return rows[0] || null;
}

// POST /api/user/profile-image
async function uploadImage(req, res) {
    uploadProfileImage.single('profileImage')(req, res, async (err) => {
        try {
            if (err) {
                const isSizeError = err.code === 'LIMIT_FILE_SIZE';
                return res.status(400).json({
                    success: false,
                    message: isSizeError ? 'Image must be 2MB or smaller.' : err.message
                });
            }
            if (!req.file) return res.status(400).json({ success: false, message: 'Please choose an image to upload.' });

            const imagePath = `/uploads/profile-images/${req.file.filename}`;
            await db.query('UPDATE users SET profile_image = ? WHERE username = ?', [imagePath, req.user.username]);
            const user = await getSafeProfile(req.user.username);
            res.json({ success: true, message: 'Profile image updated.', imagePath, user });
        } catch (uploadErr) {
            res.status(500).json({ success: false, message: uploadErr.message });
        }
    });
}

// DELETE /api/user/profile-image
async function deleteImage(req, res) {
    try {
        await db.query('UPDATE users SET profile_image = NULL WHERE username = ?', [req.user.username]);
        const user = await getSafeProfile(req.user.username);
        res.json({ success: true, message: 'Profile image removed.', user });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

// GET /api/user/profile/:id
async function getProfile(req, res) {
    try {
        const requestedUsername = req.params.id;
        if (req.user.role !== 'admin' && req.user.username !== requestedUsername) {
            return res.status(403).json({ success: false, message: 'You can only view your own profile.' });
        }

        const user = await getSafeProfile(requestedUsername);
        if (!user) return res.status(404).json({ success: false, message: 'Profile not found.' });
        res.json({ success: true, user });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

module.exports = { uploadImage, deleteImage, getProfile };
