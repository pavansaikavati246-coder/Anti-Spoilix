-- ============================================================================
-- Anti-Spoilix Identity Schema (users, user_roles, user_sessions)
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(320) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);

CREATE TABLE IF NOT EXISTS user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL CHECK (role IN ('user', 'admin', 'super_admin')),
    granted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles (user_id);

CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(128) NOT NULL UNIQUE,
    user_agent VARCHAR(512),
    ip_hash VARCHAR(128),
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions (expires_at);


-- ============================================================================
-- Anti-Spoilix Profiles & Privacy Schema
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    avatar_url VARCHAR(512),
    preferred_language VARCHAR(16) NOT NULL DEFAULT 'en',
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    bio VARCHAR(500),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme VARCHAR(32) NOT NULL DEFAULT 'dark',
    blur_intensity_px INTEGER NOT NULL DEFAULT 12 CHECK (blur_intensity_px BETWEEN 4 AND 32),
    show_warning_badge BOOLEAN NOT NULL DEFAULT TRUE,
    email_notifications BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS privacy_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    consent_version VARCHAR(32) NOT NULL DEFAULT '1.0',
    analytics_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
    store_minimal_history BOOLEAN NOT NULL DEFAULT TRUE,
    deletion_requested_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_privacy_consents_user_id ON privacy_consents (user_id);


-- ============================================================================
-- Anti-Spoilix Media Catalog Schema (content_catalog, seasons, episodes)
-- ============================================================================
CREATE TABLE IF NOT EXISTS content_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tmdb_id INTEGER UNIQUE,
    media_type VARCHAR(24) NOT NULL CHECK (media_type IN ('movie', 'tv', 'anime', 'book')),
    title VARCHAR(300) NOT NULL,
    original_title VARCHAR(300),
    overview TEXT,
    poster_url VARCHAR(512),
    release_date DATE,
    total_seasons INTEGER DEFAULT 1,
    total_episodes INTEGER DEFAULT 1,
    genres JSONB NOT NULL DEFAULT '[]'::jsonb,
    keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
    metadata_source VARCHAR(32) NOT NULL DEFAULT 'local',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_catalog_title ON content_catalog (LOWER(title));
CREATE INDEX IF NOT EXISTS idx_content_catalog_tmdb ON content_catalog (tmdb_id);

CREATE TABLE IF NOT EXISTS seasons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_id UUID NOT NULL REFERENCES content_catalog(id) ON DELETE CASCADE,
    season_number INTEGER NOT NULL CHECK (season_number >= 0),
    name VARCHAR(200),
    episode_count INTEGER NOT NULL DEFAULT 0,
    air_date DATE,
    overview TEXT,
    UNIQUE (content_id, season_number)
);

CREATE INDEX IF NOT EXISTS idx_seasons_content_id ON seasons (content_id);

CREATE TABLE IF NOT EXISTS episodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    episode_number INTEGER NOT NULL CHECK (episode_number >= 1),
    title VARCHAR(300) NOT NULL,
    air_date DATE,
    overview TEXT,
    UNIQUE (season_id, episode_number)
);

CREATE INDEX IF NOT EXISTS idx_episodes_season_id ON episodes (season_id);


-- ============================================================================
-- Anti-Spoilix Watchlist & Viewing/Reading Progress Schema
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_watchlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content_id UUID NOT NULL REFERENCES content_catalog(id) ON DELETE CASCADE,
    status VARCHAR(24) NOT NULL DEFAULT 'watching' CHECK (status IN ('watching', 'completed', 'planned', 'paused')),
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, content_id)
);

CREATE INDEX IF NOT EXISTS idx_user_watchlists_user_id ON user_watchlists (user_id);

CREATE TABLE IF NOT EXISTS user_content_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content_id UUID NOT NULL REFERENCES content_catalog(id) ON DELETE CASCADE,
    current_season INTEGER NOT NULL DEFAULT 1 CHECK (current_season >= 0),
    current_episode INTEGER NOT NULL DEFAULT 0 CHECK (current_episode >= 0),
    reading_chapter INTEGER NOT NULL DEFAULT 0 CHECK (reading_chapter >= 0),
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, content_id)
);

CREATE INDEX IF NOT EXISTS idx_user_progress_user_content ON user_content_progress (user_id, content_id);


