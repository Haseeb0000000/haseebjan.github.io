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

The 72-test automated suite covers sales-to-operations links, paise-based quotation maths, duplicate payments/bookings, balances/refunds, consent, access controls, private-file validation, structured AI responses and record pagination. Creation retries reuse a request ID so an interrupted response does not create the same lead twice. A failed CSV batch retains only its remaining rows. A successful save remains successful if the following refresh fails. A stale editor receives a conflict instead of overwriting another employee’s newer changes. Money displays preserve paise.

All sections load records in pages rather than stopping at 1,000. Large workspaces still load into browser memory; server-side search and lazy list paging are a future scaling improvement.

Database migration 003-workflow-integrity.sql adds trigger-only checks for payment status changes, supplier confirmation and linked-record archive protection. Six checks passed against the live database in a transaction that was rolled back, leaving no test financial records. Existing RLS and permissions remain in force.

## Connections still needed

- Automatic website enquiries into CRM: not connected. The website still submits through Formspree. In Leads → Import enquiries, paste the complete structured message received by email or WhatsApp; review the populated editor, check matching contacts and save. This runs locally and never grants marketing consent. CSV remains available.
- Automatic email / WhatsApp sending: not connected. Current flows prepare drafts, copies and manual conversations.
- Payment collection: not connected. Payments is an accounting record, not a checkout.
- Scheduled reminders, live two-way calendar sync and accounting-platform sync: not connected. Calendar downloads are snapshots; follow-up rules run when requested.
- Managed backup restoration and storage-orphan reconciliation: administrative procedures, not buttons in the CRM. Fresh owner-only record backups include archived rows and attachment metadata, but exclude attachment bytes and login credentials. Download active attachments separately; archived attachment recovery requires a storage administrator. See the recovery notes below.

The public preview is separate and uses disposable sample records. It cannot access live customer data or upload files.


## Record recovery notes (20 December 2026)

- Owner: Settings & access → Download record backup. This reads the current team directly from the database, not the browser cache. The JSON schema version 3 preserves IDs, relationships, archive flags, timestamps and database payloads. The attachment inventory lists referenced file paths and sizes, not file bytes. Treat the backup as confidential customer data; keep it in encrypted private storage.
- Use the Documents section to separately download active attachment files. Retain the corresponding attachment inventory. Archived or unreferenced storage objects need administrator handling through the Supabase project. Do not delete apparent orphans without reconciling references and retaining a verified backup.
- Do not import the JSON as CSV or run a bulk restore against the live project. A trusted administrator must validate the schema, user/team mapping, relational IDs, archive state and file integrity in an isolated restoration environment before any production restore. This export is not a point-in-time backup, and restoration is not automated or tested here.
- Supabase migration 20261220133258 (`004-restrict-rls-auto-enable.sql`) removed anonymous/authenticated execution of the internal RLS event-trigger function; verified that the event trigger still enables RLS and no CRM tables lack it. No customer data or existing integration settings changed.
