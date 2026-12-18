# Gemini itinerary integration

Google account: holidayhost07@gmail.com. Dedicated Google project: gen-lang-client-0591239432 (275567343620). The dashboard showed Free tier on 18 December 2026. No billing upgrade was made.

Runtime settings: AI_PROVIDER=gemini, GEMINI_MODEL=gemini-3.1-flash-lite, AI_ENABLED=true. GEMINI_API_KEY is stored only as an encrypted Cloudflare runtime secret for holiday-host-crm. Deployment uses --keep-vars. No key belongs in Git, browser assets or logs.

Gemini is restricted to itinerary tasks. Stored names, contacts, private notes, conversations, quotations, documents and payment records are excluded. Only travel preferences, website route templates and staff instructions are sent. Contact-like strings in instructions are removed, but this is not a general sensitive-data detector; staff must not enter private data in prompts. Free-tier Google terms allow prompts and outputs to improve products.

No paid tools, billing setup, automatic retries or fallback providers. Google project quotas apply. Manual route editing and saving remain available when AI is unavailable. Generated day counts and itinerary fields are validated before use; staff reviews and saves drafts.

Validation: 47 automated checks passed, including mocked Gemini transport, schema request, quota handling, incomplete generation and privacy context. Actual live generation must also be checked after deployment from an authenticated CRM session.

The project rate-limit dashboard showed 15 requests/minute, 250,000 input tokens/minute and 500 requests/day for Gemini 3.1 Flash Lite. These are observed account limits, not a future guarantee.
