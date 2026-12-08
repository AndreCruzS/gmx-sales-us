-- Account opening cards, slice 1: nobody but a manager ticks an opening with
-- no rep.
--
-- In opening_item_set, `v_owner = v_me` is NULL when the opening has no owner,
-- and `not (NULL or false)` is NULL, which skipped the refusal: any member
-- could tick an ownerless opening. The owner test is now coalesced to false.
-- Replaces public.opening_item_set (same signature); nothing else changes.

create or replace function public.opening_item_set(p_item_id uuid, p_done boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me      uuid := private.active_membership_id();
  v_org     uuid := private.jwt_org_id();
  v_owner   uuid;
  v_account uuid;
  v_item    public.account_opening_items;
begin
  if v_me is null or p_done is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select o.owner_id, o.account_id into v_owner, v_account
    from public.account_opening_items i
    join public.account_openings o on o.id = i.opening_id
   where i.id = p_item_id and i.org_id = v_org;
  if not found then
    raise exception 'Item not found' using errcode = '42501';
  end if;

  if not (
    coalesce(v_owner = v_me, false)
    or (
      private.opening_can_manage()
      and (v_owner is null or v_owner in (select private.visible_membership_ids()))
    )
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if p_done then
    perform private.opening_item_mark(p_item_id, 'PERSON', v_me, null, null, null);
  elsif private.opening_item_unmark(p_item_id, v_me) then
    perform private.opening_apply_rules(v_account);
  end if;

  select * into v_item from public.account_opening_items i where i.id = p_item_id;
  return jsonb_build_object(
    'id',             v_item.id,
    'step_key',       v_item.step_key,
    'done_at',        v_item.done_at,
    'origin',         v_item.origin,
    'done_by',        v_item.done_by,
    'evidence_kind',  v_item.evidence_kind,
    'evidence_label', v_item.evidence_label
  );
end;
$$;

revoke all on function public.opening_item_set(uuid, boolean) from public, anon, authenticated;
grant execute on function public.opening_item_set(uuid, boolean) to authenticated;
