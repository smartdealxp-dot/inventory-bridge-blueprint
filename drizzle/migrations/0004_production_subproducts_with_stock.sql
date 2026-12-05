CREATE TABLE public.production_subproducts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  production_id bigint NOT NULL REFERENCES public.productions(id) ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES public.products(id),
  name text NOT NULL CHECK (btrim(name) <> ''),
  barcode text,
  qty numeric NOT NULL CHECK (qty > 0),
  unit text,
  weight numeric NOT NULL DEFAULT 0 CHECK (weight >= 0),
  weight_unit text NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('g', 'kg')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX production_subproducts_production_idx ON public.production_subproducts (production_id);
CREATE INDEX production_subproducts_product_idx ON public.production_subproducts (product_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.production_subproducts TO authenticated;
GRANT ALL ON public.production_subproducts TO service_role;
ALTER TABLE public.production_subproducts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read" ON public.production_subproducts FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
CREATE POLICY "admin insert" ON public.production_subproducts FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin update" ON public.production_subproducts FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin delete" ON public.production_subproducts FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.stock_movements ADD COLUMN production_id bigint REFERENCES public.productions(id) ON DELETE CASCADE;
CREATE INDEX stock_movements_production_idx ON public.stock_movements (production_id);
ALTER TABLE public.stock_movements DROP CONSTRAINT stock_movements_kind_check;
ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_kind_check CHECK (kind IN ('scan_in','scan_out','invoice','adjust','production'));

CREATE OR REPLACE FUNCTION public.create_production(p jsonb, materials jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id bigint;
  m jsonb;
  s jsonb;
  lot record;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'permission denied: only admins can create production batches';
  END IF;
  IF jsonb_array_length(coalesce(materials, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Add at least one raw material';
  END IF;
  INSERT INTO public.productions (customer_id, batch_no, product_id, unit, qty, operator_name, description, manufactured_on)
  VALUES (
    nullif(p->>'customer_id', '')::bigint,
    nullif(btrim(p->>'batch_no'), ''),
    (p->>'product_id')::bigint,
    nullif(p->>'unit', ''),
    (p->>'qty')::numeric,
    nullif(p->>'operator_name', ''),
    nullif(p->>'description', ''),
    coalesce(nullif(p->>'manufactured_on', '')::timestamptz, now())
  )
  RETURNING id INTO new_id;

  FOR m IN SELECT * FROM jsonb_array_elements(materials) LOOP
    SELECT product_id, supplier_id, price INTO lot FROM public.purchases WHERE id = (m->>'purchase_id')::bigint;
    IF NOT FOUND THEN RAISE EXCEPTION 'Purchase lot not found'; END IF;
    INSERT INTO public.production_materials (production_id, purchase_id, product_id, supplier_id, used_qty, used_price)
    VALUES (new_id, (m->>'purchase_id')::bigint, lot.product_id, lot.supplier_id, (m->>'used_qty')::numeric, lot.price);
  END LOOP;

  FOR s IN SELECT * FROM jsonb_array_elements(coalesce(p->'subproducts', '[]'::jsonb)) LOOP
    IF nullif(btrim(s->>'name'), '') IS NULL THEN RAISE EXCEPTION 'Enter every sub-product name'; END IF;
    IF coalesce((s->>'qty')::numeric, 0) <= 0 THEN RAISE EXCEPTION 'Sub-product quantity must be greater than zero'; END IF;
    INSERT INTO public.production_subproducts (production_id, product_id, name, barcode, qty, unit, weight, weight_unit)
    VALUES (
      new_id,
      (s->>'product_id')::bigint,
      btrim(s->>'name'),
      nullif(btrim(s->>'barcode'), ''),
      (s->>'qty')::numeric,
      nullif(s->>'unit', ''),
      coalesce(nullif(s->>'weight', '')::numeric, 0),
      coalesce(nullif(s->>'weight_unit', ''), 'kg')
    );
    INSERT INTO public.stock_movements (product_id, qty_change, kind, production_id, note)
    VALUES ((s->>'product_id')::bigint, -(s->>'qty')::numeric, 'production', new_id, 'Production sub-product: ' || btrim(s->>'name'));
  END LOOP;
  RETURN new_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_production(jsonb, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_production(jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_production(p jsonb, materials jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_id bigint := (p->>'id')::bigint;
  m jsonb;
  s jsonb;
  lot record;
  sold numeric;
  returned numeric;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'permission denied: only admins can update production batches';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.productions WHERE id = target_id) THEN
    RAISE EXCEPTION 'Production batch not found';
  END IF;
  IF jsonb_array_length(coalesce(materials, '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Add at least one raw material';
  END IF;
  SELECT coalesce(sum(qty), 0) INTO sold FROM public.sales WHERE production_id = target_id;
  SELECT coalesce(sum(return_qty), 0) INTO returned FROM public.sales_returns WHERE production_id = target_id;
  IF (p->>'qty')::numeric - sold + returned < 0 THEN
    RAISE EXCEPTION 'Produced quantity cannot be less than the batch sales already recorded';
  END IF;

  UPDATE public.productions SET
    customer_id = nullif(p->>'customer_id', '')::bigint,
    batch_no = nullif(btrim(p->>'batch_no'), ''),
    product_id = (p->>'product_id')::bigint,
    unit = nullif(p->>'unit', ''),
    qty = (p->>'qty')::numeric,
    operator_name = nullif(p->>'operator_name', ''),
    description = nullif(p->>'description', ''),
    manufactured_on = coalesce(nullif(p->>'manufactured_on', '')::timestamptz, now())
  WHERE id = target_id;

  DELETE FROM public.production_materials WHERE production_id = target_id;
  FOR m IN SELECT * FROM jsonb_array_elements(materials) LOOP
    SELECT product_id, supplier_id, price INTO lot FROM public.purchases WHERE id = (m->>'purchase_id')::bigint;
    IF NOT FOUND THEN RAISE EXCEPTION 'Purchase lot not found'; END IF;
    INSERT INTO public.production_materials (production_id, purchase_id, product_id, supplier_id, used_qty, used_price)
    VALUES (target_id, (m->>'purchase_id')::bigint, lot.product_id, lot.supplier_id, (m->>'used_qty')::numeric, lot.price);
  END LOOP;

  DELETE FROM public.stock_movements WHERE production_id = target_id AND kind = 'production';
  DELETE FROM public.production_subproducts WHERE production_id = target_id;
  FOR s IN SELECT * FROM jsonb_array_elements(coalesce(p->'subproducts', '[]'::jsonb)) LOOP
    IF nullif(btrim(s->>'name'), '') IS NULL THEN RAISE EXCEPTION 'Enter every sub-product name'; END IF;
    IF coalesce((s->>'qty')::numeric, 0) <= 0 THEN RAISE EXCEPTION 'Sub-product quantity must be greater than zero'; END IF;
    INSERT INTO public.production_subproducts (production_id, product_id, name, barcode, qty, unit, weight, weight_unit)
    VALUES (
      target_id,
      (s->>'product_id')::bigint,
      btrim(s->>'name'),
      nullif(btrim(s->>'barcode'), ''),
      (s->>'qty')::numeric,
      nullif(s->>'unit', ''),
      coalesce(nullif(s->>'weight', '')::numeric, 0),
      coalesce(nullif(s->>'weight_unit', ''), 'kg')
    );
    INSERT INTO public.stock_movements (product_id, qty_change, kind, production_id, note)
    VALUES ((s->>'product_id')::bigint, -(s->>'qty')::numeric, 'production', target_id, 'Production sub-product: ' || btrim(s->>'name'));
  END LOOP;
  RETURN target_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.update_production(jsonb, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.update_production(jsonb, jsonb) TO authenticated;