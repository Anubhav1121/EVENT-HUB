const path = require('path');
const mysql = require('mysql2');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '.env') });

// Environment-driven configuration with safe defaults for local dev
const {
    DB_HOST = 'localhost',
    DB_PORT = 3306,
    DB_USER = 'root',
    DB_PASSWORD = 'root',
    DB_NAME = 'college_event_db'
} = process.env;

// Step 1: Create a connection WITHOUT database to create the DB first
const initConnection = mysql.createPool({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    waitForConnections: true,
    connectionLimit: 2,
    queueLimit: 0
}).promise();

// Step 2: Main pool WITH database for all app queries
const pool = mysql.createPool({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

const db = pool.promise();

// Auto-initialize: create database + tables + seed data on server start
async function initializeDatabase() {
    try {
        const tryAlter = async (sql) => {
            try {
                await db.query(sql);
            } catch (err) {
                const msg = err.message || '';
                if (!/Duplicate|exists/i.test(msg)) {
                    console.warn('Schema alter skipped:', msg);
                }
            }
        };

        const ensureColumn = async (table, column, definition) => {
            const [cols] = await db.query(
                `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
                [DB_NAME, table, column]
            );
            if (!cols.length) {
                await db.query(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
                console.log(`✅ Added column ${table}.${column}`);
            }
        };

        // Create the database if it doesn't exist
        await initConnection.query('CREATE DATABASE IF NOT EXISTS college_event_db');
        console.log('✅ Database "college_event_db" ensured.');

        // Create tables
        await db.query(`
            CREATE TABLE IF NOT EXISTS users (
                username VARCHAR(50) PRIMARY KEY,
                password VARCHAR(255) NOT NULL,
                role ENUM('admin', 'organizer', 'student') NOT NULL,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(100),
                phone VARCHAR(20),
                photo LONGTEXT,
                profile_image VARCHAR(255),
                branch VARCHAR(50),
                college VARCHAR(100)
            )
        `);
        console.log('✅ Table "users" ensured.');

        // Dedicated students table for easier joins (id based) and lookups
        await db.query(`
            CREATE TABLE IF NOT EXISTS students (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_username VARCHAR(50) UNIQUE,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(100),
                course VARCHAR(100),
                college VARCHAR(100),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_username) REFERENCES users(username) ON DELETE CASCADE
            )
        `);
        console.log('✅ Table "students" ensured.');

        await db.query(`
            CREATE TABLE IF NOT EXISTS events (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(255) NOT NULL,
                description TEXT,
                date DATE NOT NULL,
                time TIME NOT NULL,
                venue VARCHAR(255) NOT NULL,
                capacity INT NOT NULL,
                organizer VARCHAR(50) NOT NULL,
                image LONGTEXT,
                course VARCHAR(100),
                college VARCHAR(100),
                target_branches VARCHAR(255),
                target_colleges VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (organizer) REFERENCES users(username) ON DELETE CASCADE
            )
        `);
        console.log('✅ Table "events" ensured.');

        await db.query(`
            CREATE TABLE IF NOT EXISTS registrations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                username VARCHAR(50) NOT NULL,
                student_id INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
                FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
                FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
                UNIQUE(event_id, username)
            )
        `);
        console.log('✅ Table "registrations" ensured.');

        await db.query(`
            CREATE TABLE IF NOT EXISTS messages (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT,
                text TEXT NOT NULL,
                sender VARCHAR(50) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✅ Table "messages" ensured.');

        await db.query(`
            CREATE TABLE IF NOT EXISTS password_resets (
                id INT AUTO_INCREMENT PRIMARY KEY,
                username VARCHAR(50) NOT NULL,
                token VARCHAR(255) NOT NULL,
                expires_at DATETIME NOT NULL,
                used BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
            )
        `);
        console.log('✅ Table "password_resets" ensured.');

        await db.query(`
            CREATE TABLE IF NOT EXISTS waitlist (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                username VARCHAR(50) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
                FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
                UNIQUE(event_id, username)
            )
        `);
        console.log('✅ Table "waitlist" ensured.');

        await db.query(`
            CREATE TABLE IF NOT EXISTS payments (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                username VARCHAR(50) NOT NULL,
                amount DECIMAL(10, 2) NOT NULL,
                razorpay_order_id VARCHAR(100),
                razorpay_payment_id VARCHAR(100),
                status ENUM('pending', 'success', 'failed') DEFAULT 'pending',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
                FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
            )
        `);
        console.log('✅ Table "payments" ensured.');

        await db.query(`
            CREATE TABLE IF NOT EXISTS feedback (
                id INT AUTO_INCREMENT PRIMARY KEY,
                event_id INT NOT NULL,
                username VARCHAR(50) NOT NULL,
                rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
                comment TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
                FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE,
                UNIQUE(event_id, username)
            )
        `);
        console.log('✅ Table "feedback" ensured.');



        // Safe schema upgrades for existing databases
        await ensureColumn('users', 'profile_image', 'profile_image VARCHAR(255)');
        await ensureColumn('events', 'course', 'course VARCHAR(100)');
        await ensureColumn('events', 'college', 'college VARCHAR(100)');
        await ensureColumn('registrations', 'student_id', 'student_id INT NULL');
        await tryAlter('ALTER TABLE registrations ADD CONSTRAINT fk_reg_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE');
        await tryAlter('ALTER TABLE registrations ADD UNIQUE KEY uniq_event_student (event_id, student_id)');

        // Seed default admin user (hashed password)
        const hashedAdminPass = await bcrypt.hash('admin@123', 10);
        await db.query(`
            INSERT INTO users (username, password, role, name, email) 
            VALUES ('admin', ?, 'admin', 'Site Admin', 'admin@example.com')
            ON DUPLICATE KEY UPDATE password = VALUES(password)
        `, [hashedAdminPass]);

        // Seed default organizer
        const hashedOrgPass = await bcrypt.hash('orgpass', 10);
        await db.query(`
            INSERT INTO users (username, password, role, name, email, phone) 
            VALUES ('org1', ?, 'organizer', 'Organizer One', 'org1@example.com', '9876543210')
            ON DUPLICATE KEY UPDATE password = VALUES(password)
        `, [hashedOrgPass]);

        // Seed default student
        const hashedStudPass = await bcrypt.hash('studpass', 10);
        await db.query(`
            INSERT INTO users (username, password, role, name, email, phone, branch, college) 
            VALUES ('student1', ?, 'student', 'Student One', 'student1@example.com', '9123456789', 'MCA', 'CCSIT')
            ON DUPLICATE KEY UPDATE password = VALUES(password)
        `, [hashedStudPass]);


        // Sync users -> students table
        await db.query(`
            INSERT IGNORE INTO students (user_username, name, email, course, college)
            SELECT username, name, email, branch, college FROM users WHERE role = 'student'
        `);

        console.log('✅ Seed data inserted (admin/org1/student1) & student table synced.');

        // Seed a sample event (only if no events exist)
        const [existingEvents] = await db.query('SELECT COUNT(*) as count FROM events');
        if (existingEvents[0].count === 0) {
            const futureDate = new Date(Date.now() + 7 * 24 * 3600 * 1000);
            const dateStr = futureDate.toISOString().split('T')[0];
            await db.query(`
                INSERT INTO events (title, date, time, venue, capacity, organizer, description, course, college, target_branches, target_colleges)
                VALUES ('Welcome Fest', ?, '10:00:00', 'Main Auditorium', 150, 'org1', 'A grand welcome function for all new students!', 'MCA', 'CCSIT', '["MCA","BCA"]', '["CCSIT"]')
            `, [dateStr]);
            console.log('✅ Sample event "Welcome Fest" created.');
        }

        console.log('\n🎉 Database fully initialized and ready!\n');
    } catch (err) {
        console.error('❌ Database initialization error:', err.message);
        console.error('   Make sure MySQL is running on localhost:3306 with user "root" and password "root".');
        process.exit(1);
    }
}

module.exports = { db, initializeDatabase };

