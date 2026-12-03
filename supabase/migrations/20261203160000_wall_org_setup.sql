-- Display Walls · every organisation gets the module's teams and steps.
--
-- The first migration (20261202110000) created the teams and the steps "for
-- every org" — every org that existed THAT DAY. That is right for production,
-- where the organisation was there. It is wrong twice over:
--
--   a database built from nothing has no organisation yet when migrations run
--   (the seed brings them after), so it ended with no team and no step, and
--   every test of the module failed on the first clean build (the pull
--   request's checks, 3 Dec);
--   an organisation created later would have had the module with nothing in it.
--
-- So the set-up is a function, run for every organisation there is and, by a
-- trigger, for every one created from now on. It adds only what is missing —
-- an organisation that has its teams and steps is not touched, whatever order
-- or names it has given them since.
--
-- The nine teams and nine steps are the ones production has after the
-- migrations before this one: the eight of 2 Dec, the Warehouse team and the
-- Production step of 3 Dec.

create or replace function private.wall_setup_org(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.wall_teams (org_id, key, name, sort)
  select p_org, v.key, v.name, v.sort
  from (values
    ('sales',                'Sales',                  1),
    ('architecture',         'Architecture',           2),
    ('design',               'Design / Rendering',     3),
    ('marketing',            'Marketing',              4),
    ('technical_ops',        'Technical / Ops',        5),
    ('marketing_production', 'Marketing / Production', 6),
    ('warehouse',            'Warehouse',              7),
    ('logistics',            'Logistics',              8),
    ('installation',         'Installation',           9)
  ) as v(key, name, sort)
  on conflict (org_id, key) do nothing;

  -- Steps only for an organisation that has none: one that has them may have
  -- reordered them, and a step number is taken or it is not.
  if not exists (select 1 from public.wall_step_definitions d where d.org_id = p_org) then
    insert into public.wall_step_definitions (org_id, step_no, key, name, team_id)
    select p_org, v.step_no, v.key, v.name, t.id
    from (values
      (1, 'general',      'General & Intake',        'sales'),
      (2, 'measurements', 'Surfaces & Measurements', 'architecture'),
      (3, 'renderings',   'Photos & Renderings',     'design'),
      (4, 'marketing',    'Marketing',               'marketing'),
      (5, 'takeoff',      'Take-Off',                'technical_ops'),
      (6, 'signage',      'Plaques & Signage',       'marketing_production'),
      (7, 'production',   'Production',              'warehouse'),
      (8, 'shipping',     'Shipping & Delivery',     'logistics'),
      (9, 'installation', 'Installation',            'installation')
    ) as v(step_no, key, name, team_key)
    join public.wall_teams t on t.org_id = p_org and t.key = v.team_key;
  end if;
end;
$$;

create or replace function private.wall_setup_new_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.wall_setup_org(new.id);
  return new;
end;
$$;

revoke all on function private.wall_setup_org(uuid), private.wall_setup_new_org()
  from public, anon, authenticated;

create trigger wall_setup_new_org
  after insert on organizations
  for each row execute function private.wall_setup_new_org();

-- Every organisation there is. Where the module is already set up (production)
-- this adds nothing.
select private.wall_setup_org(o.id) from organizations o;
