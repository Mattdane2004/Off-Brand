-- Email and password accounts, alongside Google sign-in
ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN password_hash TEXT;
ALTER TABLE users ADD COLUMN password_salt TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (email);
