ALTER TABLE public.guests
  ADD COLUMN rsvp_completed boolean NOT NULL DEFAULT false;

UPDATE public.guests g
SET rsvp_completed = true
WHERE EXISTS (
  SELECT 1
  FROM public.guest_gift_access a
  WHERE a.guest_id = g.id
     OR a.guest_id = g.host_guest_id
);

CREATE OR REPLACE FUNCTION public.save_rsvp(_guest_name text, _guest_confirmed boolean, _companions jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _host_id uuid;
  _item jsonb;
BEGIN
  INSERT INTO public.guests (name, normalized_name, is_companion, confirmed, rsvp_completed)
  VALUES (_guest_name, public.normalize_guest_name(_guest_name), false, _guest_confirmed, true)
  ON CONFLICT (normalized_name) WHERE host_guest_id IS NULL
  DO UPDATE SET
    name = EXCLUDED.name,
    confirmed = EXCLUDED.confirmed,
    rsvp_completed = true,
    updated_at = now()
  RETURNING id INTO _host_id;

  FOR _item IN SELECT * FROM jsonb_array_elements(_companions) LOOP
    INSERT INTO public.guests (name, normalized_name, is_companion, confirmed, host_guest_id, rsvp_completed)
    VALUES (
      _item->>'name',
      public.normalize_guest_name(_item->>'name'),
      true,
      (_item->>'confirmed')::boolean,
      _host_id,
      true
    )
    ON CONFLICT (host_guest_id, normalized_name) WHERE host_guest_id IS NOT NULL
    DO UPDATE SET
      name = EXCLUDED.name,
      confirmed = EXCLUDED.confirmed,
      rsvp_completed = true,
      updated_at = now();
  END LOOP;

  RETURN _host_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_rsvp(text, boolean, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_rsvp(text, boolean, jsonb) TO service_role;
