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
