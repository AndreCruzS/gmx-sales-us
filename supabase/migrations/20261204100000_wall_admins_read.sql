-- Display Walls: an admin of Maximo Channel is in the module without being added.
--
-- Until now the module was a list (wall_members): whoever was on it saw the
-- menu and read the projects, nobody else. Leadership wants to look in when
-- they feel like it (Andre, 2026-12-04), and a list would have to be kept up
-- by hand every time an admin comes or goes.
--
-- So the question every read asks — "is this person in Display Walls?" — now
-- also answers yes for an ADMIN of the organisation. One function changes; the
-- thirteen read policies, the file bucket's policies and the functions that
-- hand out the board, a project and the people all ask it already.
--
-- What an admin gets is what a member with no team has: they read everything
-- of their own organisation and may leave a comment or an additional document.
-- They do none of the work. Completing or skipping a step, assigning it,
-- editing a project, starting one, setting priority, finishing: each of those
-- asks for the step's team or for an admin OF THE MODULE (wall_members.is_admin),
-- and that list is untouched. wall_member_id() stays null for them, so they
-- are on no team and run nothing.
--
-- A manager, a rep or a support person who was not added gains nothing, and a
-- person whose role is `wall` is unaffected (tests 38).

create or replace function private.is_wall_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.wall_member_id() is not null or private.is_admin();
$$;
