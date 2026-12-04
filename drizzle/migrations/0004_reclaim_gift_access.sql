CREATE OR REPLACE FUNCTION public.save_rsvp_with_gift_access(_guest_name text, _guest_confirmed boolean, _companions jsonb, _token_hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE _guest_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(public.normalize_guest_name(_guest_name)));
  _guest_id := public.save_rsvp(_guest_name, _guest_confirmed, _companions);
  INSERT INTO public.guest_gift_access (guest_id, token_hash)
  VALUES (_guest_id, _token_hash)
  ON CONFLICT (guest_id) DO UPDATE SET token_hash = EXCLUDED.token_hash;
  RETURN _guest_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_rsvp_with_gift_access(text, boolean, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_rsvp_with_gift_access(text, boolean, jsonb, text) TO service_role;
