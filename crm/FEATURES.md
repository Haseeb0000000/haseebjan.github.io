# Holiday Host CRM — working features and connections

Last workflow audit: 19 December 2026; improvements on 20 December 2026. Private application: https://holiday-host-crm.holidayhost07.workers.dev/

## Daily workflow

1. Add a lead manually, paste the structured website enquiry message to review and save, or import a reviewed CSV (up to 50 rows). Filter by source, priority, owner and next step. Duplicate-contact hints retain separate journeys.
2. Record conversations and travel preferences. Set dated follow-ups or generate recommended tasks on demand. Tasks are not scheduled outbound messages.
3. Build a day-by-day itinerary from 31 website routes, manually, or with Gemini. Review it before sharing. Ready-to-share changes create a new draft version; copied text and customer PDFs exclude internal notes and include recorded meals/transfers.
4. Prepare a quotation with costs, markup, discount, tax, validity and customer terms. Customer PDFs show the package total; sent or accepted costing changes become a new draft revision.
5. Create a pending booking from an accepted quote. Check supplier arrangements before moving to Confirmed, Travelling or Completed.
6. Record and verify receipts, refunds and supplier payments against actual payment records. The CRM does not collect money. Verified entries cannot be returned to pending; voids require reasons and replacements remain separate.
7. Arrange rooms, vehicles, pickups and activities. Generate non-duplicate checklists and print confirmation vouchers for confirmed arrangements.
8. Keep document checklists and private PDF/JPEG/PNG/WebP attachments, up to 8 MB each. Downloads use short-lived signed links; no public bucket. Stored files cannot be overwritten through this UI.
9. Use the calendar, source/conversion reports, templates, consent-based campaign drafts, search, CSV exports and private owner-only backups with active and archived records and an attachment inventory.

## Access

Owner-only employee management is live. The owner can invite staff, choose none/view/edit access per work area, and suspend access. Staff cannot grant permissions, modify the owner, or access owner-only financial administration. Suspended sessions are rejected on the next request. Read-only staff can inspect their permitted records and customer previews without save controls. Invitation links are private; share each only with its intended employee. Email delivery depends on Supabase email configuration.

## Assistant

Record summaries, daily briefings, quote checks and supplier comparisons are calculated locally and consume no AI allowance. Gemini handles itinerary, reply, follow-up, packing, honest-review-request, campaign, translation, extraction and travel-question drafts. Stored customer names, contact fields, private notes and financial records are excluded from Gemini requests. Enter only non-sensitive travel instructions. Google's free tier may use prompts to improve its products. No paid fallback or automatic retry is used.

## Reliability checks

The 80-test automated suite covers sales-to-operations links, paise-based quotation maths, duplicate payments/bookings, balances/refunds, consent, access controls, private-file validation, structured AI responses and record pagination. Creation retries reuse a request ID so an interrupted response does not create the same lead twice. A failed CSV batch retains only its remaining rows. A successful save remains successful if the following refresh fails. A stale editor receives a conflict instead of overwriting another employee’s newer changes. Money displays preserve paise.

All sections load records in pages rather than stopping at 1,000. Large workspaces still load into browser memory; server-side search and lazy list paging are a future scaling improvement.

Database migration 003-workflow-integrity.sql adds trigger-only checks for payment status changes, supplier confirmation and linked-record archive protection. Six checks passed against the live database in a transaction that was rolled back, leaving no test financial records. Existing RLS and permissions remain in force.

## Connections still needed

- Website enquiries: a private Cloudflare D1 inbox receives verified submissions automatically; open Leads → Import enquiries → Open website inbox to review and add them to Leads. Formspree notifications and WhatsApp/email fallback remain, as does manual message import. Review matching contacts before creating a separate trip. Marketing consent is never granted from a website enquiry.
- Automatic email / WhatsApp sending: not connected. Current flows prepare drafts, copies and manual conversations.
- Payment collection: not connected. Payments is an accounting record, not a checkout.
- Scheduled reminders, live two-way calendar sync and accounting-platform sync: not connected. Calendar downloads are snapshots; follow-up rules run when requested.
- Managed backup restoration and storage-orphan reconciliation: administrative procedures, not buttons in the CRM. Record-only exports remain available. The full owner backup also contains referenced active and archived file bytes, SHA-256 checksums and pending website inbox entries, without sign-in credentials. Limited to 100 files / 16 MB file bytes and 500 pending entries. Restoring the data still requires a trusted administrator; no production restore is automated.

