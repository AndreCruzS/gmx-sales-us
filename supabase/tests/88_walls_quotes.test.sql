-- Display Walls · tests 88 (20270101100000_wall_quotes.sql).
--
-- THE PRINTER'S QUOTE: its PDF is put, read and taken back by who sees a price
-- and by nobody else; one paper covers two orders, each with its own price;
-- what is saved cannot be pulled; an order emptied of its quote lets go of it.
--
-- People: Gabriela (module admin), Kelcy (wall-only, Design), Bianca (in the
-- module, on no team). Walls: a1 open.

begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

create temp table _i (k text primary key, id uuid);
grant select, insert on _i to authenticated;
create or replace function pg_temp.i(text) returns uuid language sql as $$ select id from _i where k = $1 $$;
create or replace function pg_temp.path(p text) returns text language sql as $$
  select (select org_id from public.walls where id = 'fb000000-0000-0000-0000-0000000000a1')::text
         || '/fb000000-0000-0000-0000-0000000000a1/0000000' || p || '-0000-4000-8000-000000000000.pdf' $$;
create temp table _p as select k, pg_temp.path(k) as path from unnest(array['1', '2', '3']) k;
grant select on _p to authenticated;
create or replace function pg_temp.p(text) returns text language sql as $$ select path from _p where k = $1 $$;

delete from wall_orders where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_quotes where wall_id = 'fb000000-0000-0000-0000-0000000000a1';
delete from wall_events where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and kind like 'order%';

select is((select public from storage.buckets where id = 'wall-quotes'), false, 'the bucket is private');
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
insert into _i values
  ('m', wall_order_save('fb000000-0000-0000-0000-0000000000a1', null, '{"kind": "metal", "pieces": "19", "sent_on": "2026-12-09"}')),
  ('b', wall_order_save('fb000000-0000-0000-0000-0000000000a1', null, '{"kind": "black", "pieces": "11", "sent_on": "2026-12-09"}')),
  ('n', wall_order_save('fb000000-0000-0000-0000-0000000000a1', null, '{"kind": "black", "pieces": "3"}'));

-- ── The bucket ───────────────────────────────────────────────────────────────
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('wall-quotes', pg_temp.p('1')), ('wall-quotes', pg_temp.p('2')) $$,
  'step 6 puts a quote');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('wall-quotes', 'loose.pdf') $$,
  '42501', null, 'only at its project''s place');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('wall-quotes',
       '00000000-0000-4000-8000-000000000009' || substr(pg_temp.p('3'), 37)) $$,
  '42501', null, 'and never in another organisation''s');
reset role;
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('wall-quotes', pg_temp.p('3')) $$,
  '42501', null, 'somebody with no part in step 6 puts none');
select is((select count(*) from storage.objects where bucket_id = 'wall-quotes'), 0::bigint, 'and sees none');
select throws_ok(
  $$ select wall_quote_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.p('1'), 'x.pdf', '1', null,
       jsonb_build_array(jsonb_build_object('id', pg_temp.i('m')))) $$,
  '42501', null, 'nor saves one');
reset role;

-- ── One paper, two orders ────────────────────────────────────────────────────
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select throws_ok(
  $$ select wall_quote_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.p('3'), 'x.pdf', '83345', null,
       jsonb_build_array(jsonb_build_object('id', pg_temp.i('m')))) $$,
  '23514', null, 'a PDF that was not put is not saved');
select throws_ok(
  $$ select wall_quote_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.p('1'), 'x.pdf', ' ', null,
       jsonb_build_array(jsonb_build_object('id', pg_temp.i('m')))) $$,
  '23514', null, 'nor one with no number');
select throws_ok(
  $$ select wall_quote_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.p('1'), 'x.pdf', '83345', null, '[]') $$,
  '23514', null, 'nor one for no order');
