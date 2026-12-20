# Holiday Host CRM continuation — 20 December 2026

The previous 19 December audit remains the record of authenticated live testing. The current continuation verified the deployed public website, CRM sign-in page and disposable preview sections; it did not authenticate as an owner or use real customer records.

## Changes
- Structured website enquiry import opens the existing lead editor for explicit human review. Matching-contact warnings remain available. Invalid/incomplete messages are rejected. The existing Formspree and WhatsApp delivery paths stay unchanged; marketing consent is unchecked. CSV import remains available, with preview state reset when a new CSV is chosen.
- Owner record backup now queries fresh active and archived records for the current team and includes an attachment inventory. Staff receive 403, and replies are not cached. The backup excludes file bytes and sign-in credentials; a complete restoration procedure still requires administrator work.
- Applied the least-privilege RLS function migration to Supabase; verified trigger operation in a rollback transaction and checked that both public-facing roles lack execute privilege and all CRM tables have RLS.

## Checks
72 automated checks passed locally, including the existing 67 and five new import/backup cases. No customer data changed, no messages sent, no credentials rotated and no paid plans enabled. The CRM's existing model and integration configuration remain intact.

## Still to finish
Automatic website intake (Formspree webhooks require upgrading, or build a protected alternative); authorised outbound messaging; payment collection; scheduled reminders; two-way calendar/accounting sync; full attachment backup, orphan reconciliation and tested restore; and server-side paging/search as the team grows. Verify owner-mode workflows with the owner signed in privately and keep sample-mode tests separate.
