# Holiday Host CRM — first working version

This is a separate application from the public travel website. The initial build includes enquiries, follow-ups, internal quotation costing, customer quotation/PDF preview, accepted-quote bookings, supplier records and an AI drafting workspace. Live customer records require the dedicated Holiday Host Supabase project. Live AI requires a separately billed business API project and remains disabled by default.

## Try the sample workspace

From this folder run `npm run dev`, then open http://127.0.0.1:5180/. Select **Explore sample workspace**. Sample changes exist in memory until refresh and are never saved to a database. Do not enter real customer information into sample mode.

The public website package also prepares `/crm-preview/index.html`, a clearly labelled sample-only version. It cannot sign in, call the CRM API, save real records or invoke AI. It has noindex metadata. It is a public demonstration, not the private production workspace.

## Owner setup: Supabase

1. Open https://supabase.com/dashboard and check which account is signed in. The currently connected organisation is RelvoStar; do not use it for this CRM.
2. Sign in or create an account using **holidayhost07@gmail.com**. Complete any email confirmation yourself. Keep passwords private.
3. Create a separate organisation called **Holiday Host**. Select a suitable plan after reviewing its limits; no paid plan has been purchased as part of this build.
4. Create a project called **Holiday Host CRM**. Select an India region if available. Generate and privately store the database password. Wait for the project to be ready.
5. Connect the Holiday Host account/project through the Supabase connector. We can then inspect the empty database, apply `database/schema.sql` once, run RLS/security checks and create the invited owner login. This SQL has not yet been executed against a live database.
6. Disable open public signups. Add the owner through Supabase Auth, then insert a membership with that user's UUID, a newly generated team UUID and role `owner`. Do not copy customer records into demo data.
7. Set up authenticated email delivery/recovery and test the invitation/password-recovery flow before launch. Test anonymous denial, another team's denial, sign-in, refresh and logout with real test users.

## Production architecture

Dedicated Cloudflare Worker `holiday-host-crm` → Supabase Auth and REST → team-restricted PostgreSQL tables. The Worker uses the publishable key and the signed-in user's token, so database RLS is enforced. No service-role key is required. Access and refresh tokens remain in HttpOnly cookies, not browser storage. Mutations enforce same-origin checks. Archives are recoverable in the database dashboard.

Set server configuration using the deployment dashboard or CLI secrets, never chat messages or Git:

- `SUPABASE_URL`: the Holiday Host project URL.
- `SUPABASE_PUBLISHABLE_KEY`: the project's publishable API key.
- `DEMO_ENABLED=false` for the private production Worker.
- `AI_ENABLED=false` until the AI setup is approved and tested.

The Wrangler configuration includes separate sign-in and AI rate-limiter bindings. Ensure namespace identifiers do not conflict with other Workers in the Holiday Host account. These Cloudflare limits are approximate, per location; they are not a billing cap. Use provider budget controls and usage alerts as well. No custom domain or new Worker has been created yet. The existing deploy token may be limited to the public website Worker, so this new CRM may require separately scoped deployment permission.

Suggested production address: `crm.theholidayhost.in`. Configure this only after authentication and live database checks pass. Do not replace the public website Worker.

## AI setup — later

Create a dedicated business API project. Store `OPENAI_API_KEY` as a Worker secret and set `OPENAI_MODEL` to an available, cost-appropriate model verified against current provider documentation. Configure API budget alerts/limits before setting `AI_ENABLED=true`.

Prepared actions: enquiry summary, first reply, follow-up, itinerary outline, quotation review, daily briefing and record questions. Without AI credentials the app provides explicitly labelled record summaries, not generated AI text. AI calls are server-side, bounded to 16,000 context characters and 1,000 output tokens. Direct name, phone and email fields are omitted from AI context; free-text notes may still contain personal data. Requests use `store:false`, which does not by itself promise zero provider retention. Review the provider's data settings before processing customer information.

All output is a draft for human review. There is no automatic WhatsApp/email sending, booking commitment, payment confirmation or refund action. Route-specific AI drafting should only be enabled with an approved itinerary library; otherwise it must request missing route details.

## Website intake and other remaining live integrations

- Website enquiries still go through the existing website/Formspree flow. They are **not connected to this CRM yet**. Add and test a protected intake integration after database setup; preserve delivery to the existing inbox until end-to-end capture and duplicate handling pass.
- WhatsApp messages are entered manually in this version. Automatic conversation capture needs a separate approved WhatsApp integration.
- Email notifications, scheduled background reminders, live calendar feeds, automatic supplier checks and accounting integrations are not connected. Calendar snapshot export and on-demand follow-up generation are included. Private file handling is prepared but disabled until storage and access are verified.
- Staff currently share team records. Payments and campaigns are owner-only; settings are owner-editable. Start with the owner only until real-account access tests pass. There is no staff-invitation screen yet.
- Schema RLS prevents cross-team record access. Full database integration tests, schema-advisor checks, backup/restore verification and payment change auditing remain required before production customer use.
- The first data load supports up to 1,000 records per section and explicitly errors above that limit; add pagination as the business grows.

## Validation

Run `npm run check` for syntax, monetary calculations, quote/booking validation, contact-data minimisation, anonymous API denial, same-origin enforcement, body-size bounds and protected configuration. Browser-test desktop and mobile workflows before release. No live database or AI test is possible until the dedicated accounts are connected.

## Separate CRM deployment

The crm-publish workflow uses the separate encrypted CLOUDFLARE_CRM_API_TOKEN credential to publish only the dedicated holiday-host-crm Worker in account 0bf515403b6b64b126547a410a94478e. Dashboard connection variables are preserved. The public-site credential has no access to this new Worker, so do not reuse it. The public website deployment is separate. Invitation and recovery links must redirect to the dedicated CRM origin; users set their own password through the CRM. Never enter customer records until actual owner login and access tests pass.
