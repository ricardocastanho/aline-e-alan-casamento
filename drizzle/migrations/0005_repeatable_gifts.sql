ALTER TABLE public.gift_selections
  ADD COLUMN quantity integer NOT NULL DEFAULT 1
  CONSTRAINT gift_selections_quantity_check CHECK (quantity BETWEEN 1 AND 20);

ALTER TABLE public.gift_selections
  DROP CONSTRAINT gift_selections_guest_id_gift_id_key;

CREATE UNIQUE INDEX gift_selections_one_pending_per_gift
  ON public.gift_selections (guest_id, gift_id)
  WHERE payment_status = 'pending';

DROP FUNCTION IF EXISTS public.replace_gift_selections(uuid, text, uuid[]);

CREATE OR REPLACE FUNCTION public.replace_gift_selections(_guest_id uuid, _token_hash text, _items jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _gift_ids uuid[];
  _item record;
BEGIN
  PERFORM 1 FROM public.guest_gift_access WHERE guest_id = _guest_id AND token_hash = _token_hash FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' THEN RETURN false; END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(_items) AS elem
    WHERE (elem->>'gift_id') IS NULL
       OR (elem->>'quantity') IS NULL
       OR (elem->>'gift_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (elem->>'quantity') !~ '^[0-9]+$'
       OR (elem->>'quantity')::integer < 1
       OR (elem->>'quantity')::integer > 20
  ) THEN
    RETURN false;
  END IF;

  SELECT coalesce(array_agg((elem->>'gift_id')::uuid ORDER BY elem->>'gift_id'), ARRAY[]::uuid[])
  INTO _gift_ids
  FROM jsonb_array_elements(_items) AS elem;

  IF cardinality(_gift_ids) <> (SELECT count(DISTINCT x) FROM unnest(_gift_ids) x) THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(_gift_ids) AS x
    LEFT JOIN public.gifts g ON g.id = x AND g.active
    WHERE g.id IS NULL
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.gift_selections
  SET payment_id = NULL, updated_at = now()
  WHERE guest_id = _guest_id AND payment_status = 'pending';

  DELETE FROM public.gift_selections
  WHERE guest_id = _guest_id
    AND payment_status = 'pending'
    AND NOT (gift_id = ANY(_gift_ids));

  FOR _item IN
    SELECT (elem->>'gift_id')::uuid AS gift_id, (elem->>'quantity')::integer AS quantity
    FROM jsonb_array_elements(_items) AS elem
  LOOP
    UPDATE public.gift_selections
    SET quantity = _item.quantity, updated_at = now()
    WHERE guest_id = _guest_id
      AND gift_id = _item.gift_id
      AND payment_status = 'pending';

    IF NOT FOUND THEN
      INSERT INTO public.gift_selections (guest_id, gift_id, price_cents_at_selection, quantity)
      SELECT _guest_id, g.id, g.price_cents, _item.quantity
      FROM public.gifts g
      WHERE g.id = _item.gift_id AND g.active;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_gift_selections(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_gift_selections(uuid, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.prepare_gift_payment(_guest_id uuid, _token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  _amount integer;
  _payment_id uuid;
  _checkout_url text;
  _pending_selection_ids uuid[];
  _recent_created_at timestamptz;
  _items jsonb;
BEGIN
  PERFORM 1 FROM public.guest_gift_access WHERE guest_id = _guest_id AND token_hash = _token_hash FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'access');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_guest_id::text));

  SELECT coalesce(array_agg(id ORDER BY id), ARRAY[]::uuid[])
  INTO _pending_selection_ids
  FROM public.gift_selections
  WHERE guest_id = _guest_id AND payment_status = 'pending';

  IF cardinality(_pending_selection_ids) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'empty');
  END IF;

  SELECT coalesce(sum(price_cents_at_selection * quantity), 0)::integer INTO _amount
  FROM public.gift_selections
  WHERE guest_id = _guest_id AND payment_status = 'pending';

  IF _amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'empty');
  END IF;

  SELECT p.id, p.checkout_url
  INTO _payment_id, _checkout_url
  FROM public.payments p
  WHERE p.guest_id = _guest_id
    AND p.status = 'pending'
    AND p.amount_cents = _amount
    AND (
      SELECT coalesce(array_agg(gs.id ORDER BY gs.id), ARRAY[]::uuid[])
      FROM public.gift_selections gs
      WHERE gs.payment_id = p.id AND gs.payment_status = 'pending'
    ) = _pending_selection_ids
  ORDER BY p.created_at DESC
  LIMIT 1;

  IF _payment_id IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'gift_id', gs.gift_id,
      'name', g.name,
      'price_cents', gs.price_cents_at_selection,
      'quantity', gs.quantity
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

  INSERT INTO public.payments (guest_id, amount_cents, status)
  VALUES (_guest_id, _amount, 'pending')
  RETURNING id INTO _payment_id;

  UPDATE public.gift_selections
  SET payment_id = _payment_id, updated_at = now()
  WHERE guest_id = _guest_id AND payment_status = 'pending';

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'gift_id', gs.gift_id,
    'name', g.name,
    'price_cents', gs.price_cents_at_selection,
    'quantity', gs.quantity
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
