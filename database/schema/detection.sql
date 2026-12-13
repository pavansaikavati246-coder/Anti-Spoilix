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

-- Continuously growing multilingual spoiler dataset (deduplicated by text_fingerprint)
CREATE TABLE IF NOT EXISTS spoiler_dataset_samples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    text TEXT NOT NULL,
    text_fingerprint VARCHAR(128) NOT NULL UNIQUE,
    label VARCHAR(32) NOT NULL CHECK (label IN ('non_spoiler', 'potential_spoiler', 'major_spoiler')),
    severity VARCHAR(32) NOT NULL CHECK (severity IN ('non_spoiler', 'potential_spoiler', 'major_spoiler')),
    category VARCHAR(48) NOT NULL CHECK (category IN ('none', 'plot_twist', 'character_death', 'ending_revelation', 'identity_revelation', 'episode_revelation')),
    language VARCHAR(24) NOT NULL DEFAULT 'en',
    content_title VARCHAR(300),
    source VARCHAR(48) NOT NULL DEFAULT 'live_detection',
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    gemini_rationale VARCHAR(500),
    domain VARCHAR(255),
    created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spoiler_dataset_label ON spoiler_dataset_samples (label);
CREATE INDEX IF NOT EXISTS idx_spoiler_dataset_language ON spoiler_dataset_samples (language);
CREATE INDEX IF NOT EXISTS idx_spoiler_dataset_source ON spoiler_dataset_samples (source, created_at DESC);
