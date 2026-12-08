-- Account opening cards, slice 1: opening_assign locks the opening before it
-- judges it.
--
-- The visibility test (a manager moves only an opening of a rep he sees, or
-- one with no rep) read the owner without a lock and took the row lock only
-- afterwards, so an assignment running at the same moment could change the
-- owner between the check and the write. The first read now takes the lock
-- (select … for update) and the checks judge the owner that is locked.
--
-- Replaces public.opening_assign (live body in
-- 20261208150000_opening_review_fixes.sql); same signature, every other
-- behaviour kept; grants restated.

create or replace function public.opening_assign(p_opening_id uuid, p_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org   uuid := private.jwt_org_id();
  v_owner uuid;
begin
  if not private.opening_can_manage() then
    raise exception 'Only an admin or a manager assigns an opening' using errcode = '42501';
  end if;
  select o.owner_id into v_owner
    from public.account_openings o
   where o.id = p_opening_id and o.org_id = v_org
     for update;
  if not found then
    raise exception 'Opening not found' using errcode = '42501';
  end if;
  if p_owner_id is null or not (
    private.opening_is_rep(p_owner_id)
    and exists (select 1 from public.memberships m where m.id = p_owner_id and m.org_id = v_org)
  ) then
    raise exception 'Only a rep of the organisation owns an opening' using errcode = '23514';
  end if;
  -- An admin sees every member, so this binds only a manager.
  if not (v_owner is null or v_owner in (select private.visible_membership_ids()))
     or p_owner_id not in (select private.visible_membership_ids()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  update public.next_actions n
     set owner_id = p_owner_id
   where n.opening_item_id in (
           select i.id from public.account_opening_items i where i.opening_id = p_opening_id
         )
     and n.progress <> 'DONE'
     and n.completed_at is null
     and n.owner_id is distinct from p_owner_id;

  update public.account_openings
     set owner_id = p_owner_id
   where id = p_opening_id;

  perform private.opening_tasks_ensure(p_opening_id);
end;
$$;

revoke all on function public.opening_assign(uuid, uuid) from public, anon, authenticated;
grant execute on function public.opening_assign(uuid, uuid) to authenticated;
