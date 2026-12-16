-- ============================================================================
-- Anti-Spoilix Migration 0008: Live Extension Telemetry Realtime & Safe Sync
-- Ensures detection_history, detection_events, and aggregated_statistics
-- stream live into the Super Admin Dashboard via Supabase Realtime.
-- Also preserves strict single SUPER_ADMIN (pavansaikavati246@gmail.com).
-- ============================================================================

-- Ensure role column on public.users cannot be self-escalated by non-super-admins
CREATE OR REPLACE FUNCTION public.prevent_user_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF LOWER(COALESCE(NEW.email, '')) = 'pavansaikavati246@gmail.com' THEN
        NEW.role := 'SUPER_ADMIN';
    ELSE
        NEW.role := 'USER';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_user_role_self_escalation ON public.users;
CREATE TRIGGER trg_prevent_user_role_self_escalation
    BEFORE INSERT OR UPDATE ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_user_role_self_escalation();

-- Enable FULL replica identity and add telemetry tables to supabase_realtime
ALTER TABLE public.detection_history REPLICA IDENTITY FULL;
ALTER TABLE public.detection_events REPLICA IDENTITY FULL;
ALTER TABLE public.aggregated_statistics REPLICA IDENTITY FULL;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY[
        'detection_history',
        'detection_events',
        'aggregated_statistics'
    ])
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = tbl
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        END IF;
    END LOOP;
END $$;
