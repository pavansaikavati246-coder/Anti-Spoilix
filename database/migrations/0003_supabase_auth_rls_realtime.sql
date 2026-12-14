-- ============================================================================
-- Anti-Spoilix Migration 0003: Supabase Auth Sync, Strict RLS, Admin & Realtime
-- ============================================================================

-- 1. Required Phase 2 tables: spoilers & global_blocklist
CREATE TABLE IF NOT EXISTS public.spoilers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(300),
    content_snippet TEXT NOT NULL,
    text_fingerprint VARCHAR(128),
    category VARCHAR(48) NOT NULL DEFAULT 'plot_twist',
    severity VARCHAR(32) NOT NULL DEFAULT 'potential_spoiler',
    source_domain VARCHAR(255),
    is_blocked BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spoilers_user_time ON public.spoilers (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_spoilers_fingerprint ON public.spoilers (text_fingerprint);

CREATE TABLE IF NOT EXISTS public.global_blocklist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    term VARCHAR(200) NOT NULL UNIQUE,
    block_type VARCHAR(24) NOT NULL DEFAULT 'keyword' CHECK (block_type IN ('keyword', 'domain', 'title')),
    category VARCHAR(48) NOT NULL DEFAULT 'plot_twist',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_global_blocklist_active ON public.global_blocklist (is_active, term);

-- Non-duplicating compatibility views (security_invoker preserves underlying table RLS)
CREATE OR REPLACE VIEW public.watchlist WITH (security_invoker = true) AS
    SELECT * FROM public.user_watchlists;

CREATE OR REPLACE VIEW public.admin_audit_logs WITH (security_invoker = true) AS
    SELECT * FROM public.audit_logs;

-- 2. Security helper functions (SECURITY DEFINER avoids RLS infinite recursion)
CREATE OR REPLACE FUNCTION public.current_actor_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        auth.uid(),
        NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = public.current_actor_id()
          AND ur.role = 'super_admin'
    );
$$;