-- ============================================================================
-- Anti-Spoilix Detection History, Events & Feedback Schema
-- Note: Stores text fingerprint hashes & classification summaries, not raw page history.
-- ============================================================================
CREATE TABLE IF NOT EXISTS detection_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id VARCHAR(64) NOT NULL,
    domain VARCHAR(255) NOT NULL,
    model_version VARCHAR(64) NOT NULL,
    mode VARCHAR(32) NOT NULL CHECK (mode IN ('cloud_ai', 'local_fallback', 'cached')),
    item_count INTEGER NOT NULL DEFAULT 1,
    spoiler_count INTEGER NOT NULL DEFAULT 0,
    blocked_count INTEGER NOT NULL DEFAULT 0,
    latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detection_history_user_time ON detection_history (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_detection_history_domain ON detection_history (domain);

CREATE TABLE IF NOT EXISTS detection_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    history_id UUID NOT NULL REFERENCES detection_history(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text_fingerprint VARCHAR(128) NOT NULL,
    severity VARCHAR(32) NOT NULL CHECK (severity IN ('non_spoiler', 'potential_spoiler', 'major_spoiler')),
    category VARCHAR(48) NOT NULL CHECK (category IN ('none', 'plot_twist', 'character_death', 'ending_revelation', 'identity_revelation', 'episode_revelation')),
    confidence DOUBLE PRECISION NOT NULL CHECK (confidence >= 0.0 AND confidence <= 1.0),
    action_taken VARCHAR(24) NOT NULL CHECK (action_taken IN ('allow', 'blur', 'hide')),
    reason VARCHAR(128) NOT NULL,
    matched_content_id UUID REFERENCES content_catalog(id) ON DELETE SET NULL,
    matched_title VARCHAR(300),
    matched_season INTEGER,
    matched_episode INTEGER,
    detected_entities JSONB NOT NULL DEFAULT '[]'::jsonb,
    user_revealed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detection_events_user_time ON detection_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_detection_events_fingerprint ON detection_events (text_fingerprint);

CREATE TABLE IF NOT EXISTS detection_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    detection_event_id UUID REFERENCES detection_events(id) ON DELETE SET NULL,
    text_fingerprint VARCHAR(128) NOT NULL,
    domain VARCHAR(255) NOT NULL,
    feedback_type VARCHAR(32) NOT NULL CHECK (feedback_type IN ('false_positive', 'false_negative', 'wrong_title', 'other')),
    notes VARCHAR(1000),
    review_status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'dismissed')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detection_feedback_status ON detection_feedback (review_status, created_at DESC);


-- ============================================================================
-- Anti-Spoilix Protection Rules, Custom Keywords & Protected Websites Schema
-- ============================================================================
CREATE TABLE IF NOT EXISTS protection_rules (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sensitivity VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (sensitivity IN ('low', 'medium', 'high')),
    auto_blur BOOLEAN NOT NULL DEFAULT TRUE,
    blur_intensity_px INTEGER NOT NULL DEFAULT 12 CHECK (blur_intensity_px BETWEEN 4 AND 32),
    protect_untracked_spoilers BOOLEAN NOT NULL DEFAULT TRUE,
    strict_rewatch_mode BOOLEAN NOT NULL DEFAULT FALSE,
    use_local_fallback BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS custom_keywords (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    keyword VARCHAR(120) NOT NULL,
    is_regex BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, keyword)
);

CREATE INDEX IF NOT EXISTS idx_custom_keywords_user_id ON custom_keywords (user_id);

CREATE TABLE IF NOT EXISTS protected_websites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    domain VARCHAR(255) NOT NULL,
    mode VARCHAR(24) NOT NULL DEFAULT 'protect' CHECK (mode IN ('protect', 'allowlist', 'strict')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_protected_websites_user_id ON protected_websites (user_id);


-- ============================================================================
-- Anti-Spoilix Analytics & Model Governance Schema
-- ============================================================================
CREATE TABLE IF NOT EXISTS analytics_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    event_type VARCHAR(64) NOT NULL,
    domain VARCHAR(255),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_type_time ON analytics_events (event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS aggregated_statistics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stat_date DATE NOT NULL,
    domain VARCHAR(255) NOT NULL DEFAULT '_all_',
    pages_protected INTEGER NOT NULL DEFAULT 0,
    items_analyzed INTEGER NOT NULL DEFAULT 0,
    spoilers_detected INTEGER NOT NULL DEFAULT 0,
    spoilers_blocked INTEGER NOT NULL DEFAULT 0,
    UNIQUE (user_id, stat_date, domain)
);

CREATE INDEX IF NOT EXISTS idx_aggregated_stats_user_date ON aggregated_statistics (user_id, stat_date DESC);

CREATE TABLE IF NOT EXISTS model_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version VARCHAR(64) NOT NULL UNIQUE,
    algorithm VARCHAR(128) NOT NULL,
    artifact_path VARCHAR(512) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    training_samples INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS model_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_version_id UUID NOT NULL REFERENCES model_versions(id) ON DELETE CASCADE,
    dataset_split VARCHAR(32) NOT NULL DEFAULT 'test',
    accuracy DOUBLE PRECISION NOT NULL,
    precision_score DOUBLE PRECISION NOT NULL,
    recall_score DOUBLE PRECISION NOT NULL,
    f1_score DOUBLE PRECISION NOT NULL,
    false_positive_rate DOUBLE PRECISION NOT NULL,
    false_negative_rate DOUBLE PRECISION NOT NULL,
    confusion_matrix JSONB NOT NULL,
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- Anti-Spoilix Security Audit Logs Schema
-- ============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(128) NOT NULL,
    resource_type VARCHAR(64) NOT NULL,
    resource_id VARCHAR(128),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_hash VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_time ON audit_logs (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_time ON audit_logs (action, created_at DESC);

CREATE TABLE IF NOT EXISTS system_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- Anti-Spoilix Row Level Security (RLS) Policies
-- Requires setting `SET LOCAL app.current_user_id = '<uuid>';` per request session.
-- ============================================================================
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_watchlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_content_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE detection_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE detection_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE detection_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE protection_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE protected_websites ENABLE ROW LEVEL SECURITY;
ALTER TABLE aggregated_statistics ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_profiles_owner_policy ON user_profiles
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY user_preferences_owner_policy ON user_preferences
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY privacy_consents_owner_policy ON privacy_consents
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY user_watchlists_owner_policy ON user_watchlists
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY user_content_progress_owner_policy ON user_content_progress
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY detection_history_owner_policy ON detection_history
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY detection_events_owner_policy ON detection_events
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY detection_feedback_owner_policy ON detection_feedback
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY protection_rules_owner_policy ON protection_rules
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY custom_keywords_owner_policy ON custom_keywords
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY protected_websites_owner_policy ON protected_websites
    USING (user_id::text = current_setting('app.current_user_id', true));

CREATE POLICY aggregated_statistics_owner_policy ON aggregated_statistics
    USING (user_id::text = current_setting('app.current_user_id', true));


-- ============================================================================
-- Anti-Spoilix Initial Catalog Seed Data (Fallback Metadata & Reference Titles)
-- ============================================================================
INSERT INTO content_catalog (id, tmdb_id, media_type, title, original_title, overview, release_date, total_seasons, total_episodes, genres, keywords, metadata_source)
VALUES
    ('11111111-1111-1111-1111-111111111101', 1396, 'tv', 'Breaking Bad', 'Breaking Bad', 'A chemistry teacher diagnosed with cancer turns to manufacturing methamphetamine.', '2008-01-20', 5, 62, '["Drama","Crime"]'::jsonb, '["walter white","heisenberg","jesse pinkman","hank schrader","gus fring"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111102', 95396, 'tv', 'Severance', 'Severance', 'Employees undergo a surgical procedure separating work memories from personal memories.', '2022-02-18', 2, 19, '["Drama","Mystery","Sci-Fi"]'::jsonb, '["lumon","mark scout","helly","innie","outie","gemma"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111103', 66732, 'tv', 'Stranger Things', 'Stranger Things', 'A young boy vanishes in a small town uncovering secret experiments and supernatural forces.', '2016-07-15', 5, 42, '["Drama","Mystery","Sci-Fi"]'::jsonb, '["hawkins","eleven","upside down","vecna","hopper"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111104', 299534, 'movie', 'Avengers: Endgame', 'Avengers: Endgame', 'The remaining Avengers assemble once more to reverse Thanos actions.', '2019-04-26', 1, 1, '["Action","Adventure","Sci-Fi"]'::jsonb, '["tony stark","iron man","thanos","steve rogers","natasha romanoff"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111105', 1429, 'anime', 'Attack on Titan', 'Shingeki no Kyojin', 'Humanity fights for survival behind giant walls against humanoid Titans.', '2013-04-07', 4, 89, '["Animation","Action","Drama"]'::jsonb, '["eren yeager","mikasa","levi","titans","marley","rumbling"]'::jsonb, 'seed'),
    ('11111111-1111-1111-1111-111111111106', 100088, 'tv', 'The Last of Us', 'The Last of Us', 'Joel and Ellie trek across a post-pandemic United States.', '2023-01-15', 2, 16, '["Drama","Action","Sci-Fi"]'::jsonb, '["joel","ellie","fireflies","abby","cordyceps"]'::jsonb, 'seed')
ON CONFLICT (tmdb_id) DO NOTHING;

