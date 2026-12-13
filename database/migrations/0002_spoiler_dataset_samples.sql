-- ============================================================================
-- Anti-Spoilix Migration 0002: Infinite Multilingual Spoiler Dataset Table
-- ============================================================================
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
