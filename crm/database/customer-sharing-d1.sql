CREATE TABLE IF NOT EXISTS customer_portal_grants (
 team_id TEXT NOT NULL, lead_id TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(team_id,lead_id)
);
CREATE TABLE IF NOT EXISTS customer_quote_responses (
 token_hash TEXT PRIMARY KEY, team_id TEXT NOT NULL, lead_id TEXT NOT NULL,
 choice INTEGER NOT NULL, quote_json TEXT NOT NULL, accepted_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS customer_quote_responses_lead ON customer_quote_responses(team_id,lead_id,accepted_at);
