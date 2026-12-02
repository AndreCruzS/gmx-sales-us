-- Display Walls: a role for people who have NOTHING but the module.
--
-- Gabriela's team, the installers and the printer work on display walls and on
-- nothing else in Maximo Channel. They still need a membership — every "who did
-- it" in this schema is a memberships(id), and the JWT's org claim is read from
-- it — so they get one, with a role that the rest of the app refuses
-- (20261202120000_wall_only_isolation.sql).
--
-- Alone in its file: a new enum value cannot be used in the transaction that
-- adds it.

alter type public.membership_role add value if not exists 'wall';
