CREATE TABLE IF NOT EXISTS calendar_oauth_states (
 state_hash TEXT PRIMARY KEY, team_id TEXT NOT NULL, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS calendar_connections (
 team_id TEXT PRIMARY KEY, calendar_id TEXT NOT NULL, encrypted_token TEXT NOT NULL,
 connected_at INTEGER NOT NULL, last_sync_at INTEGER, last_status TEXT NOT NULL DEFAULT 'connected',
 conflict_count INTEGER NOT NULL DEFAULT 0, lease_until INTEGER NOT NULL DEFAULT 0
);
