/**
 * Map each catalog card to the correct TCGPlayer product image.
 * MS01 base: exact collector number (B001 → MS01-001, B005a → MS01-005a).
 * MS01 iconic: exact normalized name against Iconic Legend/Secret/Other printings.
 * Showcase: starter exclusives (SD*) use the starter Epic as base. Box-topper Novas
 *           are their own cards, not Iconic alts of the starter.
 */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cards = JSON.parse(readFileSync(join(root, 'data/cards.json'), 'utf8'));
const raw = JSON.parse(readFileSync(join(root, 'data/tcgplayer-beta-raw.json'), 'utf8'));
const extras = JSON.parse(readFileSync(join(root, 'data/tcgplayer-extras-raw.json'), 'utf8'));

function toOurNumber(tcgNum) {
  if (!tcgNum) return null;
  const m = String(tcgNum).match(/^B0*(\d+[A-Za-z]?)$/i);
  if (!m) return null;
  const rawN = m[1];
  const letter = (rawN.match(/[A-Za-z]$/) || [''])[0].toLowerCase();
  const digits = rawN.replace(/[A-Za-z]$/, '');
  return digits.padStart(3, '0') + letter;
}

function normName(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(
      /\((epic|secret|rare|uncommon|common|ilegend|isecret|io|nova|promo|iconic[^)]*|\d+)\)/gi,
      '',
    )
    .replace(/[:\-–—]/g, ' ')
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strip gender / printing suffixes so Streetkid (a)/(b) share one Iconic art. */
function normNameForIconic(s) {
  return normName(s).replace(/\s+[ab]$/i, '').trim();
}

function img(productId, meta = {}) {
  return {
    productId,
    url: `https://product-images.tcgplayer.com/fit-in/437x437/${productId}.jpg`,
    urlHi: `https://product-images.tcgplayer.com/${productId}.jpg`,
    ...meta,
  };
}

function isStarterExclusive(cardId) {
  return String(cardId).startsWith('SD01') || String(cardId).startsWith('SD02');
}

/** Prefer starter-deck Epic for SD* base (not box-topper Nova / Iconic alt). */
function showcaseBaseScore(row, cardId) {
  let score = 0;
  const set = row.setName || '';
  const rarity = row.rarity || '';
  if (isStarterExclusive(cardId)) {
    if (/starter/i.test(set)) score += 100;
    if (cardId.startsWith('SD01') && /heist/i.test(set)) score += 40;
    if (cardId.startsWith('SD02') && /embracing/i.test(set)) score += 40;
    if (/epic/i.test(rarity)) score += 20;
    if (/uncommon|common/i.test(rarity)) score += 10;
    // Box-topper Nova is the Iconic alt — never use as base.
    if (/nova/i.test(rarity) || /box-toppers/i.test(set)) score -= 120;
    return score;
  }
  if (/nova/i.test(rarity)) score += 50;
  if (/box-toppers/i.test(set)) score += 40;
  if (/set-1-promos/i.test(set)) score += 40;
  if (/night-city-brawl/i.test(set)) score += 35;
  if (/pre-release-retail/i.test(set)) score += 45;
  if (/pre-release/i.test(set)) score += 10;
  if (/starter/i.test(set)) score -= 20;
  if (cardId.startsWith('PRM') && /promo|box-toppers/i.test(set)) score += 20;
  if (cardId.startsWith('NIGHTCITYBRAWL') && /brawl/i.test(set)) score += 30;
  if (cardId.startsWith('JUDGE') && /brawl|promo/i.test(set)) score += 15;
  if (cardId.startsWith('PRERELEASE') && /pre-release/i.test(set)) score += 40;
  return score;
}

const images = {};
const ms01 = cards.filter((c) => c.set_code === 'MS01');
const showcase = cards.filter((c) => c.set_code === 'showcase');
const ncb = cards.filter((c) => c.set_code === 'NCB');

// --- MS01 base by collector number ---
for (const r of raw.filter((x) => !/iconic/i.test(x.rarity))) {
  const n = toOurNumber(r.number);
  if (!n) continue;
  const id = `MS01-${n}`;
  if (!ms01.some((c) => c.id === id)) continue;
  images[id] = images[id] || {};
  images[id].base = img(r.productId, {
    tcgNumber: r.number,
    tcgName: r.name,
    rarity: r.rarity,
  });
}

// --- MS01 iconic by normalized name (a/b variants share one Iconic) ---
const byNorm = new Map();
for (const c of ms01) {
  const key = normNameForIconic(c.name);
  if (!byNorm.has(key)) byNorm.set(key, []);
  byNorm.get(key).push(c);
}
for (const r of raw.filter((x) => /iconic/i.test(x.rarity))) {
  const matches = byNorm.get(normNameForIconic(r.name)) || [];
  if (!matches.length) {
    console.warn('ICONIC UNMATCHED:', r.name);
    continue;
  }
  for (const card of matches) {
    images[card.id] = images[card.id] || {};
    images[card.id].iconic = img(r.productId, {
      tcgNumber: r.number,
      tcgName: r.name,
      rarity: r.rarity,
    });
  }
}

