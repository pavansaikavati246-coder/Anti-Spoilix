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
