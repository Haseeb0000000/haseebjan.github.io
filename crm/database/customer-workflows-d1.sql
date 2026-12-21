CREATE TABLE IF NOT EXISTS customer_upload_requests (
 doc_id TEXT PRIMARY KEY, team_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
 object_path TEXT NOT NULL, signed_token TEXT NOT NULL, expires_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('open','uploading','uploaded','failed','revoked','attached')),
 file_name TEXT, media_type TEXT, size INTEGER
);
CREATE TABLE IF NOT EXISTS crm_mail_budget (
 day TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0, customer_attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS customer_mail_attempts (
 request_id TEXT PRIMARY KEY, team_id TEXT NOT NULL, lead_id TEXT NOT NULL,
 created_at INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('attempted','accepted','failed'))
);
CREATE INDEX IF NOT EXISTS customer_mail_lead_time ON customer_mail_attempts(team_id,lead_id,created_at);
CREATE TABLE IF NOT EXISTS crm_mail_tests (day TEXT PRIMARY KEY, state TEXT NOT NULL);
