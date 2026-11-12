-- Who may record stock and bills: admins and store managers
CREATE OR REPLACE FUNCTION public.can_manage(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','store_manager'))
$$;

-- Product barcode + tax details
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS barcode text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS hsn_code text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS gst_rate numeric NOT NULL DEFAULT 0;
UPDATE public.products SET barcode = 'P' || lpad(id::text, 8, '0') WHERE barcode IS NULL OR barcode = '';
CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_key ON public.products (barcode) WHERE barcode IS NOT NULL;

CREATE OR REPLACE FUNCTION public.set_product_barcode()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.barcode IS NULL OR btrim(NEW.barcode) = '' THEN
    NEW.barcode := 'P' || lpad(NEW.id::text, 8, '0');
  ELSE
    NEW.barcode := btrim(NEW.barcode);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS products_set_barcode ON public.products;
CREATE TRIGGER products_set_barcode BEFORE INSERT OR UPDATE OF barcode ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_product_barcode();

-- Customer billing details
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS email text;

-- Business details printed on invoices (single row)
CREATE TABLE public.company_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name text NOT NULL DEFAULT '',
  address text,
  state text,
  gstin text,
  phone text,
  email text,
  bank_details text,
  terms text,
  gst_prefix text NOT NULL DEFAULT 'INV',
  non_gst_prefix text NOT NULL DEFAULT 'EST',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.company_settings TO authenticated;
GRANT ALL ON public.company_settings TO service_role;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read" ON public.company_settings FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
CREATE POLICY "admin insert" ON public.company_settings FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin update" ON public.company_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Invoices
CREATE TABLE public.invoices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_no text NOT NULL UNIQUE,
  invoice_type text NOT NULL CHECK (invoice_type IN ('gst','non_gst')),
  tax_mode text NOT NULL DEFAULT 'intra' CHECK (tax_mode IN ('intra','inter','none')),
  invoice_date date NOT NULL DEFAULT current_date,
  customer_id bigint REFERENCES public.customers(id) ON DELETE SET NULL,
  party_name text NOT NULL,
  party_address text,
  party_state text,
  party_gstin text,
  party_contact text,
  party_email text,
  shipping_address text,
  place_of_supply text,
  notes text,
  subtotal numeric NOT NULL DEFAULT 0,
  discount_total numeric NOT NULL DEFAULT 0,
  taxable_total numeric NOT NULL DEFAULT 0,
  cgst_total numeric NOT NULL DEFAULT 0,
  sgst_total numeric NOT NULL DEFAULT 0,
  igst_total numeric NOT NULL DEFAULT 0,
  round_off numeric NOT NULL DEFAULT 0,
  grand_total numeric NOT NULL DEFAULT 0,
  reduce_stock boolean NOT NULL DEFAULT true,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO service_role;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read" ON public.invoices FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
CREATE POLICY "admin delete" ON public.invoices FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.invoice_items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id bigint NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  line_no int NOT NULL DEFAULT 1,
  product_id bigint REFERENCES public.products(id) ON DELETE SET NULL,
  description text NOT NULL,
  barcode text,
  hsn_code text,
  unit text,
  qty numeric NOT NULL,
  rate numeric NOT NULL DEFAULT 0,
  discount_pct numeric NOT NULL DEFAULT 0,
  gst_rate numeric NOT NULL DEFAULT 0,
  gross numeric NOT NULL DEFAULT 0,
  discount numeric NOT NULL DEFAULT 0,
  taxable numeric NOT NULL DEFAULT 0,
  cgst numeric NOT NULL DEFAULT 0,
  sgst numeric NOT NULL DEFAULT 0,
  igst numeric NOT NULL DEFAULT 0,
  amount numeric NOT NULL DEFAULT 0
);
CREATE INDEX invoice_items_invoice_idx ON public.invoice_items (invoice_id);
GRANT SELECT ON public.invoice_items TO authenticated;
GRANT ALL ON public.invoice_items TO service_role;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read" ON public.invoice_items FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));

-- Running invoice numbers per financial year and bill type (used only by create_invoice)
CREATE TABLE public.invoice_counters (
  fy text NOT NULL,
  invoice_type text NOT NULL,
  last_no int NOT NULL DEFAULT 0,
  PRIMARY KEY (fy, invoice_type)
);
GRANT ALL ON public.invoice_counters TO service_role;
ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;

-- Every barcode scan and invoice line that changes stock
CREATE TABLE public.stock_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty_change numeric NOT NULL CHECK (qty_change <> 0),
  kind text NOT NULL CHECK (kind IN ('scan_in','scan_out','invoice','adjust')),
  invoice_id bigint REFERENCES public.invoices(id) ON DELETE CASCADE,
  note text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_product_idx ON public.stock_movements (product_id);
