-- Seed Set 1 / Kickstarter promos (PRM01) and retire legacy Lucy id N001.
-- Ownership FK requires these rows before β/R upserts succeed.

-- Move any legacy Lucy ownership onto the official non-foil printing.
update public.ownership
set card_id = 'PRM01-004a'
where card_id = 'N001'
  and not exists (
    select 1 from public.ownership o2
    where o2.user_id = ownership.user_id and o2.card_id = 'PRM01-004a'
  );

delete from public.ownership where card_id = 'N001';
delete from public.card_prices where card_id = 'N001';
delete from public.cards where id = 'N001';

insert into public.cards (
  id, number, name, type, eurodollars, rarity,
  zone, zone_slot, sheet, face, row_pos, band,
  has_iconic, has_bstamp, has_prstamp, set_code, notes, sort_order
) values
  ('PRM01-003', '003', 'David Martinez: Built Different', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'KS $15M stretch · foil Nova Rare · all pledge tiers', 141),
  ('PRM01-004a', '004a', 'Lucyna Kushinada: Fresh Beginnings', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Non-foil Nova · newsletter + KS Wave 2 reward (replaces legacy N001)', 142),
  ('PRM01-004b', '004b', 'Lucyna Kushinada: Fresh Beginnings (Foil)', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Foil Nova · KS pre-launch follow/save + Wave 2 reward', 143),
  ('PRM01-005', '005', 'Rebecca: Having a Moment', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Convention demo + WeirdCrew digital con · Narupiti Harunsong art', 144),
  ('PRM01-006', '006', 'Misty Olszewski: Mender of Broken Spirits', 'Unit', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Edgerunner Open ticket promo · Set 1 Promos', 145),
  ('PRM01-007', '007', 'Rebecca: Having a Moment (Alt)', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Set 1 Promos alt art · Pandart Studio (CDPR Moment box)', 146),
  ('PRM01-008', '008', 'Adam Smasher: Ender of Legends', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Set 1 Promos Nova · promo printing of MS01-001', 147)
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
select id, 'base', 0, now() from public.cards where id like 'PRM01-%'
on conflict (card_id, variant) do nothing;
