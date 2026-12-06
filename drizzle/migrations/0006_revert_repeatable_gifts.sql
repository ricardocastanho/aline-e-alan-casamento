-- Undo 0005_repeatable_gifts: restore one row per guest/gift and the uuid[] RPC.

DELETE FROM public.gift_selections
WHERE id IN (
  SELECT id
  FROM (
    SELECT id,
           row_number() OVER (
             PARTITION BY guest_id, gift_id
             ORDER BY
               CASE payment_status
                 WHEN 'paid' THEN 0
                 WHEN 'pending' THEN 1
                 ELSE 2
               END,
               created_at ASC,
               id ASC
           ) AS rn
    FROM public.gift_selections
  ) ranked
  WHERE rn > 1
);

DROP INDEX IF EXISTS public.gift_selections_one_pending_per_gift;

ALTER TABLE public.gift_selections
  DROP CONSTRAINT IF EXISTS gift_selections_quantity_check;

ALTER TABLE public.gift_selections
  DROP COLUMN IF EXISTS quantity;

ALTER TABLE public.gift_selections
  ADD CONSTRAINT gift_selections_guest_id_gift_id_key UNIQUE (guest_id, gift_id);

DROP FUNCTION IF EXISTS public.replace_gift_selections(uuid, text, jsonb);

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

REVOKE ALL ON FUNCTION public.replace_gift_selections(uuid, text, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_gift_selections(uuid, text, uuid[]) TO service_role;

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