The public preview is separate and uses disposable sample records. It cannot access live customer data or upload files.


## Record recovery notes (20 December 2026)

- Owner: Settings & access → Download record backup. This reads the current team directly from the database, not the browser cache. The JSON schema version 3 preserves IDs, relationships, archive flags, timestamps and database payloads. The attachment inventory lists referenced file paths and sizes, not file bytes. Treat the backup as confidential customer data; keep it in encrypted private storage.
- Use the Documents section to separately download active attachment files. Retain the corresponding attachment inventory. Archived or unreferenced storage objects need administrator handling through the Supabase project. Do not delete apparent orphans without reconciling references and retaining a verified backup.
- Do not import the JSON as CSV or run a bulk restore against the live project. A trusted administrator must validate the schema, user/team mapping, relational IDs, archive state and file integrity in an isolated restoration environment before any production restore. This export is not a point-in-time backup, and restoration is not automated or tested here.
- Supabase migration 20261220133258 (`004-restrict-rls-auto-enable.sql`) removed anonymous/authenticated execution of the internal RLS event-trigger function; verified that the event trigger still enables RLS and no CRM tables lack it. No customer data or existing integration settings changed.

## Website inbox

The production website sends verified enquiries to the CRM inbox via an origin-restricted, rate-limited endpoint with server-side Turnstile validation (exact hostname and action). The inbox is isolated from Supabase and only lead editors on the designated team can read or import it. The inbox ID becomes the lead ID, so retries cannot duplicate the same delivery. Imported payloads are wiped from the queue after the database save is confirmed. Pending entries must be reviewed; Formspree email delivery stays enabled independently, including if verification is unavailable. The current database record export does not contain pending D1 entries. No new paid plan is needed.

## Portable full backup

Settings & access → Download records and files. This produces schema v4 JSON, including the original bytes of every referenced file (base64) and SHA-256 checksums. No partial file export is called successful. The individual record backup remains available. The inbox snapshot excludes Turnstile tokens and secrets. Verify a downloaded file offline with `node crm/scripts/verify-backup.mjs path/to/full-backup.json`. Restore only in an isolated environment after checking team, authentication, references and file mapping; no automatic live restore. Backups are not transactionally point-in-time across the databases. Keep them in encrypted private storage.

## CRM business improvements — 21 December 2026

- Booking records have an explicit optional balance-payment due date; Payments shows verified-ledger outstanding balances (not pending receipts), due/overdue status and a manual customer payment-reminder draft. No payment gateway or automatic debit is introduced.
- Leads and customer profiles offer editable, personalised email/WhatsApp drafts from built-in or team templates; document requests have a dedicated draft. Staff review and send messages themselves. Sample mode cannot open external drafts.
- Reports has per-trip accepted-quote margin estimates excluding tax (not realised accounting profit), actual recorded receipts/refunds and supplier payments, assignment-based employee workload and conversion, plus CSV exports.
- Each lead can link an existing referring customer; customer profiles show linked referrals and completed trips. Loyalty tiers are descriptive, not rewards or monetary entitlements.
- Calendar has individual Google Calendar event drafts using generic titles and dates only, avoiding customer details. User confirms in Google Calendar; no OAuth or live two-way sync.
- Owner reminder endpoint accepts only a separately authenticated daily aggregate; sends a single internal summary to the business Gmail via SMTP2GO, never to customers. D1 records the one-attempt-per-date result; failed or ambiguous sends are not retried automatically. Scheduler is configured separately in Supabase. Private attachment workflow and versioned PDFs remain in place; quotations now also display the existing business logo.

### Staff-reviewed customer email and private upload links
- Send one existing lead's transactional email from the customer message desk after staff explicitly reviews the recipient and text. SMTP2GO acceptance is not proof of arrival. The server uses the recorded lead address, restricts payment reminders to the owner, and reserves at most five customer-send attempts per UTC day. No bulk or automatic customer sending; WhatsApp remains manual.
- Authorized document editors can issue a one-use private 90-minute upload link for an unfilled Requested document. Customers can submit a PDF or permitted image up to 8 MB; the private file is attached as Received only through a staff action. Review the file before setting Verified. Do not request unrelated identity data. An interrupted upload or file uploaded concurrently with a staff attachment may require owner reconciliation; do not create repeat requests blindly.
- D1 migration: apply `database/customer-workflows-d1.sql` before deploying this Worker. Existing tables and records are preserved.

