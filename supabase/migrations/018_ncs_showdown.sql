-- Allow Night City Showdown (NCS) as a catalog set_code alongside MS01 / showcase / NCB.
-- Seed the five Season 1 prize printings so ownership.card_id FK upserts succeed.

alter table public.cards drop constraint if exists cards_set_code_check;
alter table public.cards
  add constraint cards_set_code_check
  check (set_code in ('MS01', 'showcase', 'NCB', 'NCS'));

insert into public.cards (
  id, number, name, type, eurodollars, rarity,
  zone, zone_slot, sheet, face, row_pos, band,
  has_iconic, has_bstamp, has_prstamp, set_code, notes, sort_order
) values
  ('NIGHTCITYSHOWDOWN-S1-01', 'S1-01', 'Sandevistan', 'Gear', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 participation · non-foil alt · MS01-095 reprint', 185),
  ('NIGHTCITYSHOWDOWN-S1-02', 'S1-02', 'Adam Smasher: Metal Over Meat', 'Unit', 9, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 Top 8 · foil alt · MS01-041 reprint', 186),
  ('NIGHTCITYSHOWDOWN-S1-03', 'S1-03', 'Sandevistan (Top 4)', 'Gear', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 Top 4 · foil alt · MS01-095 reprint', 187),
  ('NIGHTCITYSHOWDOWN-S1-04', 'S1-04', 'Adam Smasher: Metal Over Meat (Showdown Champ)', 'Unit', 9, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 champion stamp · foil · MS01-041 reprint', 188),
  ('NIGHTCITYSHOWDOWN-S1-05', 'S1-05', 'Sandevistan (Judge)', 'Gear', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 Judge / staff stamp · foil · MS01-095 reprint', 189)
on conflict (id) do update set
  number = excluded.number,
  name = excluded.name,
  type = excluded.type,
  eurodollars = excluded.eurodollars,
  rarity = excluded.rarity,
  zone = excluded.zone,
  zone_slot = excluded.zone_slot,
  sheet = excluded.sheet,
  face = excluded.face,
  row_pos = excluded.row_pos,
  band = excluded.band,
  has_iconic = excluded.has_iconic,
  has_bstamp = excluded.has_bstamp,
  has_prstamp = excluded.has_prstamp,
  set_code = excluded.set_code,
  notes = excluded.notes,
  sort_order = excluded.sort_order;

insert into public.card_prices (card_id, variant, usd, updated_at)
select id, 'base', 0, now() from public.cards where set_code = 'NCS'
on conflict (card_id, variant) do nothing;
