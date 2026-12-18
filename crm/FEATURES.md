# Holiday Host CRM workspace expansion

## Available in the sample workspace

- Customer 360: enquiry history, contact details, conversation notes, marketing consent and preferences.
- Sales pipeline: stage changes, priorities, assignments, tags and lost-enquiry reasons.
- Follow-ups: due dates, completion and on-demand rules that avoid duplicate open tasks.
- Quotations: costs, margins, discounts, taxes, validity dates, preserved revisions and printable customer copies.
- Bookings: accepted-quote linkage, supplier confirmation, travel details, rooming and emergency contacts.
- Payments: verified receipts, refunds, supplier payments, opening balances, duplicate-reference and balance checks. Recording a payment does not collect money.
- Trip operations: supplier arrangements, assignments, confirmation references, generated checklists and printable sample vouchers.
- Documents: request/status/expiry checklist. Private attachment routes and storage policies are prepared; uploads stay disabled in the public preview.
- Suppliers: rates, validity, heating, meal plans, facilities, child policies and cancellation notes.
- Calendar: follow-ups, arrivals, operations and expiry dates, plus downloadable calendar snapshots.
- Reports: enquiry sources, conversion, confirmed booking value, verified cash movement and operational checks. Cash movement is not profit.
- Campaign drafts: consent-based audience preview; no automatic messages.
- Templates: reusable customer messages and trip information.
- Activity: sample change history; append-only database audit triggers prepared for live use.
- Utilities: workspace search, keyboard shortcuts, reviewed CSV import, safe CSV export and record backup download.
- Settings: business details, follow-up defaults and owner/staff permission information.

## AI tools prepared

Enquiry summaries, replies, follow-ups, itinerary outlines, quote reviews, daily briefings, supplier comparisons, packing lists, honest review requests, campaign drafts, translation and message extraction. Live AI requires a server-side API account and spending controls. Outputs are drafts for staff review.

## Not yet live

The public preview uses disposable sample records, not customer data. Database migration 002-workspace-expansion.sql was applied on 18 December 2026. All 14 tables have RLS and no anonymous SELECT grants; the document bucket is private. Owner invitation, live sign-in, access isolation tests and dedicated CRM deployment remain pending. Website lead capture, email/WhatsApp sending, payment collection, scheduled reminders, accounting and live calendar sync require separate integrations. No integrations are represented as connected.

Before customer use: apply both migrations in the dedicated Holiday Host project, test owner/staff/anonymous and cross-team access, verify private storage, sign-in refresh/logout, concurrent payments and backup restoration. File uploads can leave a private orphan object if metadata saving fails; reconcile these during storage maintenance. The workspace currently limits each section to 1,000 records.

## Leads and itinerary studio

The leads desk includes source/search filters, next-response and follow-up queues, assignment (including reviewed multi-lead assignment), qualification completeness, conversation history and duplicate-contact hints. Travel preferences include duration, children, hotel preference and interests. No predictive conversion score is invented.

The itinerary studio uses the existing team-private document records. It supports all website route templates, editable day plans, reordering, stays/meals/transfers, inclusions/exclusions, protected ready-to-share versions, customer preview, copy/print and quotation handoff. Internal notes are excluded from customer output. Template-generated plans are explicitly labelled route templates. Structured AI drafting is implemented and tested with simulated responses, but remains disabled until the business API account is connected.

Owner sign-in was observed working in Chrome on 18 December 2026. Browser save/reload verification is still required after the release.