function isBoxTopperCard(cardId) {
  return String(cardId).startsWith('BOXTOPPERS-');
}

function isPrm01Card(cardId) {
  return String(cardId).startsWith('PRM01-');
}

// --- Showcase: starter Epic base. Box toppers are separate cards. ---
for (const card of showcase) {
  if (isBoxTopperCard(card.id) || isPrm01Card(card.id)) continue; // handled below
  const key = normName(
    card.name.replace(/\s*\((Judge Promo|Pre-release|Foil|Alt)\)\s*/i, ''),
  );
  const candidates = extras.filter((e) => normName(e.name) === key);
  if (!candidates.length) continue;
  candidates.sort(
    (a, b) => showcaseBaseScore(b, card.id) - showcaseBaseScore(a, card.id),
  );
  const best = candidates[0];
  images[card.id] = images[card.id] || {};
  images[card.id].base = img(best.productId, {
    tcgNumber: best.number,
    tcgName: best.name,
    rarity: best.rarity,
    setName: best.setName,
  });
}

// --- Set 1 / KS promos (PRM01): TCGPlayer when listed, else Ripperdeck ---
const PRM01_TCGPLAYER = {
  'PRM01-005': 715251, // Rebecca · Narupiti
  'PRM01-006': 719653, // Misty
  'PRM01-007': 715255, // Rebecca · Pandart
  'PRM01-008': 715247, // Adam Smasher: Ender of Legends
};
for (const card of showcase.filter((c) => isPrm01Card(c.id))) {
  const productId = PRM01_TCGPLAYER[card.id];
  if (!productId) continue;
  const row =
    extras.find((e) => e.productId === productId) || {
      productId,
      number: card.number,
      name: card.name,
      rarity: 'Nova Rare',
      setName: 'set-1-promos',
    };
  images[card.id] = images[card.id] || {};
  images[card.id].base = img(productId, {
    tcgNumber: row.number,
    tcgName: row.name,
    rarity: row.rarity,
    setName: row.setName,
  });
}

// --- Beta box toppers: TCGPlayer box-toppers-beta by collector number ---
const betaToppers = extras.filter((e) => /box-toppers-beta/i.test(e.setName || ''));
for (const card of showcase.filter((c) => c.id.startsWith('BOXTOPPERS-BETA'))) {
  const num = String(card.number || '').replace(/^β/i, 'B').toUpperCase();
  const best =
    betaToppers.find((e) => String(e.number || '').toUpperCase() === num) ||
    betaToppers.find((e) => normName(e.name) === normName(card.name));
  if (!best) continue;
  images[card.id] = images[card.id] || {};
  images[card.id].base = img(best.productId, {
    tcgNumber: best.number,
    tcgName: best.name,
    rarity: best.rarity,
    setName: best.setName,
  });
}

// --- Retail Iconics + box toppers: ripperdeck art (not in TCGPlayer dumps) ---
async function mapRetailArtFromRipperdeck() {
  const retail = showcase.filter((c) => c.id.startsWith('BOXTOPPERS-RETAIL'));
  try {
    const res = await fetch('https://ripperdeck.gg/api/cards', {
      headers: { Accept: 'application/json', 'User-Agent': 'NightCityBinder/1.0' },
    });
    if (!res.ok) throw new Error(String(res.status));
    const rows = await res.json();
    const catalog = Array.isArray(rows) ? rows : [];
    const retailBases = catalog.filter(
      (r) =>
        r.set_code === 'welcometonightcityretail' &&
        !/^iconic_/i.test(r.rarity || '') &&
        r.image_url,
    );
    const ms01ByNumber = new Map(
      ms01.map((c) => [String(c.number || '').toLowerCase(), c]),
    );
    for (const row of retailBases) {
      const card = ms01ByNumber.get(String(row.card_number || '').toLowerCase());
      if (!card) continue;
      images[card.id] = images[card.id] || {};
      images[card.id].retail = {
        url: row.image_url,
        urlHi: row.image_url,
        tcgNumber: row.card_number,
        tcgName: row.name,
        rarity: row.rarity,
        setName: row.set_name || 'welcometonightcityretail',
        source: 'ripperdeck',
      };
    }

    const retailIconics = catalog.filter(
      (r) =>
        r.set_code === 'welcometonightcityretail' &&
        /^iconic_/i.test(r.rarity || '') &&
        r.image_url,
    );
    for (const row of retailIconics) {
      const matches = byNorm.get(normNameForIconic(row.name)) || [];
      for (const card of matches) {
        images[card.id] = images[card.id] || {};
        images[card.id].retailIconic = {
          url: row.image_url,
          urlHi: row.image_url,
          tcgNumber: row.card_number,
          tcgName: row.name,
          rarity: row.rarity,
          setName: row.set_name,
          source: 'ripperdeck',
        };
      }
    }

    const pool = catalog.filter(
      (r) => r.set_code === 'boxtoppersretail',
    );
    for (const card of retail) {
      const num = String(card.number || '').replace(/^0+/, '') || '0';
      const best =
        pool.find((r) => String(r.card_number || '').replace(/^0+/, '') === num) ||
        pool.find((r) => normName(r.name) === normName(card.name));
      if (!best?.image_url) continue;
      images[card.id] = images[card.id] || {};
      images[card.id].base = {
        url: best.image_url,
        urlHi: best.image_url,
        tcgNumber: best.card_number,
        tcgName: best.name,
        rarity: best.rarity || 'Nova Rare',
        setName: 'box-toppers-retail',
        source: 'ripperdeck',
      };
    }
  } catch (err) {
    console.warn('retail box toppers art fetch failed:', err.message || err);
  }
}

