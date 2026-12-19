# Owner-managed employee access

The owner can create staff invitations, choose no access / view / edit for each operational work area, and suspend staff. Financial administration, settings, employee management and the activity log remain owner-only. This screen cannot create, demote or suspend an owner.

Private invitation links are the default, avoiding dependency on custom SMTP. They are shown only to the owner immediately after creation and must be sent only to the intended employee. The employee sets their own password. Email delivery is optional and depends on Supabase Auth email configuration and limits. Existing accounts receive membership without password changes.

Permissions are checked in navigation, the Worker API and database RLS. The current membership is loaded on every authenticated API request. Suspension blocks new API/database operations even with an existing session token. Information already viewed cannot be remotely erased; existing signed file links can last until their short expiry.

Deploy in this order:

1. Review and apply `database/employee-access.sql` to the dedicated Holiday Host project `fzugkgimvnojgglkeoeq`.
2. Run transactional owner/staff RLS checks and roll back all test fixtures.
3. Publish `supabase/functions/crm-team/deploy.ts` as the `crm-team` Edge Function. It is bundled from the shared permission module and the readable service entry point. It validates the user through Auth and checks active owner membership before any administration operation. Its built-in administrative credentials stay inside Supabase.
4. Publish the Worker and frontend, then check the live owner list and mobile invitation form. Never send real invitations during setup without an intended employee email.

55 local automated checks passed, covering restricted tables, view-only writes, existing-session suspension, owner-only invitations, fixed team assignment and owner-account protection. Live database rules and service deployment require the owner's access-change confirmation before publishing.

Live verification completed 19 December 2026: owner list loads through the private invitation service; database staff check returned read_leads=true, edit_leads=false, read_finance=false, change_permissions=false. Suspension returned zero visible leads. All transactional test users were rolled back. The owner form was checked at 390px and 320px without horizontal overflow; dependency validation prevented an invalid invitation. No real employee invitations were sent during setup.
