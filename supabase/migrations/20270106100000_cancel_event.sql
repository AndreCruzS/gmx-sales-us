-- An event on the agenda can be cancelled, and is deleted (Andre, 2026-12-30)
--
-- Until now only an admin's delete went through, and nothing in the app asked
-- for one. Whoever may mark a visit, a call or a meeting done may cancel it.
-- Google Calendar follows by itself: an event whose row is gone is removed by
-- the next pass of the team calendar (lib/calendar/team-sync.ts).
--
-- A function and not a wider delete policy: a to-do, a step of the program and
-- what was already done are not cancelled, and the reason is said in words.

create or replace function public.cancel_event(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n public.next_actions;
begin
  if private.active_membership_id() is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_n from public.next_actions n
   where n.id = p_id and n.org_id = private.jwt_org_id()
     for update;
  if not found or not (private.is_admin() or v_n.owner_id in (select private.visible_membership_ids())) then
    raise exception 'It is no longer on the agenda' using errcode = '42501';
  end if;
  -- One not classified yet is a visit, as everywhere on the agenda.
  if v_n.kind is not null and v_n.kind not in ('VISIT', 'CALL', 'MEETING') then
    raise exception 'Only a visit, a call or a meeting is cancelled' using errcode = '23514';
  end if;
  if v_n.opening_item_id is not null then
    raise exception 'This is a step of the program, not an event' using errcode = '23514';
  end if;
  if v_n.completed_at is not null
     or exists (select 1 from public.activities a where a.planned_action_id = p_id) then
    raise exception 'It already happened, so it stays in the history' using errcode = '23514';
  end if;
  -- An open quote always has a next step (its stage gate asks for one).
  if exists (select 1 from public.opportunities o
              where o.id = v_n.opportunity_id and o.stage not in ('WON', 'LOST'))
     and not exists (select 1 from public.next_actions x
                      where x.opportunity_id = v_n.opportunity_id and x.id <> p_id and x.completed_at is null) then
    raise exception 'It is the only next step of an open quote. Book another one first' using errcode = '23514';
  end if;

  -- What was said about it, and not saved yet, stands without it.
  update public.voice_captures set planned_action_id = null where planned_action_id = p_id;
  delete from public.next_actions where id = p_id;
end;
$$;

revoke all on function public.cancel_event(uuid) from public, anon;
grant execute on function public.cancel_event(uuid) to authenticated;
