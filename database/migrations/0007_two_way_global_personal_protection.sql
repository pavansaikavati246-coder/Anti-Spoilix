-- ============================================================================
-- Anti-Spoilix Migration 0007: Two-Way Global & Personal Protection System
-- Extends existing Supabase PostgreSQL schema cleanly without duplicating tables.
-- ============================================================================

-- 1. Global Movie Blacklist (Super Admin Managed)
CREATE TABLE IF NOT EXISTS public.global_movie_blacklist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(300) NOT NULL,
    original_title VARCHAR(300),
    alternative_titles JSONB NOT NULL DEFAULT '[]'::jsonb,
    regional_titles JSONB NOT NULL DEFAULT '[]'::jsonb,
    transliterated_titles JSONB NOT NULL DEFAULT '[]'::jsonb,
    spelling_variations JSONB NOT NULL DEFAULT '[]'::jsonb,
    character_names JSONB NOT NULL DEFAULT '[]'::jsonb,
    movie_aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
    language VARCHAR(64) NOT NULL DEFAULT 'English',
    release_year INTEGER,
    release_date DATE,
    content_type VARCHAR(32) NOT NULL DEFAULT 'movie'
        CHECK (content_type IN ('movie', 'series', 'anime', 'book', 'upcoming')),
    protection_mode VARCHAR(32) NOT NULL DEFAULT 'spoiler_only'
        CHECK (protection_mode IN ('spoiler_only', 'complete_movie_protection')),
    is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    version_number INTEGER NOT NULL DEFAULT 1,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_global_movie_active_title
    ON public.global_movie_blacklist (LOWER(title))
    WHERE is_archived = FALSE;

CREATE INDEX IF NOT EXISTS idx_global_movie_active_lang
    ON public.global_movie_blacklist (is_active, is_archived, language);

-- 2. Personal User Movie Blacklist (Owner Isolated)
CREATE TABLE IF NOT EXISTS public.user_movie_blacklist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    global_movie_id UUID REFERENCES public.global_movie_blacklist(id) ON DELETE SET NULL,
    title VARCHAR(300) NOT NULL,
    alternative_titles JSONB NOT NULL DEFAULT '[]'::jsonb,
    regional_titles JSONB NOT NULL DEFAULT '[]'::jsonb,
    character_names JSONB NOT NULL DEFAULT '[]'::jsonb,
    language VARCHAR(64) NOT NULL DEFAULT 'English',
    release_year INTEGER,
    protection_mode VARCHAR(32) NOT NULL DEFAULT 'spoiler_only'
        CHECK (protection_mode IN ('spoiler_only', 'complete_movie_protection')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_movie_blacklist_user_title UNIQUE (user_id, title)
);

CREATE INDEX IF NOT EXISTS idx_user_movie_blacklist_user_active
    ON public.user_movie_blacklist (user_id, is_active);

