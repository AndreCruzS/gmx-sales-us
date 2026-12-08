-- Account opening cards, slice 1: every organisation gets the checklist, new
-- ones included.
--
-- 20261208100000 inserted the checklist only for the organisations that
-- existed when it ran. An organisation made later (a new client, or the ones
-- seed.sql inserts on a clean database, after every migration) had none, so a
-- PK there opened nothing. The checklist, version 1, now lives in one
-- function, and inserting an organisation calls it, before any activity can
-- be recorded for it.

create or replace function private.opening_seed_definitions(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.opening_step_definitions (org_id, key, card, position, label, rule, due_hours)
  select p_org, d.key, d.card, d.position, d.label, d.rule, d.due_hours
  from (values
    ('decision_maker',        'DEALER',      1, 'Decision maker identified',                                       'CONTACT_DECISION_MAKER', null::int),
    ('legend',                'DEALER',      2, 'Legend identified',                                               'CONTACT_LEGEND',         null),
    ('mail_decision_maker',   'DEALER',      3, 'Email the decision maker: the 4 steps of the program',            'EMAIL',                  24),
    ('mail_legend',           'DEALER',      4, 'Email the legend: visit, PK with builders, projects',             'EMAIL',                  24),
    ('mail_distributor',      'DISTRIBUTOR', 5, 'Email the distributor''s rep and manager: where the account stands', 'EMAIL',                null),
    ('mail_distributor_next', 'DISTRIBUTOR', 6, 'Next steps written in that email',                                'EMAIL',                  null),
    ('portal_registered',     'MARKETING',   7, 'Registered in the dealer portal',                                 'PERSON',                 null),
    ('marketing_presented',   'MARKETING',   8, 'Marketing tools presented, or support turned on',                 'PERSON',                 null)
  ) as d(key, card, position, label, rule, due_hours)
  on conflict (org_id, key) do nothing;
$$;

create or replace function private.opening_on_new_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.opening_seed_definitions(new.id);
  return null;
end;
$$;

create trigger opening_on_new_org
  after insert on public.organizations
  for each row execute function private.opening_on_new_org();

revoke all on function
  private.opening_seed_definitions(uuid),
  private.opening_on_new_org()
from public, anon, authenticated;

-- Every organisation that exists (a no-op where the checklist is there).
select private.opening_seed_definitions(o.id) from public.organizations o;
