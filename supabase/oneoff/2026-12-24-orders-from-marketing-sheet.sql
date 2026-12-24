-- The two projects that had print orders when 20261231100000_wall_orders.sql
-- came, as Marketing's own sheet has them (MAXIMO_JUAN_REQUESTS_SHEET, tab
-- "December 26", read 24 Dec 2026). The migration had turned what each held in
-- its two fields into ONE order; each was two or more. To be run once, after it.
do $$
declare
  v_a uuid := (select id from public.walls where code = 'DW-007');
  v_b uuid := (select id from public.walls where code = 'DW-030');
  n   int;
begin
  -- San Lorenzo: 84617 (metal, asked together with Montana's) and 586537 (black).
  update public.wall_orders
     set kind = 'metal', name = 'Marketing''s order 84617, for San Lorenzo and Montana', pieces = 16,
         sent_on = '2026-12-10', quote_no = '14316', ready_on = '2026-12-18', price = 145.52
   where wall_id = v_a and order_no = 1 and quote_no = '14319 & 14316' and ready_on = '2026-12-18';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'DW-007 is not as it was read'; end if;
  insert into public.wall_orders (org_id, wall_id, order_no, kind, name, pieces, sent_on, quote_no, ready_on, price)
  select org_id, id, 2, 'black', 'Marketing''s order 586537', 9, '2026-12-10', '14319', '2026-12-18', 311.98
    from public.walls where id = v_a;
  -- The BFS booth: 226081 (metal) and 814714 (black), one quote for both.
  update public.wall_orders
     set kind = 'metal', name = 'Marketing''s order 226081', pieces = 19,
         sent_on = '2026-12-09', price = 74.00
   where wall_id = v_b and order_no = 1 and quote_no = '83345' and ready_on = '2026-12-16';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'DW-030 is not as it was read'; end if;
  insert into public.wall_orders (org_id, wall_id, order_no, kind, name, pieces, sent_on, quote_no, ready_on, price)
  select org_id, id, 2, 'black', 'Marketing''s order 814714', 11, '2026-12-09', '83345', '2026-12-16', 670.44
    from public.walls where id = v_b;
  -- What the booth came short of, asked for afterwards and with no quote yet
  -- (842819 says a day in the sheet's ETA, 638885 says none). That they are of
  -- this project is read from their names; Andre said to list them here.
  insert into public.wall_orders (org_id, wall_id, order_no, kind, name, pieces, sent_on, ready_on)
  select w.org_id, w.id, x.no, 'black', x.name, x.pieces, x.sent_on, x.ready_on
    from public.walls w,
         (values (3, 'Marketing''s order 842819: black signs that were missing', 3, date '2026-12-14', date '2026-12-17'),
                 (4, 'Marketing''s order 638885: a black sign that was missing', 1, date '2026-12-22', null::date))
           as x (no, name, pieces, sent_on, ready_on)
   where w.id = v_b;
end;
$$;