GRANT SELECT, INSERT, DELETE ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read" ON public.stock_movements FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
CREATE POLICY "managers scan" ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK (public.can_manage(auth.uid()) AND kind IN ('scan_in','scan_out','adjust') AND invoice_id IS NULL);
CREATE POLICY "managers undo scans" ON public.stock_movements FOR DELETE TO authenticated
  USING (public.can_manage(auth.uid()) AND kind IN ('scan_in','scan_out','adjust'));

-- Current stock per product: opening qty + purchases - purchase returns - used in production
-- + produced - sold + customer returns + scans / invoices
CREATE OR REPLACE VIEW public.product_stock WITH (security_invoker = true) AS
SELECT p.id AS product_id,
  p.qty
  + COALESCE((SELECT sum(x.qty) FROM public.purchases x WHERE x.product_id = p.id), 0)
  - COALESCE((SELECT sum(x.return_qty) FROM public.purchase_returns x WHERE x.product_id = p.id), 0)
  - COALESCE((SELECT sum(x.used_qty) FROM public.production_materials x WHERE x.product_id = p.id), 0)
  + COALESCE((SELECT sum(x.qty) FROM public.productions x WHERE x.product_id = p.id), 0)
  - COALESCE((SELECT sum(x.qty) FROM public.sales x WHERE x.product_id = p.id), 0)
  + COALESCE((SELECT sum(x.return_qty) FROM public.sales_returns x WHERE x.product_id = p.id), 0)
  + COALESCE((SELECT sum(x.qty_change) FROM public.stock_movements x WHERE x.product_id = p.id), 0)
  AS current_qty
FROM public.products p;
GRANT SELECT ON public.product_stock TO authenticated;
GRANT SELECT ON public.product_stock TO service_role;

-- Never let a scan-out or invoice take stock below zero
CREATE OR REPLACE FUNCTION public.guard_stock_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  avail numeric;
  pname text;
BEGIN
  IF NEW.qty_change < 0 THEN
    SELECT current_qty INTO avail FROM public.product_stock WHERE product_id = NEW.product_id;
    IF coalesce(avail, 0) + NEW.qty_change < 0 THEN
      SELECT name INTO pname FROM public.products WHERE id = NEW.product_id;
      RAISE EXCEPTION 'Not enough stock for %: only % left', pname, coalesce(avail, 0);
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stock_movements_guard BEFORE INSERT ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.guard_stock_movement();

-- Find a product by its barcode
CREATE OR REPLACE FUNCTION public.find_product_by_barcode(_code text)
RETURNS TABLE (id bigint, name text, unit text, price numeric, type text, barcode text, hsn_code text, gst_rate numeric, current_qty numeric)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT p.id, p.name, p.unit, p.price, p.type, p.barcode, p.hsn_code, p.gst_rate, s.current_qty
  FROM public.products p JOIN public.product_stock s ON s.product_id = p.id
  WHERE p.barcode = btrim(_code)
  LIMIT 1
$$;
GRANT EXECUTE ON FUNCTION public.find_product_by_barcode(text) TO authenticated;

-- Create an invoice with an automatic number, tax calculation and stock reduction
CREATE OR REPLACE FUNCTION public.create_invoice(inv jsonb, items jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  new_id bigint;
  itype text := coalesce(inv->>'invoice_type', 'gst');
  tmode text;
  idate date := coalesce(nullif(inv->>'invoice_date', '')::date, current_date);
  fy text;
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

  -- Indian financial year April-March, e.g. 2026-27
  IF extract(month FROM idate) >= 4 THEN
    fy := extract(year FROM idate)::int || '-' || lpad(((extract(year FROM idate)::int + 1) % 100)::text, 2, '0');
  ELSE
    fy := (extract(year FROM idate)::int - 1) || '-' || lpad((extract(year FROM idate)::int % 100)::text, 2, '0');
  END IF;

  SELECT CASE WHEN itype = 'gst' THEN gst_prefix ELSE non_gst_prefix END INTO prefix FROM public.company_settings WHERE id = 1;
  prefix := coalesce(nullif(btrim(prefix), ''), CASE WHEN itype = 'gst' THEN 'INV' ELSE 'EST' END);

  INSERT INTO public.invoice_counters (fy, invoice_type, last_no) VALUES (fy, itype, 1)
  ON CONFLICT (fy, invoice_type) DO UPDATE SET last_no = public.invoice_counters.last_no + 1
  RETURNING last_no INTO seq;

  INSERT INTO public.invoices (invoice_no, invoice_type, tax_mode, invoice_date, customer_id, party_name, party_address,
    party_state, party_gstin, party_contact, party_email, shipping_address, place_of_supply, notes, reduce_stock)
  VALUES (prefix || '/' || fy || '/' || lpad(seq::text, 4, '0'), itype, tmode, idate,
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