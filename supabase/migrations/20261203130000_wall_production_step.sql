-- Display Walls · a ninth step: Production, between Plaques & Signage and
-- Shipping & Delivery.
--
-- Gabi, 3 Dec: "tem como colocar entre o step 6 e 7, um de production? Tipo que
-- as peças estão sendo produzidas pelo nosso time, pintando ou cortando etc?
-- Só pra marcar o step que acho que seria o mais demorado, só pra gente
-- controlar." The time the pieces spend being made had no step of its own: it
-- was hidden inside Plaques & Signage or inside the wait before shipping, and
-- it is probably the longest stretch of a project.
--
-- So: step 7 is `production`. It has nothing to fill in — it is there to be
-- timed. Shipping becomes 8 and Installation 9.
--
-- IT IS THE WAREHOUSE'S (Andre, the same day: "não é bem marketing, o
-- production é warehouse" — painting, milling). The module had no such team:
-- "Marketing / Production" is the printer's side of Plaques & Signage. So a
-- ninth team, `warehouse`, is created here, placed before Logistics in the
-- order the work runs. Nobody is on it yet; an admin closes any step.
--
-- A STEP'S NUMBER IS ITS PLACE, ITS KEY IS ITS IDENTITY. Everything that
-- belongs to a step is tied to the key (the documents' drawers, the sections on
-- screen), so only three places carry the number and all three move together
-- here: the definitions, every wall's steps, and the history's step_no.
--
-- A WALL THAT WAS ALREADY PAST IT (shipping or installation started, or the
-- wall finished) gets Production as SKIPPED, with the reason in the history —
-- it must not sit there pending behind a step that is already under way. A
-- wall that had not reached shipping gets it pending, and it opens by itself
-- when its turn comes.

do $$
declare
  o      record;
  w      record;
  v_n    int;
  v_team uuid;
  v_why  constant text := 'Added to the workflow after this project had passed it';
begin
  for o in
    select d.org_id, d.step_no as signage_no
    from public.wall_step_definitions d
    where d.key = 'signage'
      and not exists (select 1 from public.wall_step_definitions x
                       where x.org_id = d.org_id and x.key = 'production')
  loop
    v_n := o.signage_no + 1;
    -- The Warehouse, right after Marketing / Production in the list of teams.
    update public.wall_teams set sort = sort + 1
     where org_id = o.org_id
       and sort > (select t.sort from public.wall_teams t
                    where t.org_id = o.org_id and t.key = 'marketing_production');
    insert into public.wall_teams (org_id, key, name, sort)
    select o.org_id, 'warehouse', 'Warehouse', t.sort + 1
      from public.wall_teams t
     where t.org_id = o.org_id and t.key = 'marketing_production'
    on conflict (org_id, key) do nothing;
    select t.id into v_team from public.wall_teams t
     where t.org_id = o.org_id and t.key = 'warehouse';
    continue when v_team is null;

    -- Make room. (org_id, step_no) and (wall_id, step_no) are unique and
    -- checked row by row, so the numbers step aside before they step up.
    update public.wall_step_definitions set step_no = step_no + 1000
     where org_id = o.org_id and step_no >= v_n;
    update public.wall_step_definitions set step_no = step_no - 999
     where org_id = o.org_id and step_no >= 1000;
    update public.wall_steps set step_no = step_no + 1000
     where org_id = o.org_id and step_no >= v_n;
    update public.wall_steps set step_no = step_no - 999
     where org_id = o.org_id and step_no >= 1000;
    update public.wall_events set step_no = step_no + 1
     where org_id = o.org_id and step_no >= v_n;

    insert into public.wall_step_definitions (org_id, step_no, key, name, team_id)
    values (o.org_id, v_n, 'production', 'Production', v_team);

    for w in select * from public.walls where org_id = o.org_id loop
      if w.completed_at is not null or exists (
        select 1 from public.wall_steps s
        where s.wall_id = w.id and s.step_no > v_n and s.status <> 'pending'
      ) then
        insert into public.wall_steps (org_id, wall_id, step_no, status, finished_at, skip_reason)
        values (o.org_id, w.id, v_n, 'skipped', now(), v_why);
        insert into public.wall_events (org_id, wall_id, step_no, kind, params)
        values (o.org_id, w.id, v_n, 'step_skipped', jsonb_build_object('reason', v_why));
      else
        insert into public.wall_steps (org_id, wall_id, step_no) values (o.org_id, w.id, v_n);
        -- Everything before it already closed and nothing under way: it opens now.
        if w.archived_at is null then
          perform private.wall_advance(w.id);
        end if;
      end if;
    end loop;
  end loop;
end;
$$;