await mapRetailArtFromRipperdeck();

// --- PRM01 Lucy / David (no reliable TCGPlayer listing yet) via Ripperdeck ---
async function mapPrm01ArtFromRipperdeck() {
  const needed = showcase.filter(
    (c) => isPrm01Card(c.id) && !images[c.id]?.base,
  );
  if (!needed.length) return;
  try {
    const res = await fetch('https://ripperdeck.gg/api/cards', {
      headers: { Accept: 'application/json', 'User-Agent': 'NightCityBinder/1.0' },
    });
    if (!res.ok) throw new Error(String(res.status));
    const rows = await res.json();
    const catalog = Array.isArray(rows) ? rows : [];
    const prm = catalog.filter(
      (r) =>
        String(r.set_code || '').toUpperCase() === 'PRM01' && r.image_url,
    );
    for (const card of needed) {
      const num = String(card.number || '').toLowerCase();
      const best =
        prm.find((r) => String(r.card_number || '').toLowerCase() === num) ||
        prm.find((r) => normName(r.name) === normName(card.name.replace(/\s*\((Foil|Alt)\)\s*/i, '')));
      if (!best?.image_url) continue;
      images[card.id] = images[card.id] || {};
      images[card.id].base = {
        url: best.image_url,
        urlHi: best.image_url,
        tcgNumber: best.card_number,
        tcgName: best.name,
        rarity: best.rarity || 'Nova Rare',
        setName: 'PRM01',
        source: 'ripperdeck',
      };
    }
  } catch (err) {
    console.warn('PRM01 art fetch failed:', err.message || err);
  }
}

await mapPrm01ArtFromRipperdeck();

// --- Night City Brawl Season 1: prefer night-city-brawl-season-1 products ---
const brawlExtras = extras.filter((e) => /night-city-brawl/i.test(e.setName || ''));
for (const card of ncb) {
  const key = normName(card.name);
  const candidates = brawlExtras.filter((e) => normName(e.name) === key);
  if (!candidates.length) continue;
  const best = candidates[0];
  images[card.id] = images[card.id] || {};
  images[card.id].base = img(best.productId, {
    tcgNumber: best.number,
    tcgName: best.name,
    rarity: best.rarity,
    setName: best.setName,
  });
}

