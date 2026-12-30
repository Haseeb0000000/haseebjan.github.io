CREATE TABLE IF NOT EXISTS customer_portals (
 team_id TEXT NOT NULL, lead_id TEXT NOT NULL,
 token_hash TEXT UNIQUE, snapshot_json TEXT NOT NULL,
 created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
 PRIMARY KEY(team_id,lead_id)
);