-- 3. Auto-provision public records when a user signs up via Supabase Auth
-- Always assigns lowest privilege 'user' role (blocks metadata role spoofing)
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    resolved_name TEXT;
BEGIN
    resolved_name := COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data->>'display_name'), ''),
        NULLIF(SPLIT_PART(NEW.email, '@', 1), ''),
        'Anti-Spoilix User'
    );

    INSERT INTO public.users (id, email, password_hash, display_name, is_active, is_verified)
    VALUES (
        NEW.id,
        LOWER(NEW.email),
        '!supabase_auth!',
        LEFT(resolved_name, 120),
        TRUE,
        (NEW.email_confirmed_at IS NOT NULL)
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        updated_at = NOW();

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'user')
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.user_profiles (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.user_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.privacy_consents (user_id, analytics_opt_in, store_minimal_history)
    VALUES (NEW.id, TRUE, TRUE)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.protection_rules (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Guard against users modifying their own is_active / is_verified flags
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_column_edit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') AND NOT public.is_super_admin() THEN
        NEW.is_active := OLD.is_active;
        NEW.is_verified := OLD.is_verified;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_user_priv_edit ON public.users;
CREATE TRIGGER trg_prevent_user_priv_edit
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.prevent_user_privilege_column_edit();

-- 4. Enable Row Level Security on ALL relevant tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_watchlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_content_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.protection_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.protected_websites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detection_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detection_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detection_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aggregated_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spoilers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_blocklist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spoiler_dataset_samples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_evaluations ENABLE ROW LEVEL SECURITY;

-- 5. Recreate clean policies (user isolation + SUPER_ADMIN authorization)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    -- Drop old owner-only policies before replacing with dual owner + super_admin policies
    FOR tbl IN SELECT unnest(ARRAY[
        'user_profiles', 'user_preferences', 'privacy_consents',
        'user_watchlists', 'user_content_progress', 'detection_history',
        'detection_events', 'detection_feedback', 'protection_rules',
        'custom_keywords', 'protected_websites', 'aggregated_statistics'
    ])
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I_owner_policy ON public.%I', tbl, tbl);
    END LOOP;
END $$;

-- users: read/update own row; SUPER_ADMIN can read/update any row
DROP POLICY IF EXISTS users_select_policy ON public.users;
CREATE POLICY users_select_policy ON public.users
    FOR SELECT USING (id = public.current_actor_id() OR public.is_super_admin());

DROP POLICY IF EXISTS users_update_policy ON public.users;
CREATE POLICY users_update_policy ON public.users
    FOR UPDATE USING (id = public.current_actor_id() OR public.is_super_admin())
    WITH CHECK (id = public.current_actor_id() OR public.is_super_admin());

-- user_roles: read own role or SUPER_ADMIN reads all; ONLY SUPER_ADMIN can write roles
DROP POLICY IF EXISTS user_roles_select_policy ON public.user_roles;
CREATE POLICY user_roles_select_policy ON public.user_roles
    FOR SELECT USING (user_id = public.current_actor_id() OR public.is_super_admin());

DROP POLICY IF EXISTS user_roles_admin_write_policy ON public.user_roles;
CREATE POLICY user_roles_admin_write_policy ON public.user_roles
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- user_sessions: owner only
DROP POLICY IF EXISTS user_sessions_owner_policy ON public.user_sessions;
CREATE POLICY user_sessions_owner_policy ON public.user_sessions
    FOR ALL USING (user_id = public.current_actor_id())
    WITH CHECK (user_id = public.current_actor_id());

-- Standard user-owned tables: owner has full CRUD, SUPER_ADMIN has SELECT (and full where needed)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY[
        'user_profiles', 'user_preferences', 'privacy_consents',
        'user_watchlists', 'user_content_progress', 'detection_history',
        'detection_events', 'detection_feedback', 'protection_rules',
        'custom_keywords', 'protected_websites', 'aggregated_statistics',
        'spoilers'
    ])
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I_select_policy ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_select_policy ON public.%I FOR SELECT USING (user_id = public.current_actor_id() OR public.is_super_admin())',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS %I_insert_policy ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_insert_policy ON public.%I FOR INSERT WITH CHECK (user_id = public.current_actor_id())',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS %I_update_policy ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_update_policy ON public.%I FOR UPDATE USING (user_id = public.current_actor_id()) WITH CHECK (user_id = public.current_actor_id())',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS %I_delete_policy ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_delete_policy ON public.%I FOR DELETE USING (user_id = public.current_actor_id())',
            tbl, tbl
        );
    END LOOP;
END $$;

-- analytics_events: owner reads/inserts own, SUPER_ADMIN reads all
DROP POLICY IF EXISTS analytics_events_select_policy ON public.analytics_events;
CREATE POLICY analytics_events_select_policy ON public.analytics_events
    FOR SELECT USING (user_id = public.current_actor_id() OR public.is_super_admin());

DROP POLICY IF EXISTS analytics_events_insert_policy ON public.analytics_events;
CREATE POLICY analytics_events_insert_policy ON public.analytics_events
    FOR INSERT WITH CHECK (user_id = public.current_actor_id());

-- global_blocklist: active terms readable by authenticated; writable ONLY by SUPER_ADMIN
DROP POLICY IF EXISTS global_blocklist_select_policy ON public.global_blocklist;
CREATE POLICY global_blocklist_select_policy ON public.global_blocklist
    FOR SELECT USING (is_active = TRUE OR public.is_super_admin());

DROP POLICY IF EXISTS global_blocklist_admin_write_policy ON public.global_blocklist;
CREATE POLICY global_blocklist_admin_write_policy ON public.global_blocklist
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- audit_logs & system_settings: SUPER_ADMIN ONLY
DROP POLICY IF EXISTS audit_logs_admin_policy ON public.audit_logs;
CREATE POLICY audit_logs_admin_policy ON public.audit_logs
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS system_settings_admin_policy ON public.system_settings;
CREATE POLICY system_settings_admin_policy ON public.system_settings
    FOR ALL USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- content_catalog / seasons / episodes: readable by all, insertable by authenticated (catalog sync), editable by SUPER_ADMIN
