-- ============================================================================
-- Anti-Spoilix Migration 0006: Auto-confirm & Auto-register Normal Users (No Email Verification)
-- Except pavansaikavati246@gmail.com (SUPER_ADMIN), all new signups are confirmed
-- immediately in auth.users and provisioned in public.users as role = 'USER'.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.auto_confirm_regular_user_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF LOWER(COALESCE(NEW.email, '')) <> 'pavansaikavati246@gmail.com' THEN
        NEW.email_confirmed_at := COALESCE(NEW.email_confirmed_at, NOW());
        NEW.confirmation_token := '';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_confirm_regular_user ON auth.users;
CREATE TRIGGER trg_auto_confirm_regular_user
    BEFORE INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.auto_confirm_regular_user_signup();

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    resolved_name TEXT;
    resolved_role TEXT;
    resolved_ur_role TEXT;
    norm_email TEXT;
    existing_email_id UUID;
BEGIN
    norm_email := LOWER(COALESCE(NEW.email, ''));
    resolved_name := COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data->>'display_name'), ''),
        NULLIF(SPLIT_PART(norm_email, '@', 1), ''),
        'Anti-Spoilix User'
    );

    IF norm_email = 'pavansaikavati246@gmail.com' THEN
        resolved_role := 'SUPER_ADMIN';
        resolved_ur_role := 'super_admin';
    ELSE
        resolved_role := 'USER';
        resolved_ur_role := 'user';
    END IF;

    -- Avoid unique email collision if a legacy FastAPI row exists with a different UUID
    SELECT id INTO existing_email_id
    FROM public.users
    WHERE LOWER(email) = norm_email AND id <> NEW.id
    LIMIT 1;

    IF existing_email_id IS NOT NULL THEN
        UPDATE public.users
        SET email = CONCAT('legacy_', existing_email_id::text, '_', norm_email)
        WHERE id = existing_email_id;
    END IF;

    INSERT INTO public.users (id, email, password_hash, display_name, role, is_active, is_verified)
    VALUES (
        NEW.id,
        norm_email,
        '!supabase_auth!',
        LEFT(resolved_name, 120),
        resolved_role,
        TRUE,
        (NEW.email_confirmed_at IS NOT NULL OR norm_email <> 'pavansaikavati246@gmail.com')
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        display_name = EXCLUDED.display_name,
        role = CASE
            WHEN LOWER(EXCLUDED.email) = 'pavansaikavati246@gmail.com' THEN 'SUPER_ADMIN'
            ELSE 'USER'
        END,
        is_verified = TRUE,
        updated_at = NOW();

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, resolved_ur_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.user_profiles (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.user_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.privacy_consents (user_id, analytics_opt_in, store_minimal_history)
    VALUES (NEW.id, TRUE, TRUE)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.protection_rules (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;
