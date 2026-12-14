-- ============================================================================
-- Anti-Spoilix Migration 0004:
-- 1. users.role ('SUPER_ADMIN' | 'USER') synced with user_roles
-- 2. spoilers (id, user_id, keyword, movie, created_at) cross-user Realtime block feed
-- 3. global_blocklist (id, keyword, created_at)
-- ============================================================================

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS role VARCHAR(32) NOT NULL DEFAULT 'USER';

ALTER TABLE public.spoilers
    ADD COLUMN IF NOT EXISTS keyword VARCHAR(200),
    ADD COLUMN IF NOT EXISTS movie VARCHAR(300);

ALTER TABLE public.spoilers
    ALTER COLUMN content_snippet SET DEFAULT '';

ALTER TABLE public.global_blocklist
    ADD COLUMN IF NOT EXISTS keyword VARCHAR(200);

-- Backfill users.role from user_roles
UPDATE public.users u
SET role = CASE
    WHEN EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = u.id AND ur.role IN ('super_admin', 'SUPER_ADMIN')
    ) THEN 'SUPER_ADMIN'
    ELSE 'USER'
END;

-- Backfill global_blocklist.keyword from term
UPDATE public.global_blocklist
SET keyword = COALESCE(keyword, term),
    term = COALESCE(term, keyword)
WHERE keyword IS NULL OR term IS NULL;

-- Keep users.role automatically synced when user_roles changes
CREATE OR REPLACE FUNCTION public.sync_user_role_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_uid UUID;
BEGIN
    target_uid := COALESCE(NEW.user_id, OLD.user_id);
    UPDATE public.users u
    SET role = CASE
        WHEN EXISTS (
            SELECT 1 FROM public.user_roles ur
            WHERE ur.user_id = target_uid AND ur.role IN ('super_admin', 'SUPER_ADMIN')
        ) THEN 'SUPER_ADMIN'
        ELSE 'USER'
    END
    WHERE u.id = target_uid;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_user_role_column ON public.user_roles;
CREATE TRIGGER trg_sync_user_role_column
    AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
    FOR EACH ROW EXECUTE FUNCTION public.sync_user_role_column();

-- Keep global_blocklist keyword <-> term aligned
CREATE OR REPLACE FUNCTION public.sync_global_blocklist_keyword()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.term := COALESCE(NULLIF(TRIM(NEW.term), ''), NULLIF(TRIM(NEW.keyword), ''));
    NEW.keyword := COALESCE(NULLIF(TRIM(NEW.keyword), ''), NEW.term);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_global_blocklist_keyword ON public.global_blocklist;
CREATE TRIGGER trg_sync_global_blocklist_keyword
    BEFORE INSERT OR UPDATE ON public.global_blocklist
    FOR EACH ROW EXECUTE FUNCTION public.sync_global_blocklist_keyword();

-- Prevent non-super-admins from self-modifying users.role / is_active / is_verified
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_column_edit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') AND NOT public.is_super_admin() THEN
        NEW.role := OLD.role;
        NEW.is_active := OLD.is_active;
        NEW.is_verified := OLD.is_verified;
    END IF;
    RETURN NEW;
END;
$$;

-- Allow authenticated clients to receive shared spoiler keyword broadcasts via Realtime
-- while keeping INSERT/UPDATE/DELETE strictly locked to user_id = current_actor_id()
DROP POLICY IF EXISTS spoilers_select_policy ON public.spoilers;
CREATE POLICY spoilers_select_policy ON public.spoilers
    FOR SELECT USING (
        user_id = public.current_actor_id()
        OR public.is_super_admin()
        OR (public.current_actor_id() IS NOT NULL AND keyword IS NOT NULL AND is_blocked = TRUE)
    );
