-- Run this manually only if your existing users table is missing the profile_image column.
ALTER TABLE users ADD COLUMN profile_image VARCHAR(255);