-- 3. Global Platform Management (10 Browser-Accessible Platforms)
CREATE TABLE IF NOT EXISTS public.global_platform_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform_key VARCHAR(48) NOT NULL UNIQUE,
    display_name VARCHAR(80) NOT NULL,
    domains JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_globally_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
    default_mode VARCHAR(32) NOT NULL DEFAULT 'spoiler_only'
        CHECK (default_mode IN ('spoiler_only', 'complete_movie_protection')),
    integration_status VARCHAR(32) NOT NULL DEFAULT 'healthy',
    last_error TEXT,
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.global_platform_settings (
    platform_key, display_name, domains, is_globally_enabled, is_mandatory, default_mode, integration_status
) VALUES
    ('instagram', 'Instagram', '["instagram.com", "www.instagram.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('facebook', 'Facebook', '["facebook.com", "www.facebook.com", "m.facebook.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('whatsapp_web', 'WhatsApp Web', '["web.whatsapp.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('snapchat_web', 'Snapchat Web', '["web.snapchat.com", "snapchat.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('youtube', 'YouTube', '["youtube.com", "www.youtube.com", "m.youtube.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('reddit', 'Reddit', '["reddit.com", "www.reddit.com", "old.reddit.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('x', 'X (Twitter)', '["x.com", "twitter.com", "www.x.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('tiktok', 'TikTok', '["tiktok.com", "www.tiktok.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('threads', 'Threads', '["threads.net", "www.threads.net", "threads.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy'),
    ('discord_web', 'Discord Web', '["discord.com", "ptb.discord.com", "canary.discord.com"]'::jsonb, TRUE, FALSE, 'spoiler_only', 'healthy')
ON CONFLICT (platform_key) DO NOTHING;

-- 4. User Platform Preferences (Enforces Global Availability Lock)
CREATE TABLE IF NOT EXISTS public.user_platform_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    platform_key VARCHAR(48) NOT NULL REFERENCES public.global_platform_settings(platform_key) ON DELETE CASCADE,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_platform_pref UNIQUE (user_id, platform_key)
);

CREATE INDEX IF NOT EXISTS idx_user_platform_pref_user
    ON public.user_platform_preferences (user_id, platform_key);

CREATE OR REPLACE FUNCTION public.enforce_global_platform_availability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    global_enabled BOOLEAN;
BEGIN
    IF NEW.is_enabled IS TRUE THEN
        SELECT gps.is_globally_enabled
        INTO global_enabled
        FROM public.global_platform_settings gps
        WHERE gps.platform_key = NEW.platform_key;

        IF global_enabled IS DISTINCT FROM TRUE THEN
            RAISE EXCEPTION 'Platform "%" is globally disabled by Super Admin and cannot be enabled personally.', NEW.platform_key
                USING ERRCODE = '42501';
        END IF;
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_global_platform_availability ON public.user_platform_preferences;
CREATE TRIGGER trg_enforce_global_platform_availability
    BEFORE INSERT OR UPDATE ON public.user_platform_preferences
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_global_platform_availability();

-- 5. Global Supported Website Settings (Super Admin Configurable Candidates)
CREATE TABLE IF NOT EXISTS public.global_website_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain VARCHAR(255) NOT NULL UNIQUE,
    display_name VARCHAR(120) NOT NULL,
    protection_scope VARCHAR(32) NOT NULL DEFAULT 'movie_based'
        CHECK (protection_scope IN ('movie_based', 'website_block', 'both')),
    default_blocking_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.global_website_settings (
    domain, display_name, protection_scope, default_blocking_enabled, is_mandatory, is_active, is_archived
) VALUES
    ('movierulz', 'MovieRulz (Configurable Candidate)', 'both', FALSE, FALSE, TRUE, FALSE),
    ('ibomma', 'iBomma (Configurable Candidate)', 'both', FALSE, FALSE, TRUE, FALSE),
    ('indian4movies', 'Indian4Movies (Configurable Candidate)', 'both', FALSE, FALSE, TRUE, FALSE),
    ('movieblast', 'MovieBlast (Configurable Candidate)', 'both', FALSE, FALSE, TRUE, FALSE)
ON CONFLICT (domain) DO NOTHING;

-- 6. Global Protection Settings (Singleton Configuration + Version Tracking)
CREATE TABLE IF NOT EXISTS public.global_protection_settings (
    id VARCHAR(32) PRIMARY KEY DEFAULT 'default',
    global_spoiler_detection BOOLEAN NOT NULL DEFAULT TRUE,
    default_protection_mode VARCHAR(32) NOT NULL DEFAULT 'spoiler_only'
        CHECK (default_protection_mode IN ('spoiler_only', 'complete_movie_protection')),
    default_severity_level VARCHAR(24) NOT NULL DEFAULT 'medium'
        CHECK (default_severity_level IN ('low', 'medium', 'high')),
    default_blur_intensity_px INTEGER NOT NULL DEFAULT 14
        CHECK (default_blur_intensity_px BETWEEN 4 AND 40),
    default_warning_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    supported_categories JSONB NOT NULL DEFAULT '["plot_twist","character_death","ending_reveal","identity_reveal","match_outcome","promotional_material"]'::jsonb,
    mandatory_enforce_global_movies BOOLEAN NOT NULL DEFAULT TRUE,
    mandatory_enforce_complete_mode BOOLEAN NOT NULL DEFAULT FALSE,
    mandatory_block_configured_sites BOOLEAN NOT NULL DEFAULT FALSE,
    global_version INTEGER NOT NULL DEFAULT 1,
    last_published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.global_protection_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 7. Global Update History & Extension Sync Telemetry
CREATE TABLE IF NOT EXISTS public.global_update_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version_number INTEGER NOT NULL,
    change_type VARCHAR(64) NOT NULL DEFAULT 'global_publish',
    change_summary TEXT NOT NULL,
    snapshot_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
    published_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_global_update_history_ver
    ON public.global_update_history (version_number DESC, published_at DESC);

CREATE TABLE IF NOT EXISTS public.extension_sync_status (
    user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    synced_version INTEGER NOT NULL DEFAULT 1,
    extension_version VARCHAR(32) NOT NULL DEFAULT '2.1.0',
    client_platform VARCHAR(32) NOT NULL DEFAULT 'chrome_mv3',
    status VARCHAR(32) NOT NULL DEFAULT 'synced',
    last_error TEXT,
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Enrich existing personal/feedback tables without duplicating tables
ALTER TABLE public.protected_websites
    ADD COLUMN IF NOT EXISTS website_level_block BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.protection_rules
    ADD COLUMN IF NOT EXISTS default_movie_mode VARCHAR(32) NOT NULL DEFAULT 'spoiler_only',
    ADD COLUMN IF NOT EXISTS warning_enabled BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.detection_feedback
    ADD COLUMN IF NOT EXISTS movie_title VARCHAR(300),
    ADD COLUMN IF NOT EXISTS predicted_severity VARCHAR(32),
    ADD COLUMN IF NOT EXISTS actual_expectation VARCHAR(64),
    ADD COLUMN IF NOT EXISTS admin_resolution_notes TEXT;

-- 9. Atomic Publish Global Update RPC (Super Admin Only)
CREATE OR REPLACE FUNCTION public.publish_global_update(
    p_summary TEXT DEFAULT 'Published global protection update',
    p_change_type TEXT DEFAULT 'global_publish'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    new_ver INTEGER;
    actor_id UUID;
    active_movies INTEGER;
    enabled_platforms INTEGER;
    active_websites INTEGER;
BEGIN
    IF NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Only SUPER_ADMIN may publish global Anti-Spoilix updates.'
            USING ERRCODE = '42501';
    END IF;

    actor_id := public.current_actor_id();

    UPDATE public.global_protection_settings
    SET global_version = global_version + 1,
        last_published_at = NOW(),
        updated_by = actor_id,
        updated_at = NOW()
    WHERE id = 'default'
    RETURNING global_version INTO new_ver;

    IF new_ver IS NULL THEN
        INSERT INTO public.global_protection_settings (id, global_version, last_published_at, updated_by, updated_at)
        VALUES ('default', 2, NOW(), actor_id, NOW())
        RETURNING global_version INTO new_ver;
    END IF;

    SELECT COUNT(*) INTO active_movies
    FROM public.global_movie_blacklist
    WHERE is_active = TRUE AND is_archived = FALSE;

    SELECT COUNT(*) INTO enabled_platforms
    FROM public.global_platform_settings
    WHERE is_globally_enabled = TRUE;

    SELECT COUNT(*) INTO active_websites
    FROM public.global_website_settings
    WHERE is_active = TRUE AND is_archived = FALSE;

    INSERT INTO public.global_update_history (
        version_number, change_type, change_summary, snapshot_stats, published_by, published_at
    ) VALUES (
        new_ver,
        COALESCE(NULLIF(TRIM(p_change_type), ''), 'global_publish'),
        COALESCE(NULLIF(TRIM(p_summary), ''), 'Published global protection update'),
        jsonb_build_object(
            'active_global_movies', active_movies,
            'enabled_platforms', enabled_platforms,
            'active_websites', active_websites
        ),
        actor_id,
        NOW()
    );

    INSERT INTO public.audit_logs (
        actor_user_id, action, resource_type, resource_id, details, created_at
    ) VALUES (
        actor_id,
        'global_publish',
        'global_protection_settings',
        'default',
        jsonb_build_object('global_version', new_ver, 'summary', p_summary),
        NOW()
    );

    RETURN new_ver;
END;
$$;

-- 10. Row Level Security (RLS)
ALTER TABLE public.global_movie_blacklist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_movie_blacklist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_platform_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_website_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_protection_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_update_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extension_sync_status ENABLE ROW LEVEL SECURITY;

-- global_movie_blacklist: clients read active non-archived global rules; SUPER_ADMIN manages all
DROP POLICY IF EXISTS global_movie_select_policy ON public.global_movie_blacklist;
CREATE POLICY global_movie_select_policy ON public.global_movie_blacklist
    FOR SELECT USING ((is_active = TRUE AND is_archived = FALSE) OR public.is_super_admin());

DROP POLICY IF EXISTS global_movie_admin_write_policy ON public.global_movie_blacklist;
CREATE POLICY global_movie_admin_write_policy ON public.global_movie_blacklist
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- user_movie_blacklist: strict owner isolation; SUPER_ADMIN read
DROP POLICY IF EXISTS user_movie_owner_policy ON public.user_movie_blacklist;
CREATE POLICY user_movie_owner_policy ON public.user_movie_blacklist
    FOR ALL USING (user_id = public.current_actor_id())
    WITH CHECK (user_id = public.current_actor_id());

DROP POLICY IF EXISTS user_movie_admin_read_policy ON public.user_movie_blacklist;
CREATE POLICY user_movie_admin_read_policy ON public.user_movie_blacklist
    FOR SELECT USING (public.is_super_admin());

-- global_platform_settings: readable by clients; writable only by SUPER_ADMIN
DROP POLICY IF EXISTS global_platform_select_policy ON public.global_platform_settings;
CREATE POLICY global_platform_select_policy ON public.global_platform_settings
    FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS global_platform_admin_write_policy ON public.global_platform_settings;
CREATE POLICY global_platform_admin_write_policy ON public.global_platform_settings
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- user_platform_preferences: strict owner isolation; SUPER_ADMIN read
DROP POLICY IF EXISTS user_platform_owner_policy ON public.user_platform_preferences;
CREATE POLICY user_platform_owner_policy ON public.user_platform_preferences
    FOR ALL USING (user_id = public.current_actor_id())
    WITH CHECK (user_id = public.current_actor_id());

DROP POLICY IF EXISTS user_platform_admin_read_policy ON public.user_platform_preferences;
CREATE POLICY user_platform_admin_read_policy ON public.user_platform_preferences
    FOR SELECT USING (public.is_super_admin());

-- global_website_settings: active non-archived readable by clients; writable only by SUPER_ADMIN
DROP POLICY IF EXISTS global_website_select_policy ON public.global_website_settings;
CREATE POLICY global_website_select_policy ON public.global_website_settings
    FOR SELECT USING ((is_active = TRUE AND is_archived = FALSE) OR public.is_super_admin());

DROP POLICY IF EXISTS global_website_admin_write_policy ON public.global_website_settings;
CREATE POLICY global_website_admin_write_policy ON public.global_website_settings
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- global_protection_settings: readable by clients; writable only by SUPER_ADMIN
DROP POLICY IF EXISTS global_protection_select_policy ON public.global_protection_settings;
CREATE POLICY global_protection_select_policy ON public.global_protection_settings
    FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS global_protection_admin_write_policy ON public.global_protection_settings;
CREATE POLICY global_protection_admin_write_policy ON public.global_protection_settings
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- global_update_history: readable by authenticated users; writable only by SUPER_ADMIN
DROP POLICY IF EXISTS global_update_history_select_policy ON public.global_update_history;
CREATE POLICY global_update_history_select_policy ON public.global_update_history
    FOR SELECT USING (public.current_actor_id() IS NOT NULL);

DROP POLICY IF EXISTS global_update_history_admin_write_policy ON public.global_update_history;
CREATE POLICY global_update_history_admin_write_policy ON public.global_update_history
    FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- extension_sync_status: owner read/write; SUPER_ADMIN read for telemetry
DROP POLICY IF EXISTS extension_sync_owner_policy ON public.extension_sync_status;
CREATE POLICY extension_sync_owner_policy ON public.extension_sync_status
    FOR ALL USING (user_id = public.current_actor_id())
    WITH CHECK (user_id = public.current_actor_id());

DROP POLICY IF EXISTS extension_sync_admin_read_policy ON public.extension_sync_status;
CREATE POLICY extension_sync_admin_read_policy ON public.extension_sync_status
    FOR SELECT USING (public.is_super_admin());

-- 11. Grants for PostgREST / Supabase clients
GRANT SELECT ON
    public.global_movie_blacklist,
    public.global_platform_settings,
    public.global_website_settings,
    public.global_protection_settings
TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.global_movie_blacklist,
    public.user_movie_blacklist,
    public.global_platform_settings,
    public.user_platform_preferences,
    public.global_website_settings,
    public.global_protection_settings,
    public.global_update_history,
    public.extension_sync_status
TO authenticated;

GRANT EXECUTE ON FUNCTION public.publish_global_update(TEXT, TEXT) TO authenticated;

-- 12. Realtime Publication & Replica Identity
ALTER TABLE public.global_movie_blacklist REPLICA IDENTITY FULL;
ALTER TABLE public.user_movie_blacklist REPLICA IDENTITY FULL;
ALTER TABLE public.global_platform_settings REPLICA IDENTITY FULL;
ALTER TABLE public.user_platform_preferences REPLICA IDENTITY FULL;
ALTER TABLE public.global_website_settings REPLICA IDENTITY FULL;
ALTER TABLE public.global_protection_settings REPLICA IDENTITY FULL;
ALTER TABLE public.global_update_history REPLICA IDENTITY FULL;
ALTER TABLE public.extension_sync_status REPLICA IDENTITY FULL;
ALTER TABLE public.protected_websites REPLICA IDENTITY FULL;
ALTER TABLE public.detection_feedback REPLICA IDENTITY FULL;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY[
        'global_movie_blacklist',
        'user_movie_blacklist',
        'global_platform_settings',
        'user_platform_preferences',
        'global_website_settings',
        'global_protection_settings',
        'global_update_history',
        'extension_sync_status',
        'protected_websites',
        'detection_feedback'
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
