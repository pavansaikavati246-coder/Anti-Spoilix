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
