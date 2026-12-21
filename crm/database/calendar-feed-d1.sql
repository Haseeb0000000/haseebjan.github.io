CREATE TABLE IF NOT EXISTS calendar_feeds (
 team_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL,
 snapshot TEXT, snapshot_at INTEGER
);