/** Brawl Champ stamps are separate TCGPlayer products (collector 019–036). */
const BRAWL_CHAMP_PRODUCTS = {
  'NIGHTCITYBRAWL-S1-01': [733492, '019', 'Kerry Eurodyne - The Last Rockerboy (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-00': [733493, '020', 'Minotaur (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-03': [733494, '021', 'Satori - Sword of Saburo (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-04': [733495, '022', 'Jackie Welles - Ride or Die Choom (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-05': [733496, '023', 'Secondhand Bombus (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-06': [733497, '024', 'Mandibular Upgrade (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-07': [733498, '025', 'Bootleg Black Sapphire Show (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-08': [733499, '026', 'Cyberpsychosis (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-09': [733500, '027', 'Corpo Security (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-10': [733501, '028', 'MaxTac Squadron (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-11': [733502, '029', 'Wraith Marauders (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-12': [733503, '030', "(Don't Fear) The Reaper (Brawl Champ)"],
  'NIGHTCITYBRAWL-S1-13': [733504, '031', 'We Gotta Live Together (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-14': [733505, '032', 'Delamain Cab (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-15': [733506, '033', 'Maman Brigitte - Spirit of Death (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-16': [733507, '034', "Dying Night - V's Pistol (Brawl Champ)"],
  'NIGHTCITYBRAWL-S1-17': [733508, '035', 'NetWatch Netdriver (Brawl Champ)'],
  'NIGHTCITYBRAWL-S1-18': [733509, '036', 'Floor It (Brawl Champ)'],
};
for (const card of ncb) {
  const spec = BRAWL_CHAMP_PRODUCTS[card.id];
  if (!spec) continue;
  const [productId, tcgNumber, tcgName] = spec;
  images[card.id] = images[card.id] || {};
  images[card.id].champ = img(productId, {
    tcgNumber,
    tcgName,
    rarity: 'Nova Rare',
    setName: 'night-city-brawl-season-1',
  });
}

// --- Night City Showdown Season 1: fixed TCGPlayer product map ---
const ncs = cards.filter((c) => c.set_code === 'NCS');
const SHOWDOWN_PRODUCTS = {
  'NIGHTCITYSHOWDOWN-S1-01': 733735, // Sandevistan participation
  'NIGHTCITYSHOWDOWN-S1-02': 733739, // Adam Smasher Metal Over Meat Top 8
  'NIGHTCITYSHOWDOWN-S1-03': 733736, // Sandevistan Top 4
  'NIGHTCITYSHOWDOWN-S1-04': 733740, // Adam Smasher Showdown Champ
  'NIGHTCITYSHOWDOWN-S1-05': 733738, // Sandevistan Judge
};
for (const card of ncs) {
  const productId = SHOWDOWN_PRODUCTS[card.id];
  if (!productId) continue;
  const row =
    extras.find((e) => e.productId === productId) || {
      productId,
      number: String(card.number || '').replace(/^S1-0?/, '') || undefined,
      name: card.name,
      rarity: 'Nova Rare',
      setName: productId === 733738 ? 'judge-promos' : 'set-1-promos',
    };
  images[card.id] = images[card.id] || {};
  images[card.id].base = img(productId, {
    tcgNumber: row.number,
    tcgName: row.name,
    rarity: row.rarity,
    setName: row.setName,
  });
}

const missingBase = ms01.filter((c) => !images[c.id]?.base);
const missingShowcase = showcase.filter((c) => !images[c.id]?.base);
const missingNcb = ncb.filter((c) => !images[c.id]?.base);
const missingNcs = ncs.filter((c) => !images[c.id]?.base);
const iconicCount = Object.values(images).filter((v) => v.iconic).length;
const retailIconicCount = Object.values(images).filter((v) => v.retailIconic).length;
const retailBaseCount = ms01.filter((c) => images[c.id]?.retail).length;
const missingRetail = ms01.filter((c) => !images[c.id]?.retail);

console.log(
  JSON.stringify(
    {
      ms01Base: ms01.length - missingBase.length,
      iconic: iconicCount,
      retailBase: retailBaseCount,
      retailIconic: retailIconicCount,
      missingRetail: missingRetail.map((c) => c.id),
      showcase: showcase.length - missingShowcase.length,
      ncb: ncb.length - missingNcb.length,
      ncs: ncs.length - missingNcs.length,
      missingBase: missingBase.map((c) => c.id),
      missingShowcase: missingShowcase.map((c) => `${c.id} ${c.name}`),
      missingNcb: missingNcb.map((c) => `${c.id} ${c.name}`),
      missingNcs: missingNcs.map((c) => `${c.id} ${c.name}`),
      // sanity
      adamEnder: images['MS01-001']?.base?.tcgNumber,
      adamMetal: images['MS01-041']?.base?.tcgNumber,
      minotaur: images['NIGHTCITYBRAWL-S1-00']?.base,
      kerryNcb: images['NIGHTCITYBRAWL-S1-01']?.base,
      rebecca: images['PRM01-005']?.base?.tcgName,
      viktorBase: images['SD01-001']?.base?.setName,
      viktorIconic: images['SD01-001']?.iconic?.setName || null,
      vExileBase: images['SD01-012']?.base?.setName,
      vExileIconic: images['SD01-012']?.iconic?.setName || null,
      goroBase: images['SD02-012']?.base?.setName,
      goroIconic: images['SD02-012']?.iconic?.setName || null,
    },
    null,
    2,
  ),
);

if (missingNcb.length) {
  console.error('FATAL: missing Night City Brawl images');
  process.exit(1);
}

if (missingNcs.length) {
  console.error('FATAL: missing Night City Showdown images');
  process.exit(1);
}

if (missingBase.length) {
  console.error('FATAL: missing MS01 base images');
  process.exit(1);
}

mkdirSync(join(root, 'public/data'), { recursive: true });
mkdirSync(join(root, 'docs/data'), { recursive: true });
const out = join(root, 'data/card-images.json');
writeFileSync(out, JSON.stringify(images, null, 2));
copyFileSync(out, join(root, 'public/data/card-images.json'));
copyFileSync(out, join(root, 'docs/data/card-images.json'));
console.log('Wrote data/card-images.json + public/data/card-images.json + docs/data/card-images.json');
