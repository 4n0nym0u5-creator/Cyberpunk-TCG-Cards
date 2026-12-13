-- Night City Binder — schema + RLS

create extension if not exists "pgcrypto";

-- Shared card catalog
create table public.cards (
  id text primary key,
  number text not null,
  name text not null,
  type text not null check (type in ('Legend', 'Unit', 'Gear', 'Program')),
  eurodollars integer,
  rarity text not null,
  zone text,
  zone_slot integer,
  sheet integer,
  face text check (face is null or face in ('F', 'B')),
  row_pos integer check (row_pos is null or row_pos between 1 and 3),
  band text check (band is null or band in ('red', 'yellow', 'green', 'blue')),
  has_iconic boolean not null default false,
  has_bstamp boolean not null default false,
  has_prstamp boolean not null default false,
  set_code text not null check (set_code in ('MS01', 'showcase', 'NCB', 'NCS')),
  notes text,
  artist text,
  sort_order integer not null default 0
);

create index cards_set_sort on public.cards (set_code, sort_order);
create index cards_sheet on public.cards (sheet, face, row_pos);
create index cards_artist on public.cards (artist);

-- Shared USD market prices
create table public.card_prices (
  card_id text not null references public.cards (id) on delete cascade,
  variant text not null check (variant in ('base', 'iconic')),
  usd numeric(12, 2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (card_id, variant)
);

-- Per-user ownership (cross-device sync)
create table public.ownership (
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id text not null references public.cards (id) on delete cascade,
  copies integer not null default 0 check (copies between 0 and 25),
  beta_copies integer not null default 0 check (beta_copies between 0 and 25),
  prerelease_copies integer not null default 0 check (prerelease_copies between 0 and 25),
  retail_copies integer not null default 0 check (retail_copies between 0 and 25),
  brawl_copies integer not null default 0 check (brawl_copies between 0 and 25),
  brawl_champ_copies integer not null default 0 check (brawl_champ_copies between 0 and 25),
  brawl_judge_copies integer not null default 0 check (brawl_judge_copies between 0 and 25),
  iconic_copies integer not null default 0 check (iconic_copies between 0 and 25),
  beta_iconic_copies integer not null default 0 check (beta_iconic_copies between 0 and 25),
  retail_iconic_copies integer not null default 0 check (retail_iconic_copies between 0 and 25),
  bstamp_copies integer not null default 0 check (bstamp_copies between 0 and 25),
  prstamp_copies integer not null default 0 check (prstamp_copies between 0 and 25),
  price_override_usd numeric(12, 2),
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

create index ownership_user on public.ownership (user_id);

-- Per-user settings
create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  completion_mode text not null default 'ms01'
    check (completion_mode in ('ms01', 'everything_beta')),
  value_count_copies boolean not null default false,
  default_copy_source text not null default 'beta'
    check (default_copy_source in ('beta', 'retail', 'brawl')),
  display_currency text not null default 'USD'
    check (display_currency in ('USD', 'AUD')),
  updated_at timestamptz not null default now()
);

-- AU-reachable singles stock cache
create table if not exists public.seller_stock (
  card_id text not null references public.cards (id) on delete cascade,
  edition text not null check (edition in (
    'beta', 'retail', 'beta_iconic', 'retail_iconic', 'bstamp', 'prstamp', 'ks_promo'
  )),
  seller_id text not null check (seller_id in ('punkouter', 'obsession', 'mint')),
  title text not null,
  url text not null,
  price numeric(12, 2),
  currency text not null check (currency in ('USD', 'AUD')),
  available boolean not null default false,
  fetched_at timestamptz not null default now(),
  primary key (card_id, edition, seller_id)
);

create index if not exists seller_stock_available
  on public.seller_stock (available, edition);

create index if not exists seller_stock_fetched
  on public.seller_stock (fetched_at desc);

-- RLS
alter table public.cards enable row level security;
alter table public.card_prices enable row level security;
alter table public.seller_stock enable row level security;
alter table public.ownership enable row level security;
alter table public.user_settings enable row level security;

-- Catalog readable by anyone authenticated
create policy "cards_select_authenticated"
  on public.cards for select
  to authenticated
  using (true);

create policy "prices_select_authenticated"
  on public.card_prices for select
  to authenticated
  using (true);

create policy "seller_stock_select_authenticated"
  on public.seller_stock for select
  to authenticated
  using (true);

create policy "seller_stock_select_anon"
  on public.seller_stock for select
  to anon
  using (true);

-- Ownership: owner only
create policy "ownership_select_own"
  on public.ownership for select
  to authenticated
  using (auth.uid() = user_id);

create policy "ownership_insert_own"
  on public.ownership for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "ownership_update_own"
  on public.ownership for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "ownership_delete_own"
  on public.ownership for delete
  to authenticated
  using (auth.uid() = user_id);

-- Settings: owner only
create policy "settings_select_own"
  on public.user_settings for select
  to authenticated
  using (auth.uid() = user_id);

create policy "settings_insert_own"
  on public.user_settings for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "settings_update_own"
  on public.user_settings for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Touch updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger ownership_updated_at
  before update on public.ownership
  for each row execute function public.set_updated_at();

create trigger settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();
-- Auto-generated by scripts/generate-seed.mjs — do not edit by hand
-- MS01 141 + showcase 31 + NCB 18 + NCS 5 | Iconic MS01 32
-- Safe to re-run: upserts cards; does NOT wipe ownership.

insert into public.cards (
  id, number, name, type, eurodollars, rarity,
  zone, zone_slot, sheet, face, row_pos, band,
  has_iconic, has_bstamp, has_prstamp, set_code, notes, artist, sort_order
) values
  ('MS01-001', '001', 'Adam Smasher: Ender of Legends', 'Legend', 9, 'Epic', 'L', 1, 3, 'F', 1, 'red', TRUE, TRUE, TRUE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades). Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Envar', 0),
  ('MS01-002', '002', 'Dexter DeShawn: Off the Grid', 'Legend', NULL, 'Rare', 'L', 2, 3, 'F', 2, 'red', TRUE, FALSE, TRUE, 'MS01', 'Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Mooncolony', 1),
  ('MS01-003', '003', 'Johnny Silverhand: Rocking Renegade', 'Legend', NULL, 'Secret', 'L', 3, 3, 'F', 3, 'red', TRUE, FALSE, FALSE, 'MS01', NULL, 'CD Projekt Red', 2),
  ('MS01-004', '004', 'Royce: Psycho on the Edge', 'Legend', 6, 'Rare', 'L', 4, 3, 'B', 1, 'red', TRUE, TRUE, TRUE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades). Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Michal Ivan', 3),
  ('MS01-005a', '005a', 'V: Streetkid (a)', 'Legend', 5, 'Rare', 'L', 5, 3, 'B', 2, 'red', TRUE, FALSE, FALSE, 'MS01', NULL, 'Olgierd Ciszak', 4),
  ('MS01-005b', '005b', 'V: Streetkid (b)', 'Legend', 5, 'Rare', 'L', 21, 11, 'F', 1, 'red', TRUE, FALSE, FALSE, 'MS01', NULL, 'Olgierd Ciszak', 5),
  ('MS01-036', '036', 'Dum Dum: Maelstrom Triggerman', 'Legend', NULL, 'Rare', 'L', 6, 3, 'B', 3, 'yellow', TRUE, TRUE, TRUE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades). Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Łukasz Poller', 6),
  ('MS01-037', '037', 'Kerry Eurodyne: Axe, Attitude, Audience', 'Legend', NULL, 'Rare', 'L', 7, 4, 'F', 1, 'yellow', TRUE, FALSE, FALSE, 'MS01', NULL, 'Daniel Valaisis', 7),
  ('MS01-038', '038', 'Muamar Reyes: El Capitán', 'Legend', NULL, 'Rare', 'L', 8, 4, 'F', 2, 'yellow', TRUE, FALSE, TRUE, 'MS01', 'Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Mooncolony', 8),
  ('MS01-039', '039', 'River Ward: Detective on the Hunt', 'Legend', NULL, 'Rare', 'L', 9, 4, 'F', 3, 'yellow', TRUE, TRUE, FALSE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades).', 'Daniel Valaisis', 9),
  ('MS01-040', '040', 'Rogue Amendiares: Preem Solo', 'Legend', 7, 'Rare', 'L', 10, 4, 'B', 1, 'yellow', TRUE, TRUE, TRUE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades). Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Olgierd Ciszak', 10),
  ('MS01-071', '071', 'Goro Takemura: Vengeful Bodyguard', 'Legend', NULL, 'Rare', 'L', 11, 4, 'B', 2, 'green', TRUE, TRUE, TRUE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades). Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Daniel Valaisis', 11),
  ('MS01-072', '072', 'Hanako Arasaka: Daughter of the Emperor', 'Legend', NULL, 'Rare', 'L', 12, 4, 'B', 3, 'green', TRUE, FALSE, FALSE, 'MS01', NULL, 'Daniel Valaisis', 12),
  ('MS01-073', '073', 'Jackie Welles: Mama''s Favorite', 'Legend', 6, 'Rare', 'L', 13, 5, 'F', 1, 'green', TRUE, TRUE, FALSE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades).', 'Daniel Valaisis', 13),
  ('MS01-074', '074', 'Padre: Man of the Cross', 'Legend', NULL, 'Rare', 'L', 14, 5, 'F', 2, 'green', TRUE, FALSE, TRUE, 'MS01', 'Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Mooncolony', 14),
  ('MS01-075', '075', 'Panam Palmer: Nomad Cavalry', 'Legend', NULL, 'Epic', 'L', 15, 5, 'F', 3, 'green', TRUE, TRUE, FALSE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades).', 'Łukasz Poller', 15),
  ('MS01-106', '106', 'Alt Cunningham: Soulkiller Architect', 'Legend', NULL, 'Rare', 'L', 16, 5, 'B', 1, 'blue', TRUE, TRUE, TRUE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades). Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Daniel Valaisis', 16),
  ('MS01-107', '107', 'Evelyn Parker: Beautiful Enigma', 'Legend', NULL, 'Rare', 'L', 17, 5, 'B', 2, 'blue', TRUE, FALSE, FALSE, 'MS01', NULL, 'Daniel Valaisis', 17),
  ('MS01-108', '108', 'Judy Álvarez: Braindance Maestro', 'Legend', NULL, 'Epic', 'L', 18, 5, 'B', 3, 'blue', TRUE, TRUE, FALSE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades).', 'Gautier Viller', 18),
  ('MS01-109', '109', 'Sasha Yakovleva: Won''t Let You Down', 'Legend', 5, 'Secret', 'L', 19, 6, 'F', 1, 'blue', TRUE, FALSE, FALSE, 'MS01', NULL, 'Łukasz Poller', 19),
  ('MS01-110', '110', 'Wakako Okada: Peace and Harmony', 'Legend', NULL, 'Rare', 'L', 20, 6, 'F', 2, 'blue', TRUE, FALSE, TRUE, 'MS01', 'Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'Mooncolony', 20),
  ('MS01-006', '006', '6th Street Recruits', 'Unit', 4, 'Common', 'U', 1, 8, 'F', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Daniel Valaisis', 21),
  ('MS01-007', '007', 'Animals Wrecker', 'Unit', 6, 'Common', 'U', 2, 8, 'F', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michal Ivan', 22),
  ('MS01-008', '008', 'Chrome Fang', 'Unit', 5, 'Common', 'U', 3, 8, 'F', 3, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Bernard Kowalczuk', 23),
  ('MS01-009', '009', 'El Sombrerón: La Venganza Lenta', 'Unit', 5, 'Rare', 'U', 4, 8, 'B', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Rafael de Latorre & Clonerh', 24),
  ('MS01-010', '010', 'Japantown Jonin', 'Unit', 2, 'Common', 'U', 5, 8, 'B', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michał Dziekan', 25),
  ('MS01-011', '011', 'Johnny Silverhand: Never Stop Fighting', 'Unit', 6, 'Epic', 'U', 6, 8, 'B', 3, 'red', TRUE, FALSE, FALSE, 'MS01', NULL, 'Envar', 26),
  ('MS01-012', '012', 'Kerry Eurodyne: The Last Rockerboy', 'Unit', 4, 'Uncommon', 'U', 7, 9, 'F', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Envar', 27),
  ('MS01-013', '013', 'La Llorona: Ghost of the Past', 'Unit', 3, 'Uncommon', 'U', 8, 9, 'F', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 28),
  ('MS01-014', '014', 'Meredith Stout: Stone Cold Corpo', 'Unit', 4, 'Rare', 'U', 9, 9, 'F', 3, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Daniel Valaisis', 29),
  ('MS01-015', '015', 'Octant', 'Unit', 7, 'Common', 'U', 10, 9, 'B', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Federico Sabbatini', 30),
  ('MS01-016', '016', 'Royce: Don''t Call Me Simon', 'Unit', 5, 'Uncommon', 'U', 11, 9, 'B', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 31),
  ('MS01-017', '017', 'Ruthless Lowlife', 'Unit', 2, 'Common', 'U', 12, 9, 'B', 3, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Ilya Kuvshinov', 32),
  ('MS01-018', '018', 'Screw: Lovelorn Fool', 'Unit', 5, 'Common', 'U', 13, 10, 'F', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Rion Chow', 33),
  ('MS01-019', '019', 'Swordwise Huscle', 'Unit', 3, 'Common', 'U', 14, 10, 'F', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Olgierd Ciszak', 34),
  ('MS01-020', '020', 'V: Roamer of the Badlands', 'Unit', 5, 'Epic', 'U', 15, 10, 'F', 3, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Dardo Studios', 35),
  ('MS01-021', '021', 'Valentino Guerrera', 'Unit', 3, 'Common', 'U', 16, 10, 'B', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michał Dziekan', 36),
  ('MS01-022', '022', 'Yorinobu Arasaka: Steel Dragon', 'Unit', 7, 'Rare', 'U', 17, 10, 'B', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 37),
  ('MS01-041', '041', 'Adam Smasher: Metal Over Meat', 'Unit', 9, 'Epic', 'U', 18, 10, 'B', 3, 'yellow', TRUE, FALSE, FALSE, 'MS01', NULL, 'Dardo Studios', 38),
  ('MS01-042', '042', 'Alt Cunningham: Mother of Daemons', 'Unit', 7, 'Rare', 'U', 19, 11, 'F', 1, 'yellow', TRUE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 39),
  ('MS01-043', '043', 'Augmented Negotiators', 'Unit', 3, 'Common', 'U', 20, 11, 'F', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Bernard Kowalczuk', 40),
  ('MS01-044', '044', 'Caliber: Totentanz''s Top Dog', 'Unit', 5, 'Rare', 'U', 21, 11, 'F', 3, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'André Lima Araújo & Chris O''Halloran', 41),
  ('MS01-045', '045', 'Gilded Matón', 'Unit', 4, 'Common', 'U', 22, 11, 'B', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Josan Gonzalez (Deathburger)', 42),
  ('MS01-046', '046', 'Hanako Arasaka: In a Gilded Cage', 'Unit', 4, 'Rare', 'U', 23, 11, 'B', 2, 'yellow', TRUE, FALSE, FALSE, 'MS01', NULL, 'Daniel Valaisis', 43),
  ('MS01-047', '047', 'Heywood Ripperdoc', 'Unit', 6, 'Uncommon', 'U', 24, 11, 'B', 3, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Łukasz Poller', 44),
  ('MS01-048', '048', 'Jackie Welles: Ride or Die Choom', 'Unit', 6, 'Epic', 'U', 25, 12, 'F', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Ilya Kuvshinov', 45),
  ('MS01-049', '049', 'Maelstrom Goons', 'Unit', 3, 'Common', 'U', 26, 12, 'F', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Alexander Dudar', 46),
  ('MS01-050', '050', 'MaxTac Suppression Team', 'Unit', 5, 'Common', 'U', 27, 12, 'F', 3, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 47),
  ('MS01-051', '051', 'Offduty Malfini', 'Unit', 4, 'Common', 'U', 28, 12, 'B', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Bernard Kowalczuk', 48),
  ('MS01-052', '052', 'Rockn'' Rockerboy', 'Unit', 5, 'Common', 'U', 29, 12, 'B', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 49),
  ('MS01-053', '053', 'Secondhand Bombus', 'Unit', 2, 'Common', 'U', 30, 12, 'B', 3, 'yellow', FALSE, FALSE, FALSE, 'MS01', 'Also exists as JUDGEPROMOS-001 — file promo in showcase, not MS01.', 'Luca Claretti', 50),
  ('MS01-054', '054', 'Sketchy Ripper', 'Unit', 2, 'Common', 'U', 31, 13, 'F', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michał Dziekan', 51),
  ('MS01-055', '055', 'T-Bug: Amateur Philosopher', 'Unit', 4, 'Uncommon', 'U', 32, 13, 'F', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Łukasz Poller', 52),
  ('MS01-056', '056', 'Trauma Team Operatives', 'Unit', 6, 'Common', 'U', 33, 13, 'F', 3, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michal Ivan', 53),
  ('MS01-057', '057', 'Viktor Vektor: Drop Your Illusions', 'Unit', 5, 'Epic', 'U', 34, 13, 'B', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'TOPDOG Entertainment', 54),
  ('MS01-058', '058', 'Viktor Vektor: You Might Feel a Little Pinch', 'Unit', 3, 'Uncommon', 'U', 35, 13, 'B', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Łukasz Poller', 55),
  ('MS01-076', '076', 'Corpo Security', 'Unit', 2, 'Common', 'U', 36, 13, 'B', 3, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'CD PROJEKT RED', 56),
  ('MS01-077', '077', 'Emergency Atlus', 'Unit', 3, 'Common', 'U', 37, 14, 'F', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Robert Sammelin', 57),
  ('MS01-078', '078', 'Field Operator', 'Unit', 3, 'Common', 'U', 38, 14, 'F', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michal Ivan', 58),
  ('MS01-079', '079', 'Maelstrom Zealots', 'Unit', 4, 'Common', 'U', 39, 14, 'F', 3, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michał Dziekan', 59),
  ('MS01-080', '080', 'MaxTac AV', 'Unit', 5, 'Common', 'U', 40, 14, 'B', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Olgierd Ciszak', 60),
  ('MS01-081', '081', 'MaxTac Heavy', 'Unit', 7, 'Uncommon', 'U', 41, 14, 'B', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Olgierd Ciszak', 61),
  ('MS01-082', '082', 'MaxTac Squadron', 'Unit', 3, 'Common', 'U', 42, 14, 'B', 3, 'green', FALSE, FALSE, FALSE, 'MS01', 'Also exists as JUDGEPROMOS-002 — file promo in showcase, not MS01.', 'Olgierd Ciszak', 62),
  ('MS01-083', '083', 'Nadia: Fighting Through Grief', 'Unit', 6, 'Uncommon', 'U', 43, 15, 'F', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Miguel Valderrama', 63),
  ('MS01-084', '084', 'Pacifica Netrunner', 'Unit', 4, 'Common', 'U', 44, 15, 'F', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 64),
  ('MS01-085', '085', 'Panam Palmer: Strength Through Family', 'Unit', 6, 'Secret', 'U', 45, 15, 'F', 3, 'green', TRUE, FALSE, FALSE, 'MS01', NULL, 'Ilya Kuvshinov', 65),
  ('MS01-086', '086', 'Pepe Najarro: Working Doubles', 'Unit', 4, 'Uncommon', 'U', 46, 15, 'B', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'TOPDOG Entertainment', 66),
  ('MS01-087', '087', 'Riding Nomad', 'Unit', 5, 'Common', 'U', 47, 15, 'B', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michal Ivan', 67),
  ('MS01-088', '088', 'Sandayu Oda: Hanako''s Guardian', 'Unit', 7, 'Rare', 'U', 48, 15, 'B', 3, 'green', TRUE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 68),
  ('MS01-089', '089', 'Saul Bright: Stormrider', 'Unit', 8, 'Rare', 'U', 49, 16, 'F', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 69),
  ('MS01-090', '090', 'Tyger''s Whisper', 'Unit', 2, 'Common', 'U', 50, 16, 'F', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Bernard Kowalczuk', 70),
  ('MS01-091', '091', 'Valentino Street Racer', 'Unit', 3, 'Common', 'U', 51, 16, 'F', 3, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michał Dziekan', 71),
  ('MS01-092', '092', 'Wraith Marauders', 'Unit', 5, 'Uncommon', 'U', 52, 16, 'B', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Daniel Valaisis', 72),
  ('MS01-111', '111', 'Delamain: Rideshare AI', 'Unit', 3, 'Uncommon', 'U', 53, 16, 'B', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', 'Also exists as JUDGEPROMOS-003 — file promo in showcase, not MS01.', 'Łukasz Wiktorzak', 73),
  ('MS01-112', '112', 'Delamain Cab', 'Unit', 4, 'Common', 'U', 54, 16, 'B', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'CD PROJEKT RED', 74),
  ('MS01-113', '113', 'Evelyn Parker: Scheming Siren', 'Unit', 2, 'Uncommon', 'U', 55, 17, 'F', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Olgierd Ciszak', 75),
  ('MS01-114', '114', 'Hacked Corpo', 'Unit', 4, 'Common', 'U', 56, 17, 'F', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Luke Poller', 76),
  ('MS01-115', '115', 'Jacked-In Voodoo Boy', 'Unit', 2, 'Common', 'U', 57, 17, 'F', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Josan Gonzalez (Deathburger)', 77),
  ('MS01-116', '116', 'Judy Álvarez: Nothing to Doubt', 'Unit', 6, 'Secret', 'U', 58, 17, 'B', 1, 'blue', TRUE, FALSE, FALSE, 'MS01', NULL, 'Ilya Kuvshinov', 78),
  ('MS01-117', '117', 'Lizzy Wizzy: Delicate Weapon', 'Unit', 5, 'Rare', 'U', 59, 17, 'B', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'CD Projekt Red', 79),
  ('MS01-118', '118', 'Maman Brigitte: Spirit of Death', 'Unit', 5, 'Uncommon', 'U', 60, 17, 'B', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'TOPDOG Entertainment', 80),
  ('MS01-119', '119', 'Misty Olszewski: Mender of Broken Spirits', 'Unit', 3, 'Rare', 'U', 61, 18, 'F', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 81),
  ('MS01-120', '120', 'Modded Kusanagi', 'Unit', 6, 'Common', 'U', 62, 18, 'F', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Łukasz Poller', 82),
  ('MS01-121', '121', 'Modded Muramasa', 'Unit', 5, 'Common', 'U', 63, 18, 'F', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 83),
  ('MS01-122', '122', 'Mox Inciters', 'Unit', 3, 'Common', 'U', 64, 18, 'B', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michał Dziekan', 84),
  ('MS01-123', '123', 'Placide: Voodoo Sentinel', 'Unit', 8, 'Rare', 'U', 65, 18, 'B', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 85),
  ('MS01-124', '124', 'Psycho Squad', 'Unit', 4, 'Common', 'U', 66, 18, 'B', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Kieran McKeown & Giada Marchisio', 86),
  ('MS01-125', '125', 'Rita Wheeler: No Stupid Questions', 'Unit', 4, 'Common', 'U', 67, 19, 'F', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'TOPDOG Entertainment', 87),
  ('MS01-126', '126', 'Rogue Amendiares: Queen of the Afterlife', 'Unit', 5, 'Epic', 'U', 68, 19, 'F', 2, 'blue', TRUE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 88),
  ('MS01-127', '127', 'Westbrook Netrunner', 'Unit', 4, 'Common', 'U', 69, 19, 'F', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 89),
  ('MS01-023', '023', 'Arasaka Emergency Radioport', 'Gear', 2, 'Common', 'G', 1, 21, 'F', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 90),
  ('MS01-024', '024', 'Deadman Transmitter', 'Gear', 3, 'Uncommon', 'G', 2, 21, 'F', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 91),
  ('MS01-025', '025', 'Mantis Blades', 'Gear', 1, 'Common', 'G', 3, 21, 'F', 3, 'red', FALSE, TRUE, FALSE, 'MS01', 'Beta Event Nova Rare B-stamp — track B (stamped Nova) separately from normal copies. B lives in Vault (Legend playset, or after Saburo for Mantis Blades).', 'Ricardo Padierne Silvera', 92),
  ('MS01-026', '026', 'Satori: Sword of Saburo', 'Gear', 2, 'Uncommon', 'G', 4, 21, 'B', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Ivan Shavrin', 93),
  ('MS01-059', '059', 'Adrenaline Converter', 'Gear', 2, 'Common', 'G', 5, 21, 'B', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 94),
  ('MS01-060', '060', 'Gorilla Arms', 'Gear', 4, 'Common', 'G', 6, 21, 'B', 3, 'yellow', FALSE, FALSE, TRUE, 'MS01', 'Pre-release WTNC 2026 Nova Rare stamp — track W (stamped Nova) separately from normal copies (like Mantis B). W lives in Vault (Legend playset, or after Mantis B for Gorilla Arms). Normal Common/β/PR/R copies stay on Street.', 'TOPDOG Entertainment', 95),
  ('MS01-061', '061', 'Kiroshi Optics', 'Gear', 1, 'Common', 'G', 7, 22, 'F', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'CD Projekt Red', 96),
  ('MS01-062', '062', 'Mandibular Upgrade', 'Gear', 1, 'Common', 'G', 8, 22, 'F', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Lea Leonowicz', 97),
  ('MS01-063', '063', 'The Relic: Experimental Biochip', 'Gear', 5, 'Epic', 'G', 9, 22, 'F', 3, 'yellow', TRUE, FALSE, FALSE, 'MS01', NULL, 'Dardo Studios', 98),
  ('MS01-064', '064', 'Zetatech Faceplate', 'Gear', 2, 'Uncommon', 'G', 10, 22, 'B', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 99),
  ('MS01-093', '093', 'Overwatch: Panam''s Gift', 'Gear', 4, 'Epic', 'G', 11, 22, 'B', 2, 'green', TRUE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 100),
  ('MS01-094', '094', 'Riot Shield', 'Gear', 2, 'Uncommon', 'G', 12, 22, 'B', 3, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'TOPDOG Entertainment', 101),
  ('MS01-095', '095', 'Sandevistan', 'Gear', 3, 'Uncommon', 'G', 13, 23, 'F', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'CD Projekt Red', 102),
  ('MS01-096', '096', 'Zetatech Berserk', 'Gear', 6, 'Common', 'G', 14, 23, 'F', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 103),
  ('MS01-128', '128', 'Dying Night: V''s Pistol', 'Gear', 2, 'Rare', 'G', 15, 23, 'F', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Ivan Shavrin', 104),
  ('MS01-129', '129', 'NetWatch Netdriver', 'Gear', 3, 'Uncommon', 'G', 16, 23, 'B', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 105),
  ('MS01-130', '130', 'Tetratronic Rippler', 'Gear', 1, 'Common', 'G', 17, 23, 'B', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 106),
  ('MS01-027', '027', 'All is Lost', 'Program', 1, 'Common', 'P', 1, 24, 'F', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Fabrizio De Tommaso', 107),
  ('MS01-028', '028', 'Appetite for Destruction', 'Program', 3, 'Uncommon', 'P', 2, 24, 'F', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Miguel Valderrama & Jason Wordie', 108),
  ('MS01-029', '029', 'Bonnie and Clyde', 'Program', 3, 'Uncommon', 'P', 3, 24, 'F', 3, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Rion Chow', 109),
  ('MS01-030', '030', 'Carnage at the Colosseum', 'Program', 6, 'Common', 'P', 4, 24, 'B', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Matías Bergara', 110),
  ('MS01-031', '031', 'Detonate', 'Program', 1, 'Common', 'P', 5, 24, 'B', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michal Ivan', 111),
  ('MS01-032', '032', 'Gunpoint Diplomacy', 'Program', 4, 'Uncommon', 'P', 6, 24, 'B', 3, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Rafael de Latorre', 112),
  ('MS01-033', '033', 'Industrial Assembly', 'Program', 1, 'Uncommon', 'P', 7, 25, 'F', 1, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Alexander Dudar', 113),
  ('MS01-034', '034', 'Over the Edge', 'Program', 3, 'Common', 'P', 8, 25, 'F', 2, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Roberto Ricci', 114),
  ('MS01-035', '035', 'Shattered Memories', 'Program', 4, 'Rare', 'P', 9, 25, 'F', 3, 'red', FALSE, FALSE, FALSE, 'MS01', NULL, 'Max Fiumara', 115),
  ('MS01-065', '065', 'Afterparty at Lizzie''s', 'Program', 1, 'Common', 'P', 10, 25, 'B', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Alicja Użarowska', 116),
  ('MS01-066', '066', 'Bootleg Black Sapphire Show', 'Program', 5, 'Uncommon', 'P', 11, 25, 'B', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 117),
  ('MS01-067', '067', 'Cyberpsychosis', 'Program', 3, 'Uncommon', 'P', 12, 25, 'B', 3, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michal Ivan', 118),
  ('MS01-068', '068', 'Live with the Aftermath', 'Program', 3, 'Common', 'P', 13, 26, 'F', 1, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'DOFRESH', 119),
  ('MS01-069', '069', 'Safety Override', 'Program', 2, 'Common', 'P', 14, 26, 'F', 2, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Miguel Valderrama', 120),
  ('MS01-070', '070', 'The Heist', 'Program', 2, 'Uncommon', 'P', 15, 26, 'F', 3, 'yellow', FALSE, FALSE, FALSE, 'MS01', NULL, 'Dilara Özden', 121),
  ('MS01-097', '097', 'Corporate Surveillance', 'Program', 2, 'Uncommon', 'P', 16, 26, 'B', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'John Liew', 122),
  ('MS01-098', '098', '(Don''t Fear) The Reaper', 'Program', 7, 'Rare', 'P', 17, 26, 'B', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Alex Eckman-Lawn', 123),
  ('MS01-099', '099', 'Fool on the Hill', 'Program', 2, 'Rare', 'P', 18, 26, 'B', 3, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'DOFRESH', 124),
  ('MS01-100', '100', 'Memory Relapse', 'Program', 4, 'Uncommon', 'P', 19, 27, 'F', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Max Fiumara', 125),
  ('MS01-101', '101', 'Peace Offering', 'Program', 1, 'Common', 'P', 20, 27, 'F', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Mattia De Iulis', 126),
  ('MS01-102', '102', 'Synapse Burnout', 'Program', 1, 'Uncommon', 'P', 21, 27, 'F', 3, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michal Ivan', 127),
  ('MS01-103', '103', 'Take Control', 'Program', 2, 'Uncommon', 'P', 22, 27, 'B', 1, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'RUDCEF', 128),
  ('MS01-104', '104', 'We Gotta Live Together', 'Program', 5, 'Uncommon', 'P', 23, 27, 'B', 2, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Olgierd Ciszak', 129),
  ('MS01-105', '105', 'Wild in the Streets', 'Program', 5, 'Common', 'P', 24, 27, 'B', 3, 'green', FALSE, FALSE, FALSE, 'MS01', NULL, 'Bernard Kowalczuk', 130),
  ('MS01-131', '131', 'Chrome Reverie', 'Program', 3, 'Common', 'P', 25, 28, 'F', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'ADIA', 131),
  ('MS01-132', '132', 'Floor It', 'Program', 1, 'Common', 'P', 26, 28, 'F', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'DOFRESH', 132),
  ('MS01-133', '133', 'Les Élémens', 'Program', 5, 'Uncommon', 'P', 27, 28, 'F', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Bernard Kowalczuk', 133),
  ('MS01-134', '134', 'Nocturne OP55 N1', 'Program', 3, 'Rare', 'P', 28, 28, 'B', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Michał Dziekan', 134),
  ('MS01-135', '135', 'Pyramid Song', 'Program', 3, 'Rare', 'P', 29, 28, 'B', 2, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Elizaveta Kazakova', 135),
  ('MS01-136', '136', 'Reboot Optics', 'Program', 2, 'Common', 'P', 30, 28, 'B', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Miguel Valderrama', 136),
  ('MS01-137', '137', 'Three Mouths, One Desire', 'Program', 2, 'Common', 'P', 31, 29, 'F', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Łukasz Poller', 137),
  ('MS01-138', '138', 'Towerfall', 'Program', 6, 'Epic', 'P', 32, 29, 'F', 2, 'blue', TRUE, FALSE, FALSE, 'MS01', NULL, 'Mooncolony', 138),
  ('MS01-139', '139', 'Trust No One', 'Program', 1, 'Common', 'P', 33, 29, 'F', 3, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Jesús Hervás', 139),
  ('MS01-140', '140', 'Unlikely Bond', 'Program', 4, 'Common', 'P', 34, 29, 'B', 1, 'blue', FALSE, FALSE, FALSE, 'MS01', NULL, 'Fabrizio De Tommaso', 140),
  ('PRM01-003', '003', 'David Martinez: Built Different', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'KS $15M stretch · foil Nova Rare · all pledge tiers', NULL, 141),
  ('PRM01-004a', '004a', 'Lucyna Kushinada: Fresh Beginnings', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Non-foil Nova · newsletter + KS Wave 2 reward (replaces legacy N001)', NULL, 142),
  ('PRM01-004b', '004b', 'Lucyna Kushinada: Fresh Beginnings (Foil)', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Foil Nova · KS pre-launch follow/save + Wave 2 reward', NULL, 143),
  ('PRM01-005', '005', 'Rebecca: Having a Moment', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Convention demo + WeirdCrew digital con · Narupiti Harunsong art', 'Narupiti Harunsong', 144),
  ('PRM01-006', '006', 'Misty Olszewski: Mender of Broken Spirits', 'Unit', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Edgerunner Open ticket promo · Set 1 Promos', NULL, 145),
  ('PRM01-007', '007', 'Rebecca: Having a Moment (Alt)', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Set 1 Promos alt art · Pandart Studio (CDPR Moment box)', NULL, 146),
  ('PRM01-008', '008', 'Adam Smasher: Ender of Legends', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Set 1 Promos Nova · promo printing of MS01-001', NULL, 147),
  ('BOXTOPPERS-BETA-B001', 'β001', 'Yorinobu Arasaka: Embracing Destruction', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Beta box topper Nova Rare · random in KS Beta Booster Display', NULL, 148),
  ('BOXTOPPERS-BETA-B002', 'β002', 'Viktor Vektor: Sit Down and Relax', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Beta box topper Nova Rare · random in KS Beta Booster Display', NULL, 149),
  ('BOXTOPPERS-BETA-B003', 'β003', 'Goro Takemura: Hands Unclean', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Beta box topper Nova Rare · random in KS Beta Booster Display', NULL, 150),
  ('BOXTOPPERS-BETA-B004', 'β004', 'Saburo Arasaka: Stubborn Patriarch', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Beta box topper Nova Rare · random in KS Beta Booster Display', NULL, 151),
  ('BOXTOPPERS-BETA-B005', 'β005', 'Jackie Welles: Pour One Out For Me', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Beta box topper Nova Rare · random in KS Beta Booster Display', NULL, 152),
  ('BOXTOPPERS-BETA-B006', 'β006', 'V: Corporate Exile', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Beta box topper Nova Rare · random in KS Beta Booster Display', NULL, 153),
  ('BOXTOPPERS-RETAIL-001', '001', 'Yorinobu Arasaka: Embracing Destruction', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Retail box topper Nova Rare · random in retail Booster Display', NULL, 154),
  ('BOXTOPPERS-RETAIL-002', '002', 'Viktor Vektor: Sit Down and Relax', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Retail box topper Nova Rare · random in retail Booster Display', NULL, 155),
  ('BOXTOPPERS-RETAIL-003', '003', 'Goro Takemura: Hands Unclean', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Retail box topper Nova Rare · random in retail Booster Display', NULL, 156),
  ('BOXTOPPERS-RETAIL-004', '004', 'Saburo Arasaka: Stubborn Patriarch', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Retail box topper Nova Rare · random in retail Booster Display', NULL, 157),
  ('BOXTOPPERS-RETAIL-005', '005', 'Jackie Welles: Pour One Out For Me', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Retail box topper Nova Rare · random in retail Booster Display', NULL, 158),
  ('BOXTOPPERS-RETAIL-006', '006', 'V: Corporate Exile', 'Legend', NULL, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Retail box topper Nova Rare · random in retail Booster Display', NULL, 159),
  ('SD01-001', 'SD01-001', 'Viktor Vektor: Sit Down and Relax', 'Legend', NULL, 'Epic', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive', 'Envar', 160),
  ('SD01-002', 'SD01-002', 'Dexter DeShawn: One Last Chance', 'Unit', 3, 'Uncommon', 'X', NULL, 1, 'F', 2, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive — Vault back (not Legend)', 'Mooncolony', 161),
  ('SD01-011', 'SD01-011', 'Jackie Welles: Pour One Out For Me', 'Legend', NULL, 'Epic', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive', 'Envar', 162),
  ('SD01-012', 'SD01-012', 'V: Corporate Exile', 'Legend', 5, 'Epic', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive', 'Envar', 163),
  ('SD01-015', 'SD01-015', 'MT0D12 Flathead', 'Unit', 5, 'Uncommon', 'X', NULL, 1, 'F', 3, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive — Vault back (not Legend)', 'Federico Sabbatini', 164),
  ('SD02-001', 'SD02-001', 'Yorinobu Arasaka: Embracing Destruction', 'Legend', NULL, 'Epic', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive', 'ADIA', 165),
  ('SD02-012', 'SD02-012', 'Goro Takemura: Hands Unclean', 'Legend', 5, 'Epic', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive', 'Bad Moon Studio', 166),
  ('SD02-013', 'SD02-013', 'Saburo Arasaka: Stubborn Patriarch', 'Legend', NULL, 'Epic', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive', 'ADIA', 167),
  ('SD02-017', 'SD02-017', 'Goro Takemura: Losing His Way', 'Unit', 4, 'Uncommon', 'X', NULL, 1, 'B', 1, NULL, FALSE, FALSE, FALSE, 'showcase', 'Starter deck exclusive — Vault back (not Legend)', 'Ilya Kuvshinov', 168),
  ('JUDGEPROMOS-001', 'JUDGEPROMOS-001', 'Secondhand Bombus (Judge Promo)', 'Unit', 2, 'Promo', 'X', NULL, 1, 'B', 2, NULL, FALSE, FALSE, FALSE, 'showcase', 'Promo stamp of MS01-053 — Vault back (not Legend)', 'Luca Claretti', 169),
  ('JUDGEPROMOS-002', 'JUDGEPROMOS-002', 'MaxTac Squadron (Judge Promo)', 'Unit', 3, 'Promo', 'X', NULL, 1, 'B', 3, NULL, FALSE, FALSE, FALSE, 'showcase', 'Promo stamp of MS01-082 — Vault back (not Legend)', 'Olgierd Ciszak', 170),
  ('JUDGEPROMOS-003', 'JUDGEPROMOS-003', 'Delamain: Rideshare AI (Judge Promo)', 'Unit', 3, 'Promo', 'X', NULL, 2, 'F', 1, NULL, FALSE, FALSE, FALSE, 'showcase', 'Promo stamp of MS01-111 — Vault back (not Legend)', 'Łukasz Wiktorzak', 171),
  ('NIGHTCITYBRAWL-S1-01', 'S1-01', 'Kerry Eurodyne: The Last Rockerboy', 'Unit', 4, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-012 reprint', NULL, 172),
  ('NIGHTCITYBRAWL-S1-00', 'S1-02', 'Minotaur', 'Unit', 7, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · exclusive (KS / Embracing Power)', 'CD Projekt Red', 173),
  ('NIGHTCITYBRAWL-S1-03', 'S1-03', 'Satori: Sword of Saburo', 'Gear', 2, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-026 reprint', NULL, 174),
  ('NIGHTCITYBRAWL-S1-04', 'S1-04', 'Jackie Welles: Ride or Die Choom', 'Unit', 6, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-048 reprint', NULL, 175),
  ('NIGHTCITYBRAWL-S1-05', 'S1-05', 'Secondhand Bombus', 'Unit', 2, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-053 reprint', NULL, 176),
  ('NIGHTCITYBRAWL-S1-06', 'S1-06', 'Mandibular Upgrade', 'Gear', 1, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-062 reprint', NULL, 177),
  ('NIGHTCITYBRAWL-S1-07', 'S1-07', 'Bootleg Black Sapphire Show', 'Program', 5, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-066 reprint', NULL, 178),
  ('NIGHTCITYBRAWL-S1-08', 'S1-08', 'Cyberpsychosis', 'Program', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-067 reprint', NULL, 179),
  ('NIGHTCITYBRAWL-S1-09', 'S1-09', 'Corpo Security', 'Unit', 2, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-076 reprint', NULL, 180),
  ('NIGHTCITYBRAWL-S1-10', 'S1-10', 'MaxTac Squadron', 'Unit', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-082 reprint', NULL, 181),
  ('NIGHTCITYBRAWL-S1-11', 'S1-11', 'Wraith Marauders', 'Unit', 5, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-092 reprint', NULL, 182),
  ('NIGHTCITYBRAWL-S1-12', 'S1-12', '(Don''t Fear) The Reaper', 'Program', 7, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-098 reprint', NULL, 183),
  ('NIGHTCITYBRAWL-S1-13', 'S1-13', 'We Gotta Live Together', 'Program', 5, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-104 reprint', NULL, 184),
  ('NIGHTCITYBRAWL-S1-14', 'S1-14', 'Delamain Cab', 'Unit', 4, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-112 reprint', NULL, 185),
  ('NIGHTCITYBRAWL-S1-15', 'S1-15', 'Maman Brigitte: Spirit of Death', 'Unit', 5, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-118 reprint', NULL, 186),
  ('NIGHTCITYBRAWL-S1-16', 'S1-16', 'Dying Night: V''s Pistol', 'Gear', 2, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-128 reprint', NULL, 187),
  ('NIGHTCITYBRAWL-S1-17', 'S1-17', 'NetWatch Netdriver', 'Gear', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-129 reprint', NULL, 188),
  ('NIGHTCITYBRAWL-S1-18', 'S1-18', 'Floor It', 'Program', 1, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCB', 'NCB Season 1 Nova · MS01-132 reprint', NULL, 189),
  ('NIGHTCITYSHOWDOWN-S1-01', 'S1-01', 'Sandevistan', 'Gear', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 participation · non-foil alt · MS01-095 reprint', NULL, 190),
  ('NIGHTCITYSHOWDOWN-S1-02', 'S1-02', 'Adam Smasher: Metal Over Meat', 'Unit', 9, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 Top 8 · foil alt · MS01-041 reprint', NULL, 191),
  ('NIGHTCITYSHOWDOWN-S1-03', 'S1-03', 'Sandevistan (Top 4)', 'Gear', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 Top 4 · foil alt · MS01-095 reprint', NULL, 192),
  ('NIGHTCITYSHOWDOWN-S1-04', 'S1-04', 'Adam Smasher: Metal Over Meat (Showdown Champ)', 'Unit', 9, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 champion stamp · foil · MS01-041 reprint', NULL, 193),
  ('NIGHTCITYSHOWDOWN-S1-05', 'S1-05', 'Sandevistan (Judge)', 'Gear', 3, 'Nova', 'X', NULL, NULL, NULL, NULL, NULL, FALSE, FALSE, FALSE, 'NCS', 'Showdown S1 Judge / staff stamp · foil · MS01-095 reprint', NULL, 194)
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
  artist = excluded.artist,
  sort_order = excluded.sort_order;

-- Retired showcase rows (Gorilla Arms WTNC now stamps MS01-060 like Mantis B;
-- legacy Lucy N001 replaced by PRM01-004a / PRM01-004b)
delete from public.cards where id in ('PRERELEASERETAIL-011', 'N001');

-- Placeholder USD prices — refresh with: npm run prices
insert into public.card_prices (card_id, variant, usd, updated_at)
select id, 'base', 0, now() from public.cards
on conflict (card_id, variant) do nothing;

insert into public.card_prices (card_id, variant, usd, updated_at)
select id, 'iconic', 0, now() from public.cards where has_iconic = true
on conflict (card_id, variant) do nothing;
