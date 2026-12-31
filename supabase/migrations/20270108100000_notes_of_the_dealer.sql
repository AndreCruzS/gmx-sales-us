-- Comments are the dealer's, not a card's (Andre, 2026-12-31)
--
-- 20270107100000 let a note say which card it was written on. The dealer has one
-- place for comments instead, and a comment is again just a note of the account.
-- Its index and its check go with the column; what was written stays.

alter table public.account_notes drop column card;
