-- Three December orders of Marketing's sheet (MAXIMO_JUAN_REQUESTS_SHEET, tab
-- "December 26", read 26 Dec 2026) that have a project and were not in the app.
-- Andre said yes on the 26th. The sheet marks 697350 as delivered but not the
-- day, so no arrival is written: Marketing presses "It arrived". To be run once.
do $$
declare
  n int;
begin
  if (select count(*) from public.walls w join public.accounts a on a.id = w.account_id
       where (w.code, a.name) in (('DW-018', 'Delight Decking'), ('DW-022', 'Montana Wood'))) <> 2 then
    raise exception 'The projects are not as they were read';
  end if;
  if exists (select 1 from public.wall_orders o join public.walls w on w.id = o.wall_id
              where w.code in ('DW-018', 'DW-022')) then
    raise exception 'They have orders already';
  end if;
  insert into public.wall_orders (org_id, wall_id, order_no, kind, name, pieces, sent_on, quote_no, ready_on, price)
  select w.org_id, w.id, x.no, x.kind, x.name, x.pieces, x.sent_on, x.quote_no, x.ready_on, x.price
    from public.walls w
    join (values ('DW-018', 1, 'metal', 'Marketing''s order 697350', 8, date '2026-12-03', '83348', date '2026-12-17', 53.50),
                 ('DW-018', 2, 'black', 'Marketing''s order 857471', 4, date '2026-12-03', '83349', date '2026-12-17', 769.30),
                 ('DW-022', 1, 'black', 'Marketing''s order 196721', 6, date '2026-12-10', '14318', date '2026-12-18', 206.16))
      as x (code, no, kind, name, pieces, sent_on, quote_no, ready_on, price) on x.code = w.code;
  get diagnostics n = row_count;
  if n <> 3 then raise exception 'Three orders were expected, % came', n; end if;
end;
$$;
