-- Display Walls — THE ART OF EVERY METAL PLAQUE (Gabriela Traya through Andre,
-- 23 Dec 2026: the reference sheet is what feeds the database with each
-- plaque's art; every row of it links to a print-ready PDF).
--
-- One row a plaque that HAS art: its four words, exactly as plaques.ts and the
-- checklist write them ("None" for a bare coating or texture), and where its
-- two objects are: the PDF as the printer gets it, crop marks and all, and a
-- small picture of it, trimmed, for the screen. A plaque with no row here has
-- no art yet, and the screens say so.
--
-- A bucket of its own, not "walls": a member may delete from that one whatever
-- no document points at, and this is a library nobody edits from the app. It
-- is written only by the import (supabase/oneoff/2026-12-23-import-plaque-art.py),
-- with the service key; members read.

create table public.wall_plaques (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations (id),
  species    text not null check (length(btrim(species)) between 1 and 80),
  profile    text not null check (length(btrim(profile)) between 1 and 80),
  coating    text not null default 'None' check (length(btrim(coating)) between 1 and 80),
  texture    text not null default 'None' check (length(btrim(texture)) between 1 and 80),
  file_name  text not null,
  art_path   text not null,
  thumb_path text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, species, profile, coating, texture)
);

create trigger set_updated_at before update on public.wall_plaques
  for each row execute function private.set_updated_at();

alter table public.wall_plaques enable row level security;
create policy wall_plaques_select on public.wall_plaques
  for select to authenticated
  using (org_id = (select private.jwt_org_id()) and (select private.is_wall_member()));
revoke all on public.wall_plaques from anon;
revoke insert, update, delete, truncate on public.wall_plaques from authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plaques', 'plaques', false, 20971520, array['application/pdf', 'image/webp'])
on conflict (id) do nothing;

-- Read only, inside the organisation's own prefix; no policy lets anybody write.
create policy storage_plaques_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'plaques'
    and (select private.is_wall_member())
    and (storage.foldername(name))[1] = (select private.jwt_org_id())::text
  );
