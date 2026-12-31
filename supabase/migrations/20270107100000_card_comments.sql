-- A note can belong to one card of a dealer: a comment on it
--
-- Meeting of 2026-12-30: a rep needs a place on each card for what a check
-- cannot say, such as how a dealer paces its orders. It stays a note of the
-- account (same readers, same writers, same history); it only says which card it
-- was written on. The first three are Connect's; the others are the columns of
-- Develop and Retain, and the ones they share keep their comments when a dealer
-- moves on.

alter table public.account_notes
  add column card text check (card in (
    'dealer', 'distributor', 'marketing',
    'visit', 'quote', 'samples', 'display', 'follow', 'order', 'new'
  ));

create index account_notes_card_idx on public.account_notes (account_id, created_at desc) where card is not null;
