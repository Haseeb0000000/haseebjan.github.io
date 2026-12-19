# CRM workflow audit — 19 December 2026

Private CRM: https://holiday-host-crm.holidayhost07.workers.dev/

## Fixes shipped

- Daily briefing opens a working record-based report. Summary, quotation checks and hotel comparisons run locally without consuming Gemini quota.
- Reply, follow-up, packing, review-request, campaign, translation, message-extraction and travel-question drafting use the existing travel-only Gemini connection. Itinerary drafting retains its structured validation.
- Private attachments enabled after checking the private bucket and access policies. Validated PDF/JPEG/PNG/WebP files are limited to 8 MB. Uploads preserve the earlier version; downloads use short-lived signed links.
- Creation retries reuse a request ID. Partial CSV imports retain only remaining rows. A successful save is not reported as failed if its subsequent refresh is interrupted.
- Stale edits cannot overwrite a newer saved record. Record loads paginate past the former 1,000-row limit.
- Money displays preserve paise. Customer quotation previews include validity dates. Copied itineraries retain routes, meals and transfers without internal notes.
- Read-only employees can inspect permitted records without save controls. Owner-only administration and current membership checks remain enforced.
- Verified payments cannot return to Pending; voided payments cannot reactivate. Supplier confirmation is required before a booking becomes Confirmed, Travelling or Completed.
- Linked leads, quotations, bookings and suppliers cannot be archived in a way that breaks existing records. An accepted quote stays accepted while an active booking uses it.
- Mobile header controls separated; phone form fields and tap targets enlarged. Background scrolling is locked while a dialog is open.

## Evidence

- **67 automated checks passed:** sales-to-operations API workflow, quote revisions/math, payment balances/refunds/references, roles/suspension, invitation-service validation, file checks, AI privacy/schema/errors, calendar/CSV/consent, pagination, duplicate-save retry and stale-update conflict.
- **Six database checks passed against the live project:** verified-to-pending rejected; unconfirmed trip start rejected; linked lead archive rejected; booking-with-ledger archive rejected; booked quote decline rejected; void without reason rejected. All fixture records and their audit entries were rolled back.
- **21 live screens inspected at 390 and 320 pixels:** overview, leads, pipeline, customers, follow-ups, quotations, itinerary studio, assistant, bookings, calendar, operations, suppliers, documents, payments, reports, campaigns, templates, employees, activity, settings and search. No page-level horizontal overflow observed. Visual inspection identified the mobile header collision and small form text, addressed in the follow-up release.
- **Live owner checks:** daily briefing returned; global search found linked records; Gemini returned a reply draft; the public business logo uploaded privately and its signed download opened as an image. A clearly labelled example attachment remains linked to the existing example itinerary lead.
- **Disposable sample UI workflow:** accepted quotation of ₹19,000.55 created a pending booking; confirmation without suppliers was rejected; a verified sample receipt of ₹5,000.55 left ₹14,000 outstanding; reverting it to Pending was rejected; checklist generation produced four items and a second run produced zero duplicates. Calendar and record-backup downloads completed.
- Phone enquiry, quotation, booking, payment, itinerary and employee editors were inspected. No real customer message, invitation or financial transaction was sent during these tests.

## Remaining connections and operating limits

- Website Formspree submissions are not automatically imported into CRM. Enter or import enquiries until the intake is connected.
- Email and WhatsApp remain manual. Campaigns and assistant outputs are drafts; they do not send messages.
- Payments records do not collect money. A payment provider is needed for online checkout.
- Follow-up rules run when requested. Scheduled reminders and live calendar/accounting sync are separate integrations.
- Backups contain records only, excluding files and login credentials. Restoration and orphan-storage reconciliation remain administrator procedures.
- Browser lists still load the entire permitted workspace after paginated database reads. Very large teams will need lazy lists and server-side search.
- No software audit guarantees every future condition. Keep records backed up and use separate invited accounts for staff.
