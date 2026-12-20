-- Separate Cloudflare D1 inbox (not Supabase/Postgres).
CREATE TABLE IF NOT EXISTS website_inbox (
 id TEXT PRIMARY KEY,
 token_hash TEXT NOT NULL UNIQUE,
 payload TEXT NOT NULL,
 received_at TEXT NOT NULL,
 imported_at TEXT
);
CREATE INDEX IF NOT EXISTS website_inbox_pending ON website_inbox(imported_at, received_at);
