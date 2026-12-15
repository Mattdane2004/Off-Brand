-- Players who signed in with Google
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,            -- Google account id ("sub")
  name TEXT NOT NULL,
  picture TEXT,
  created_at INTEGER NOT NULL
);

-- Sign-in sessions handed to the browser after Google sign-in
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);

-- One score per player per daily puzzle
CREATE TABLE IF NOT EXISTS daily_scores (
  day TEXT NOT NULL,              -- YYYY-MM-DD (UTC)
  user_id TEXT NOT NULL REFERENCES users(id),
  score REAL NOT NULL,
  rounds TEXT NOT NULL,           -- JSON array of per-round scores
  created_at INTEGER NOT NULL,
  PRIMARY KEY (day, user_id)
);

CREATE INDEX IF NOT EXISTS daily_scores_rank ON daily_scores (day, score DESC);
