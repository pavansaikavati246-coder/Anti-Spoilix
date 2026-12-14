-- ============================================================================
-- Anti-Spoilix Migration 0005: Single Authorized Super Admin Enforcement
-- Only pavansaikavati246@gmail.com may hold SUPER_ADMIN; all others are USER.
-- ============================================================================

-- Demote any other user_roles / users to USER
UPDATE public.user_roles ur
SET role = 'user'
FROM public.users u
WHERE ur.user_id = u.id
  AND LOWER(u.email) <> 'pavansaikavati246@gmail.com'
  AND ur.role <> 'user';

UPDATE public.users
SET role = CASE
    WHEN LOWER(email) = 'pavansaikavati246@gmail.com' THEN 'SUPER_ADMIN'
    ELSE 'USER'
END;

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin'
FROM public.users
WHERE LOWER(email) = 'pavansaikavati246@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;

-- Delete any non-super_admin stale 'user' role row if super_admin exists for primary owner, or keep clean
DELETE FROM public.user_roles ur
USING public.users u
WHERE ur.user_id = u.id
  AND LOWER(u.email) = 'pavansaikavati246@gmail.com'
  AND ur.role <> 'super_admin';

-- Enforce in trigger so nobody else can ever be granted super_admin/admin
CREATE OR REPLACE FUNCTION public.enforce_single_super_admin_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_email TEXT;
BEGIN
    SELECT LOWER(email) INTO target_email FROM public.users WHERE id = NEW.user_id;
    IF NEW.role IN ('super_admin', 'admin') AND COALESCE(target_email, '') <> 'pavansaikavati246@gmail.com' THEN
        RAISE EXCEPTION 'Only pavansaikavati246@gmail.com is authorized for administrator privileges.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_single_super_admin ON public.user_roles;
CREATE TRIGGER trg_enforce_single_super_admin
    BEFORE INSERT OR UPDATE ON public.user_roles
    FOR EACH ROW EXECUTE FUNCTION public.enforce_single_super_admin_role();

-- Restrict RLS is_super_admin() check strictly to pavansaikavati246@gmail.com + super_admin role
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.users u
        JOIN public.user_roles ur ON ur.user_id = u.id
        WHERE u.id = public.current_actor_id()
          AND LOWER(u.email) = 'pavansaikavati246@gmail.com'
          AND ur.role = 'super_admin'
    );
$$;
