-- ============================================================================
-- Anti-Spoilix Migration 0009: Full Content Types & Wiki/Movie Portal Domains
-- Adds web_series, short_film, shorts to global & personal movie blacklists.
-- ============================================================================

ALTER TABLE public.global_movie_blacklist
    DROP CONSTRAINT IF EXISTS global_movie_blacklist_content_type_check;

ALTER TABLE public.global_movie_blacklist
    ADD CONSTRAINT global_movie_blacklist_content_type_check
    CHECK (content_type IN ('movie', 'series', 'web_series', 'short_film', 'shorts', 'anime', 'book', 'upcoming'));

ALTER TABLE public.user_movie_blacklist
    ADD COLUMN IF NOT EXISTS content_type VARCHAR(32) NOT NULL DEFAULT 'movie';

ALTER TABLE public.user_movie_blacklist
    DROP CONSTRAINT IF EXISTS user_movie_blacklist_content_type_check;

ALTER TABLE public.user_movie_blacklist
    ADD CONSTRAINT user_movie_blacklist_content_type_check
    CHECK (content_type IN ('movie', 'series', 'web_series', 'short_film', 'shorts', 'anime', 'book', 'upcoming'));

-- Ensure Wikipedia is available as a configurable website entry alongside movie portals
INSERT INTO public.global_website_settings (
    domain, display_name, protection_scope, default_blocking_enabled, is_mandatory, is_active, is_archived
) VALUES
    ('wikipedia.org', 'Wikipedia (Plot & Film Articles)', 'movie_based', FALSE, FALSE, TRUE, FALSE)
ON CONFLICT (domain) DO NOTHING;
