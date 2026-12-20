-- Applied to Holiday Host CRM as Supabase migration 20261220133258
-- on 20 December 2026. The function is an internal event trigger, not an RPC.
-- Preserve the automatic row-level-security protection on new tables.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
