-- ============================================================================
-- Anti-Spoilix Row Level Security (RLS) & Realtime Reference Policies
-- Applied via database/migrations/0003_supabase_auth_rls_realtime.sql.
-- Supports both Supabase Auth (`auth.uid()`) and backend session context
-- (`SET LOCAL app.current_user_id = '<uuid>';`), plus `super_admin` access.
-- ============================================================================
-- See database/migrations/0003_supabase_auth_rls_realtime.sql for full DDL.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_watchlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_content_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detection_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detection_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detection_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.protection_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.protected_websites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aggregated_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spoilers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_blocklist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