DROP POLICY IF EXISTS content_catalog_select_policy ON public.content_catalog;
CREATE POLICY content_catalog_select_policy ON public.content_catalog
    FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS content_catalog_auth_insert_policy ON public.content_catalog;
CREATE POLICY content_catalog_auth_insert_policy ON public.content_catalog
    FOR INSERT WITH CHECK (public.current_actor_id() IS NOT NULL);

DROP POLICY IF EXISTS seasons_select_policy ON public.seasons;
CREATE POLICY seasons_select_policy ON public.seasons FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS episodes_select_policy ON public.episodes;
CREATE POLICY episodes_select_policy ON public.episodes FOR SELECT USING (TRUE);

-- spoiler_dataset_samples & model metadata: readable by authenticated, insertable by owner, editable by SUPER_ADMIN
DROP POLICY IF EXISTS spoiler_dataset_select_policy ON public.spoiler_dataset_samples;
CREATE POLICY spoiler_dataset_select_policy ON public.spoiler_dataset_samples
    FOR SELECT USING (public.current_actor_id() IS NOT NULL);

DROP POLICY IF EXISTS spoiler_dataset_insert_policy ON public.spoiler_dataset_samples;
CREATE POLICY spoiler_dataset_insert_policy ON public.spoiler_dataset_samples
    FOR INSERT WITH CHECK (created_by_user_id = public.current_actor_id());

DROP POLICY IF EXISTS model_versions_select_policy ON public.model_versions;
CREATE POLICY model_versions_select_policy ON public.model_versions FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS model_evaluations_select_policy ON public.model_evaluations;
CREATE POLICY model_evaluations_select_policy ON public.model_evaluations FOR SELECT USING (TRUE);

-- 6. Grants for PostgREST / Supabase client access (RLS still restricts every row)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.content_catalog, public.seasons, public.episodes, public.model_versions, public.model_evaluations TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.users,
    public.user_roles,
    public.user_profiles,
    public.user_preferences,
    public.privacy_consents,
    public.user_watchlists,
    public.user_content_progress,
    public.protection_rules,
    public.custom_keywords,
    public.protected_websites,
    public.detection_history,
    public.detection_events,
    public.detection_feedback,
    public.aggregated_statistics,
    public.analytics_events,
    public.spoilers,
    public.global_blocklist,
    public.spoiler_dataset_samples,
    public.audit_logs,
    public.system_settings,
    public.content_catalog
TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.watchlist, public.admin_audit_logs TO authenticated;

-- 7. Supabase Realtime Publication & Full Replica Identity
ALTER TABLE public.custom_keywords REPLICA IDENTITY FULL;
ALTER TABLE public.user_watchlists REPLICA IDENTITY FULL;
ALTER TABLE public.user_content_progress REPLICA IDENTITY FULL;
ALTER TABLE public.protection_rules REPLICA IDENTITY FULL;
ALTER TABLE public.user_preferences REPLICA IDENTITY FULL;
ALTER TABLE public.user_profiles REPLICA IDENTITY FULL;
ALTER TABLE public.spoilers REPLICA IDENTITY FULL;
ALTER TABLE public.global_blocklist REPLICA IDENTITY FULL;
ALTER TABLE public.audit_logs REPLICA IDENTITY FULL;
ALTER TABLE public.users REPLICA IDENTITY FULL;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY[
        'custom_keywords',
        'user_watchlists',
        'user_content_progress',
        'protection_rules',
        'user_preferences',
        'user_profiles',
        'spoilers',
        'global_blocklist',
        'audit_logs',
        'users'
    ])
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = tbl
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        END IF;
    END LOOP;
END $$;
