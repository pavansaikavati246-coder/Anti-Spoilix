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
