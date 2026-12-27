-- Reliable Vision security hardening migration (2026-12-27)
-- Apply this new migration to existing Supabase projects after the earlier Stage 2/3 migrations.
-- It removes the previously-created permissive import_batches policy and prevents profile self-promotion.

BEGIN;

-- Users may create only their own non-admin profile. The signup trigger below is SECURITY DEFINER.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Profiles insert policy" ON public.profiles;
CREATE POLICY "Profiles insert policy" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((id = auth.uid() AND role = 'user') OR public.is_admin());

-- Remove the old unrestricted import-batches policy, including from databases
-- that already ran the older Excel migration before it was corrected in Git.
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow full access on import_batches" ON public.import_batches;
DROP POLICY IF EXISTS "Import batches select policy" ON public.import_batches;
DROP POLICY IF EXISTS "Import batches insert policy" ON public.import_batches;
DROP POLICY IF EXISTS "Import batches delete policy" ON public.import_batches;
CREATE POLICY "Import batches select policy" ON public.import_batches
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Import batches insert policy" ON public.import_batches
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Import batches update policy" ON public.import_batches
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Import batches delete policy" ON public.import_batches
  FOR DELETE TO authenticated USING (public.is_admin());
REVOKE ALL PRIVILEGES ON TABLE public.import_batches FROM anon;

-- Replace the signup trigger function so only the explicitly named owner
-- identities in the existing allow-list receive an admin profile on signup.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    assigned_role TEXT := 'user';
BEGIN
    IF lower(NEW.email) IN ('santhosh.rv.work@gmail.com', 'santhosh.r2022b@vitstudent.ac.in') THEN
        assigned_role := 'admin';
    END IF;

    INSERT INTO public.profiles (id, full_name, role)
    VALUES (
        NEW.id,
        coalesce(NEW.raw_user_meta_data->>'full_name', 'User'),
        assigned_role
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog, pg_temp;

COMMIT;

-- Verify after applying:
-- SELECT policyname, roles, cmd, qual, with_check FROM pg_policies
-- WHERE schemaname = 'public' AND tablename IN ('profiles', 'import_batches');
-- Expected: no 'Allow full access on import_batches' policy; import_batches policies all require public.is_admin().