select throws_ok(
  $$ select wall_quote_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.p('1'), 'x.pdf', '83345', '2026-12-16',
       jsonb_build_array(jsonb_build_object('id', pg_temp.i('m'), 'price', '74.00'),
                         jsonb_build_object('id', pg_temp.i('n'), 'price', '670.44'))) $$,
  '23514', null, 'an order that was not sent takes no quote');
select is((select count(*) from wall_quotes where wall_id = 'fb000000-0000-0000-0000-0000000000a1'), 0::bigint,
  'and then nothing of it is kept');
select lives_ok(
  $$ select wall_quote_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.p('1'), 'ORDER_83345.pdf', '83345', '2026-12-16',
       jsonb_build_array(jsonb_build_object('id', pg_temp.i('m'), 'price', '74.00'),
                         jsonb_build_object('id', pg_temp.i('b'), 'price', '670.44'))) $$,
  'one paper covers two orders');
select results_eq(
  $$ select quote_no, ready_on, price from wall_orders where id in (pg_temp.i('m'), pg_temp.i('b')) order by order_no $$,
  $$ values ('83345', '2026-12-16'::date, 74.00::numeric), ('83345', '2026-12-16'::date, 670.44::numeric) $$,
  'each with its own price');
select is((select count(distinct quote_id) from wall_orders where id in (pg_temp.i('m'), pg_temp.i('b'))), 1::bigint,
  'and the same PDF');
select throws_ok(
  $$ select wall_quote_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.p('1'), 'x.pdf', '83345', null,
       jsonb_build_array(jsonb_build_object('id', pg_temp.i('m')))) $$,
  '23514', null, 'the same PDF is not saved twice');

-- ── What was saved stays; what was not is taken back ─────────────────────────
select ok(private.wall_quote_in_use(pg_temp.p('1')) and not private.wall_quote_in_use(pg_temp.p('2')),
  'a saved PDF is in use, one that was only read is not');
reset role;
select ok((select qual like '%NOT private.wall_quote_in_use(name)%' from pg_policies
            where policyname = 'storage_wall_quotes_delete'), 'and what is in use cannot be deleted');

-- ── Nobody else can tell ─────────────────────────────────────────────────────
select tests.authenticate_as('kelcy@maximowood.com', 'gmx-us');
select is((select count(*) from wall_quotes), 0::bigint, 'who sees no price reads no quote');
select is((select count(*) from storage.objects where bucket_id = 'wall-quotes'), 0::bigint, 'nor its PDF');
select ok(wall_detail('fb000000-0000-0000-0000-0000000000a1')::text !~ '(quote_id|ORDER_83345|wall-quotes)',
  'and what the page is handed does not speak of it');
select ok(not exists (select 1 from wall_events
    where wall_id = 'fb000000-0000-0000-0000-0000000000a1' and params::text ~ '(74[.]0|670[.]44|ORDER_83345)'),
  'nor does the history, of the PDF or of the price');
reset role;

-- ── Emptied, it lets go ──────────────────────────────────────────────────────
select tests.authenticate_as('gabriela.sousa@gmxgroup.com', 'gmx-us');
select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('b'), '{"price": null}');
select ok((select quote_id is not null from wall_orders where id = pg_temp.i('b')), 'an order without its price keeps its PDF');
select wall_order_save('fb000000-0000-0000-0000-0000000000a1', pg_temp.i('b'), '{"quote_no": null, "ready_on": null}');
select ok((select quote_id is null from wall_orders where id = pg_temp.i('b')), 'emptied of everything it lets go of it');
select ok((select quote_id is not null from wall_orders where id = pg_temp.i('m')), 'and the other order keeps it');

reset role;
select lives_ok($$ delete from walls where id = 'fb000000-0000-0000-0000-0000000000a1' $$, 'the project still goes');
select ok(not has_function_privilege('anon', 'public.wall_quote_save(uuid, text, text, text, text, jsonb)', 'execute')
      and not has_table_privilege('anon', 'public.wall_quotes', 'select'), 'nobody signed out touches a quote');

select tests.clear_auth();
select * from finish();
rollback;
