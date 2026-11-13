CREATE OR REPLACE FUNCTION public.create_invoice(inv jsonb, items jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  new_id bigint;
  itype text := coalesce(inv->>'invoice_type', 'gst');
  tmode text;
  idate date := coalesce(nullif(inv->>'invoice_date', '')::date, current_date);
  v_fy text;
  seq int;
  prefix text;
  it jsonb;
  ln int := 0;
  q numeric; r numeric; dp numeric; gr numeric;
  l_gross numeric; l_disc numeric; l_tax numeric; l_c numeric; l_s numeric; l_i numeric; l_taxable numeric;
  t_gross numeric := 0; t_disc numeric := 0; t_taxable numeric := 0; t_c numeric := 0; t_s numeric := 0; t_i numeric := 0;
  total numeric;
  do_stock boolean := coalesce((inv->>'reduce_stock')::boolean, true);
BEGIN
  IF NOT public.can_manage(auth.uid()) THEN
    RAISE EXCEPTION 'permission denied: only admins and store managers can create invoices';
  END IF;
  IF itype NOT IN ('gst','non_gst') THEN RAISE EXCEPTION 'Unknown bill type'; END IF;
  IF coalesce(btrim(inv->>'party_name'), '') = '' THEN RAISE EXCEPTION 'Add the party name'; END IF;
  IF jsonb_array_length(coalesce(items, '[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'Add at least one item'; END IF;

  tmode := CASE WHEN itype = 'non_gst' THEN 'none'
                WHEN inv->>'tax_mode' = 'inter' THEN 'inter' ELSE 'intra' END;

  IF extract(month FROM idate) >= 4 THEN
    v_fy := extract(year FROM idate)::int || '-' || lpad(((extract(year FROM idate)::int + 1) % 100)::text, 2, '0');
  ELSE
    v_fy := (extract(year FROM idate)::int - 1) || '-' || lpad((extract(year FROM idate)::int % 100)::text, 2, '0');
  END IF;

  SELECT CASE WHEN itype = 'gst' THEN gst_prefix ELSE non_gst_prefix END INTO prefix FROM public.company_settings WHERE id = 1;
  prefix := coalesce(nullif(btrim(prefix), ''), CASE WHEN itype = 'gst' THEN 'INV' ELSE 'EST' END);

  INSERT INTO public.invoice_counters (fy, invoice_type, last_no) VALUES (v_fy, itype, 1)
  ON CONFLICT (fy, invoice_type) DO UPDATE SET last_no = public.invoice_counters.last_no + 1
  RETURNING last_no INTO seq;

  INSERT INTO public.invoices (invoice_no, invoice_type, tax_mode, invoice_date, customer_id, party_name, party_address,
    party_state, party_gstin, party_contact, party_email, shipping_address, place_of_supply, notes, reduce_stock)
  VALUES (prefix || '/' || v_fy || '/' || lpad(seq::text, 4, '0'), itype, tmode, idate,
    nullif(inv->>'customer_id', '')::bigint, btrim(inv->>'party_name'), nullif(inv->>'party_address', ''),
    nullif(inv->>'party_state', ''), nullif(inv->>'party_gstin', ''), nullif(inv->>'party_contact', ''),
    nullif(inv->>'party_email', ''), nullif(inv->>'shipping_address', ''), nullif(inv->>'place_of_supply', ''),
    nullif(inv->>'notes', ''), do_stock)
  RETURNING id INTO new_id;

  FOR it IN SELECT * FROM jsonb_array_elements(items) LOOP
    ln := ln + 1;
    q := coalesce(nullif(it->>'qty', '')::numeric, 0);
    r := coalesce(nullif(it->>'rate', '')::numeric, 0);
    dp := least(greatest(coalesce(nullif(it->>'discount_pct', '')::numeric, 0), 0), 100);
    gr := CASE WHEN itype = 'non_gst' THEN 0 ELSE greatest(coalesce(nullif(it->>'gst_rate', '')::numeric, 0), 0) END;
    IF q <= 0 THEN RAISE EXCEPTION 'Line %: quantity must be more than zero', ln; END IF;
    IF coalesce(btrim(it->>'description'), '') = '' THEN RAISE EXCEPTION 'Line %: add an item name', ln; END IF;

    l_gross := round(q * r, 2);
    l_disc := round(l_gross * dp / 100, 2);
    l_taxable := l_gross - l_disc;
    l_tax := round(l_taxable * gr / 100, 2);
    IF tmode = 'inter' THEN
      l_i := l_tax; l_c := 0; l_s := 0;
    ELSIF tmode = 'intra' THEN
      l_c := round(l_tax / 2, 2); l_s := l_tax - l_c; l_i := 0;
    ELSE
      l_c := 0; l_s := 0; l_i := 0;
    END IF;

    INSERT INTO public.invoice_items (invoice_id, line_no, product_id, description, barcode, hsn_code, unit, qty, rate,
      discount_pct, gst_rate, gross, discount, taxable, cgst, sgst, igst, amount)
    VALUES (new_id, ln, nullif(it->>'product_id', '')::bigint, btrim(it->>'description'), nullif(it->>'barcode', ''),
      nullif(it->>'hsn_code', ''), nullif(it->>'unit', ''), q, r, dp, gr, l_gross, l_disc, l_taxable, l_c, l_s, l_i,
      l_taxable + l_c + l_s + l_i);

    IF do_stock AND nullif(it->>'product_id', '') IS NOT NULL THEN
      INSERT INTO public.stock_movements (product_id, qty_change, kind, invoice_id, note)
      VALUES ((it->>'product_id')::bigint, -q, 'invoice', new_id, 'Invoice line ' || ln);
    END IF;

    t_gross := t_gross + l_gross; t_disc := t_disc + l_disc; t_taxable := t_taxable + l_taxable;
    t_c := t_c + l_c; t_s := t_s + l_s; t_i := t_i + l_i;
  END LOOP;

  total := t_taxable + t_c + t_s + t_i;
  UPDATE public.invoices SET subtotal = t_gross, discount_total = t_disc, taxable_total = t_taxable,
    cgst_total = t_c, sgst_total = t_s, igst_total = t_i,
    round_off = round(total) - total, grand_total = round(total)
  WHERE id = new_id;

  RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION public.create_invoice(jsonb, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_invoice(jsonb, jsonb) TO authenticated;