### Dedicated Google Calendar integration (OAuth setup required)
An owner-only Calendar connection desk supports OAuth with `calendar.app.created` and identity verification for holidayhost07@gmail.com. The refresh token is encrypted in D1; the OAuth app secret and encryption key belong in the Worker secret store, never in Git. The separate calendar receives generic all-day event titles and dates only. Apply `database/calendar-sync-d1.sql` and `database/008-calendar-sync.sql`. Configure Google Calendar API and a web OAuth client with redirect URI `https://holiday-host-crm.holidayhost07.workers.dev/api/calendar/callback`, then set `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `CALENDAR_TOKEN_KEY` as secrets. Owner must consent in CRM > Calendar > Google Calendar connection.
After consent, invoke the private snapshot once and verify Google Calendar, then enable the commented hourly pg_cron schedule. Sync covers current through 365 days, at most 250 events and 15 mutations per run. Google date edits are flagged for manual review, not silently imported into business records; existing calendar dates are preserved when disconnected. This is a one-way continuous export with conflict detection, not unrestricted two-way editing. No customer contact details or financial amounts are sent to Google. Google OAuth testing-mode refresh tokens may expire after seven days; long-term deployment requires appropriate consent configuration.

### Private calendar subscription alternative
If OAuth setup is unavailable, the owner can create a revocable read-only private iCalendar subscription from Calendar → Google Calendar connection. Apply `database/calendar-feed-d1.sql` before deploying. The existing signed hourly CRM snapshot updates an active feed, containing only generic all-day dates with hashed stable identifiers (no names, contacts, financial details, or raw CRM record identifiers). Enable the existing hourly cron only once the owner has approved activation and the initial snapshot has succeeded. Copy the link to Google Calendar → Other calendars → From URL; Google refreshes subscriptions at its own cadence. Keep the link private; replacing or revoking it stops access via the old link. OAuth remains optional and is not activated automatically. A previously downloaded or cached calendar may remain visible after revocation. The owner must remove the old subscription from Google Calendar as appropriate.

### Private customer portal
Owner-only Customer portal in Journey planning. Select ready-to-share itinerary, up to three sent/accepted quotes, and/or confirmed booking; optionally include verified customer payment totals. Review the exact read-only snapshot and choose a 7, 14 or 30 day expiry before approving. The copyable bearer link is displayed once; replacement or revocation invalidates the old link. No customer login, automatic notification, live payment collection or internal cost data. Updates require a new approved snapshot. Archive a lead to revoke its link. Database: apply customer-portal-d1.sql to the existing WEBSITE_INBOX D1 database before deployment.

### Trip operations and pre-departure desk
Select a booking in Trip operations to see its seven milestone checks, missing items, open arrangements and issues. Generate missing items for that booking only, preserving legacy checklists. Checklist tasks are internal and never generate service vouchers. Record the actual confirmed hotel/houseboat details (property, check-in/out, rooms and meal plan), transport/pickup details (date/time, pickup/drop, designated driver and approved contact, vehicle and registration), or another confirmed service. Guest voucher preview requires a confirmed/travelling/completed booking, matching guest, supplier reference, confirmed/completed service, and complete relevant fields. Print or save PDF manually after reviewing; internal notes, rates and supplier records are excluded. Existing records and permissions remain intact. No supplier messages, bookings, availability checks or external payments are automatic.

### Guest travel voucher handover
The owner can select up to 20 individually confirmed service vouchers belonging to the selected confirmed booking when creating a private customer portal. A Trip operations shortcut opens the owner portal with the lead and booking selected. Only completed/confirmed, complete customer-facing vouchers are offered; checklist tasks and unrelated arrangements are rejected server-side. The preview includes the exact voucher content, including the approved driver contact and guest instructions. The preview fingerprint also binds the existing link generation so concurrent changes require a fresh review. Existing links remain unchanged until replaced/revoked/expired. Customers can print/save the entire shared plan or one voucher; printable copies cannot be revoked. The owner can copy a guest message containing the private link for manual sharing. No new table, service, automatic messaging or customer data migration.
