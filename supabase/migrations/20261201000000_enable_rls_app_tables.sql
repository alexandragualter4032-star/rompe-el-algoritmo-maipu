-- Close Supabase Data API access to application tables.
-- The app accesses PostgreSQL only from its server-side API using DATABASE_URL;
-- it does not use Supabase's anon/authenticated Data API from the browser.
-- With RLS enabled and no client policies, anon/authenticated requests are denied.

BEGIN;

ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

-- No browser client uses these tables through Supabase's Data API.
REVOKE ALL ON TABLE public.teachers, public.courses, public.student_codes,
  public.progress, public.sessions FROM anon, authenticated;

COMMIT;
