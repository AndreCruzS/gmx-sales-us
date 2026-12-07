-- One-off, applied to production on 2026-12-07 (Andre's go, same day).
--
-- The import of the prototype's step data (2026-12-07-import-display-walls-steps.py)
-- read a sign's missing side from its print file, and SAID SO in the piece's
-- "Content & specs": "Size as typed in the prototype: 9ft 9,9372in. The other
-- side (6 in) is the page of its print file." That field is the team's, for
-- what the sign says; a remark of the import does not belong in it.
--
-- The remark moves to where the import keeps its own record — the wall's
-- `steps_imported` history event, under `size_notes` — and the field is
-- emptied. Two pieces, both on one wall; it stops if it finds any other count,
-- and a second run finds nothing and stops the same way.

begin;

do $pre$
declare
  n int;
begin
  select count(*) into n
    from public.wall_signage_items
   where content like 'Size as typed in the prototype:%';
  if n <> 2 then
    raise exception 'Expected 2 pieces carrying the import''s remark, found %', n;
  end if;
  select count(*) into n
    from public.wall_events e
   where e.kind = 'steps_imported'
     and exists (select 1 from public.wall_signage_items i
                  where i.wall_id = e.wall_id
                    and i.content like 'Size as typed in the prototype:%');
  if n <> 1 then
    raise exception 'Expected 1 import record to keep the remark in, found %', n;
  end if;
end;
$pre$;

update public.wall_events e
   set params = e.params || jsonb_build_object('size_notes', (
         select jsonb_agg(jsonb_build_object('position', i.position, 'note', i.content)
                          order by i.position)
           from public.wall_signage_items i
          where i.wall_id = e.wall_id
            and i.content like 'Size as typed in the prototype:%'))
 where e.kind = 'steps_imported'
   and exists (select 1 from public.wall_signage_items i
                where i.wall_id = e.wall_id
                  and i.content like 'Size as typed in the prototype:%');

update public.wall_signage_items
   set content = null
 where content like 'Size as typed in the prototype:%';

commit;
