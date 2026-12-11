-- Display Walls — THE SPECIES OF A PROJECT (Andre, 11 Dec 2026: "adicionar as
-- espécies usadas no projeto, como tags adicionadas na etapa 1 e que seguem até
-- a arquitetura e design, pode mudar com o tempo").
--
-- A project carries the wood species it uses, as tags. They are said on step
-- 1, when the wall is asked for, and stay in sight on every step; Design &
-- Rendering works from them and may correct them, because what the dealer
-- wants changes while the wall is drawn. Each change is a line of the history.
--
-- The names are words, not keys into a table: the catalogue of products lives
-- in another database and is only read from there to suggest names.

alter table public.walls
  add column species text[] not null default '{}'
    check (cardinality(species) <= 20 and array_position(species, null) is null);

create function public.wall_species_set(p_wall_id uuid, p_species text[])
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  w       public.walls;
  v_first int;
  v_des   int;
  v_new   text[];
  v_added text[];
  v_gone  text[];
begin
  w := private.wall_open_for_write(p_wall_id);
  v_first := private.wall_step_no(w.org_id, 'general');
  v_des   := private.wall_step_no(w.org_id, 'renderings');
  -- Whoever asks for the wall, and whoever draws it.
  if not (coalesce(private.wall_step_mine(w.id, v_first), false)
       or coalesce(private.wall_step_mine(w.id, v_des), false)) then
    raise exception 'The species are said by step 1 and by Design & Rendering' using errcode = '42501';
  end if;

  -- Trimmed, spaces inside made one, the first spelling of a name kept, in the order given.
  select coalesce(array_agg(x.name order by x.ord), '{}')
    into v_new
    from (
      select distinct on (lower(t.name)) t.name, t.ord
        from (select regexp_replace(btrim(u.name), '\s+', ' ', 'g') as name, u.ord
                from unnest(coalesce(p_species, '{}')) with ordinality as u(name, ord)) t
       where t.name is not null and t.name <> ''
       order by lower(t.name), t.ord
    ) x;
  if cardinality(v_new) > 20 then
    raise exception 'A project names twenty species at most' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(v_new) n where char_length(n) > 40) then
    raise exception 'A species'' name has forty characters at most' using errcode = '23514';
  end if;

  select coalesce(array_agg(n), '{}') into v_added
    from unnest(v_new) n where not exists (select 1 from unnest(w.species) o where lower(o) = lower(n));
  select coalesce(array_agg(o), '{}') into v_gone
    from unnest(w.species) o where not exists (select 1 from unnest(v_new) n where lower(n) = lower(o));
  -- Nothing added, nothing taken out: no line in the history.
  if cardinality(v_added) = 0 and cardinality(v_gone) = 0 then
    return w.species;
  end if;

  update public.walls set species = v_new where id = w.id;
  perform private.wall_log(w.id, v_first, 'species_set',
    jsonb_build_object('added', to_jsonb(v_added), 'removed', to_jsonb(v_gone)));
  return v_new;
end;
$$;

revoke all on function public.wall_species_set(uuid, text[]) from public, anon;
grant execute on function public.wall_species_set(uuid, text[]) to authenticated;
