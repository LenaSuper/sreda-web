CREATE TABLE users (
  username TEXT PRIMARY KEY,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  enabled INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX session_user ON sessions(username);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE login_limits (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX login_expiry ON login_limits(expires);
CREATE TABLE roles (
  name TEXT PRIMARY KEY CHECK (name IN ('editor', 'viewer')),
  edit INTEGER NOT NULL CHECK (edit IN (0, 1)),
  publish INTEGER NOT NULL CHECK (publish IN (0, 1) AND publish <= edit)
);
INSERT INTO roles VALUES ('editor', 1, 0), ('viewer', 0, 0);
