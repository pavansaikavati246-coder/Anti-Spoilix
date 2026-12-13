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
