create or replace function public.create_production(p jsonb, materials jsonb)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_id bigint;
  m jsonb;
  lot record;
begin
  if jsonb_array_length(coalesce(materials, '[]'::jsonb)) = 0 then
    raise exception 'Add at least one raw material';
  end if;
  insert into public.productions (customer_id, batch_no, product_id, unit, qty, operator_name, description, manufactured_on)
  values (
    nullif(p->>'customer_id', '')::bigint,
    nullif(p->>'batch_no', ''),
    (p->>'product_id')::bigint,
    nullif(p->>'unit', ''),
    (p->>'qty')::numeric,
    nullif(p->>'operator_name', ''),
    nullif(p->>'description', ''),
    coalesce(nullif(p->>'manufactured_on', '')::timestamptz, now())
  )
  returning id into new_id;

  for m in select * from jsonb_array_elements(materials) loop
    select product_id, supplier_id, price into lot from public.purchases where id = (m->>'purchase_id')::bigint;
    if not found then
      raise exception 'Purchase lot not found';
    end if;
    insert into public.production_materials (production_id, purchase_id, product_id, supplier_id, used_qty, used_price)
    values (new_id, (m->>'purchase_id')::bigint, lot.product_id, lot.supplier_id, (m->>'used_qty')::numeric, lot.price);
  end loop;

  return new_id;
end $$;

revoke execute on function public.create_production(jsonb, jsonb) from public, anon;
grant execute on function public.create_production(jsonb, jsonb) to authenticated;