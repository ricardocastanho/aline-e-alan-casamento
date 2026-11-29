CREATE TABLE public.payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 guest_id uuid NOT NULL REFERENCES public.guests(id) ON DELETE CASCADE,
 amount_cents integer NOT NULL CHECK (amount_cents > 0),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'refunded', 'charged_back')),
 mercado_pago_preference_id text,
 mercado_pago_payment_id text,
 checkout_url text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payments_mercado_pago_payment_id_unique ON public.payments (mercado_pago_payment_id) WHERE mercado_pago_payment_id IS NOT NULL;
CREATE INDEX payments_guest_id_status_idx ON public.payments (guest_id, status);
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.gift_selections
 ADD COLUMN payment_id uuid REFERENCES public.payments(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.replace_gift_selections(_guest_id uuid, _token_hash text, _gift_ids uuid[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM 1 FROM public.guest_gift_access WHERE guest_id = _guest_id AND token_hash = _token_hash FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF cardinality(_gift_ids) <> (SELECT count(DISTINCT x) FROM unnest(_gift_ids) x) THEN RETURN false; END IF;
 IF EXISTS (SELECT 1 FROM unnest(_gift_ids) x LEFT JOIN public.gifts g ON g.id = x AND g.active WHERE g.id IS NULL) THEN RETURN false; END IF;
 UPDATE public.gift_selections SET payment_id = NULL, updated_at = now() WHERE guest_id = _guest_id AND payment_status = 'pending';
 DELETE FROM public.gift_selections WHERE guest_id = _guest_id AND payment_status = 'pending' AND NOT (gift_id = ANY(_gift_ids));
 INSERT INTO public.gift_selections (guest_id, gift_id, price_cents_at_selection)
 SELECT _guest_id, id, price_cents FROM public.gifts WHERE id = ANY(_gift_ids) AND active
 ON CONFLICT (guest_id, gift_id) DO UPDATE SET price_cents_at_selection = EXCLUDED.price_cents_at_selection, payment_status = 'pending', payment_id = NULL, updated_at = now() WHERE public.gift_selections.payment_status = 'cancelled';
 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.prepare_gift_payment(_guest_id uuid, _token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 _amount integer;
 _payment_id uuid;
 _checkout_url text;
 _pending_gift_ids uuid[];
 _recent_created_at timestamptz;
 _items jsonb;
BEGIN
 PERFORM 1 FROM public.guest_gift_access WHERE guest_id = _guest_id AND token_hash = _token_hash FOR UPDATE;
 IF NOT FOUND THEN
  RETURN jsonb_build_object('ok', false, 'reason', 'access');
 END IF;

 PERFORM pg_advisory_xact_lock(hashtext(_guest_id::text));

 SELECT coalesce(array_agg(gift_id ORDER BY gift_id), ARRAY[]::uuid[])
 INTO _pending_gift_ids
 FROM public.gift_selections
 WHERE guest_id = _guest_id AND payment_status = 'pending';

 IF cardinality(_pending_gift_ids) = 0 THEN
  RETURN jsonb_build_object('ok', false, 'reason', 'empty');
 END IF;

 SELECT p.id, p.checkout_url
 INTO _payment_id, _checkout_url
 FROM public.payments p
 WHERE p.guest_id = _guest_id
  AND p.status = 'pending'
  AND (
   SELECT coalesce(array_agg(gs.gift_id ORDER BY gs.gift_id), ARRAY[]::uuid[])
   FROM public.gift_selections gs
   WHERE gs.payment_id = p.id AND gs.payment_status = 'pending'
  ) = _pending_gift_ids
 ORDER BY p.created_at DESC
 LIMIT 1;

 IF _payment_id IS NOT NULL THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object(
   'gift_id', gs.gift_id,
   'name', g.name,
   'price_cents', gs.price_cents_at_selection
  ) ORDER BY g.sort_order, g.name), '[]'::jsonb)
  INTO _items
  FROM public.gift_selections gs
  JOIN public.gifts g ON g.id = gs.gift_id
  WHERE gs.payment_id = _payment_id;

  IF _checkout_url IS NOT NULL THEN
   RETURN jsonb_build_object(
    'ok', true,
    'reuse', true,
    'payment_id', _payment_id,
    'checkout_url', _checkout_url,
    'amount_cents', (SELECT amount_cents FROM public.payments WHERE id = _payment_id),
    'items', _items
   );
  END IF;

  RETURN jsonb_build_object(
   'ok', true,
   'reuse', false,
   'payment_id', _payment_id,
   'amount_cents', (SELECT amount_cents FROM public.payments WHERE id = _payment_id),
   'items', _items
  );
 END IF;

 SELECT max(created_at) INTO _recent_created_at
 FROM public.payments
 WHERE guest_id = _guest_id AND status = 'pending' AND created_at > now() - interval '8 seconds';

 IF _recent_created_at IS NOT NULL THEN
  RETURN jsonb_build_object('ok', false, 'reason', 'rate_limited');
 END IF;

 SELECT coalesce(sum(price_cents_at_selection), 0)::integer INTO _amount
 FROM public.gift_selections
 WHERE guest_id = _guest_id AND payment_status = 'pending';

 IF _amount <= 0 THEN
  RETURN jsonb_build_object('ok', false, 'reason', 'empty');
 END IF;

 INSERT INTO public.payments (guest_id, amount_cents, status)
 VALUES (_guest_id, _amount, 'pending')
 RETURNING id INTO _payment_id;

 UPDATE public.gift_selections
 SET payment_id = _payment_id, updated_at = now()
 WHERE guest_id = _guest_id AND payment_status = 'pending';

 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'gift_id', gs.gift_id,
  'name', g.name,
  'price_cents', gs.price_cents_at_selection
 ) ORDER BY g.sort_order, g.name), '[]'::jsonb)
 INTO _items
 FROM public.gift_selections gs
 JOIN public.gifts g ON g.id = gs.gift_id
 WHERE gs.payment_id = _payment_id;

 RETURN jsonb_build_object(
  'ok', true,
  'reuse', false,
  'payment_id', _payment_id,
  'amount_cents', _amount,
  'items', _items
 );
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_gift_payment(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_gift_payment(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_gift_payment_checkout(_payment_id uuid, _preference_id text, _checkout_url text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 UPDATE public.payments
 SET mercado_pago_preference_id = _preference_id,
     checkout_url = _checkout_url,
     updated_at = now()
 WHERE id = _payment_id AND status = 'pending';
 RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_gift_payment_checkout(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_gift_payment_checkout(uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.apply_mercado_pago_payment(_payment_id uuid, _mp_payment_id text, _status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 _current text;
 _existing_mp text;
 _mapped text;
 _selection_status text;
BEGIN
 SELECT status, mercado_pago_payment_id
 INTO _current, _existing_mp
 FROM public.payments
 WHERE id = _payment_id
 FOR UPDATE;

 IF NOT FOUND THEN
  RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
 END IF;

 IF _existing_mp IS NOT NULL AND _existing_mp <> _mp_payment_id THEN
  IF EXISTS (
   SELECT 1 FROM public.payments
   WHERE mercado_pago_payment_id = _mp_payment_id AND id <> _payment_id
  ) THEN
   RETURN jsonb_build_object('ok', false, 'reason', 'conflict');
  END IF;
 END IF;

 IF EXISTS (
  SELECT 1 FROM public.payments
  WHERE mercado_pago_payment_id = _mp_payment_id AND id <> _payment_id
 ) THEN
  RETURN jsonb_build_object('ok', false, 'reason', 'conflict');
 END IF;

 IF _current = 'approved' THEN
  UPDATE public.payments
  SET mercado_pago_payment_id = coalesce(mercado_pago_payment_id, _mp_payment_id),
      updated_at = now()
  WHERE id = _payment_id;
  RETURN jsonb_build_object('ok', true, 'status', 'approved', 'unchanged', true);
 END IF;

 IF _status = 'approved' THEN
  _mapped := 'approved';
  _selection_status := 'paid';
 ELSIF _status IN ('pending', 'in_process') THEN
  _mapped := 'pending';
  _selection_status := NULL;
 ELSIF _status = 'rejected' THEN
  _mapped := 'rejected';
  _selection_status := 'pending';
 ELSIF _status = 'cancelled' THEN
  _mapped := 'cancelled';
  _selection_status := 'cancelled';
 ELSIF _status = 'refunded' THEN
  _mapped := 'refunded';
  _selection_status := 'cancelled';
 ELSIF _status = 'charged_back' THEN
  _mapped := 'charged_back';
  _selection_status := 'cancelled';
 ELSE
  RETURN jsonb_build_object('ok', true, 'ignored', true, 'status', _status);
 END IF;

 UPDATE public.payments
 SET status = _mapped,
     mercado_pago_payment_id = coalesce(mercado_pago_payment_id, _mp_payment_id),
     updated_at = now()
 WHERE id = _payment_id;

 IF _selection_status IS NOT NULL THEN
  UPDATE public.gift_selections
  SET payment_status = _selection_status,
      updated_at = now()
  WHERE payment_id = _payment_id;
 END IF;

 RETURN jsonb_build_object('ok', true, 'status', _mapped);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_mercado_pago_payment(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_mercado_pago_payment(uuid, text, text) TO service_role;
