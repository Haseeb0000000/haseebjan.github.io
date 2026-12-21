-- Separate from customer inbox: only local calendar date and delivery result, no personal data.
CREATE TABLE IF NOT EXISTS owner_reminder_runs (
 day TEXT PRIMARY KEY,
 state TEXT NOT NULL CHECK (state IN ('attempted','accepted','failed'))
);
