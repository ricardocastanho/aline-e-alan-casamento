CREATE TABLE public.wedding_admin_sessions (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL);
GRANT ALL ON public.wedding_admin_sessions TO service_role;
REVOKE ALL ON public.wedding_admin_sessions FROM anon, authenticated;
ALTER TABLE public.wedding_admin_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX wedding_admin_sessions_expiry ON public.wedding_admin_sessions(expires_at);
CREATE TABLE public.wedding_admin_attempts (key_hash text PRIMARY KEY, attempts integer NOT NULL, window_start timestamptz NOT NULL);
GRANT ALL ON public.wedding_admin_attempts TO service_role;
REVOKE ALL ON public.wedding_admin_attempts FROM anon, authenticated;
ALTER TABLE public.wedding_admin_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX wedding_admin_attempts_window ON public.wedding_admin_attempts(window_start);
CREATE FUNCTION public.wedding_admin_take_attempt(_key text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
DELETE FROM public.wedding_admin_attempts WHERE window_start < now() - interval '1 day';
INSERT INTO public.wedding_admin_attempts(key_hash, attempts, window_start) VALUES (_key,1,now())
ON CONFLICT(key_hash) DO UPDATE SET attempts = CASE WHEN wedding_admin_attempts.window_start < now()-interval '15 minutes' THEN 1 ELSE wedding_admin_attempts.attempts+1 END, window_start = CASE WHEN wedding_admin_attempts.window_start < now()-interval '15 minutes' THEN now() ELSE wedding_admin_attempts.window_start END RETURNING attempts INTO n;
RETURN n <= 5;
END $$;
REVOKE ALL ON FUNCTION public.wedding_admin_take_attempt(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wedding_admin_take_attempt(text) TO service_role;
CREATE FUNCTION public.wedding_admin_dashboard(_search text, _status text, _offset integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
WITH stats AS (SELECT count(*) total, count(*) FILTER (WHERE NOT is_companion) primary_guests, count(*) FILTER (WHERE is_companion) companions, count(*) FILTER (WHERE confirmed) confirmed, count(*) FILTER (WHERE NOT confirmed) pending FROM public.guests),
filtered AS (SELECT g.id,g.name,g.is_companion,g.confirmed,g.rsvp_completed,h.name host_name FROM public.guests g LEFT JOIN public.guests h ON h.id=g.host_guest_id WHERE (_search='' OR position(public.normalize_guest_name(_search) in g.normalized_name)>0) AND (_status='all' OR (_status='confirmed' AND g.confirmed) OR (_status='pending' AND NOT g.confirmed))),
page AS (SELECT * FROM filtered ORDER BY name,id LIMIT 25 OFFSET greatest(0,_offset))
SELECT jsonb_build_object('stats',(SELECT to_jsonb(stats) FROM stats),'matching',(SELECT count(*) FROM filtered),'rows',coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY name,id) FROM page),'[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION public.wedding_admin_dashboard(text,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wedding_admin_dashboard(text,text,integer) TO service_role;