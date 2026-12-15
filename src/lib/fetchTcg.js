/**
 * Fetch TCG (fetchtcg.com) Cyberpunk singles: lowest AU listing for a gap.
 * The public catalog is 6 pages. Search is rate-limited, so results are cached.
 */

const API = 'https://api.fetchtcg.com/v3/cards';
const CARD_PAGE = 'https://www.fetchtcg.com/cards';
const CACHE_KEY = 'ncb-fetch-market';
const CACHE_MS = 12 * 60 * 60 * 1000;
const PAGE_SIZE = 100;

const BETA_BASE = new Set([
  'C_standard_normal',
  'UC_standard_normal',
  'R_standard_foil',
  'E_standard_foil',
  'SCR_standard_foil',
]);
const BETA_ICONIC = new Set(['IL_standard_foil', 'IO_standard_foil', 'ISCR_standard_foil']);
const RETAIL_ICONIC = new Set(['I_I_foil', 'I2_I_foil', 'I3_I_foil', 'IR_standard_foil']);
const KS_NUMBERS = new Set(['005', '006', '007', '008']);

const CONDITION_LABELS = {
  'raw-nm': 'NM',
  'raw-lp': 'LP',
  'raw-mp': 'MP',
  'raw-hp': 'HP',
  'raw-d': 'DMG',
  'raw-m': 'M',
};

export function fetchConditionLabel(condition) {
  return CONDITION_LABELS[condition] || '';
}

export const FETCH_SHOP = {
  id: 'fetch',
  name: 'Fetch TCG',
  url: 'https://www.fetchtcg.com/marketplace/listings',
};

function normName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\(brawl champ\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function padNumber(value) {
  const match = String(value || '').match(/(\d+)/);
  return match ? match[1].padStart(3, '0') : null;
}

function parsePrinting(row) {
  const match = String(row.id || '').match(/^cyber_([A-Za-z0-9]+)-([a-z]?)(\d+)_(.+)$/i);
  if (!match) return null;
  const price = row.bestListingPrice == null ? null : Number(row.bestListingPrice);
  return {
    id: row.id,
    set: match[1],
    number: match[3].padStart(3, '0'),
    suffix: match[4],
    name: row.cardName || '',
    urlName: row.urlName || '',
    price: Number.isFinite(price) ? price : null,
    currency: row.bestListingCurrency || 'AUD',
    condition: row.bestListingCondition || null,
  };
}

function iconicClass(suffix) {
  if (suffix.startsWith('IL') || suffix.startsWith('I_')) return 'legend';
  if (suffix.startsWith('ISCR') || suffix.startsWith('I3')) return 'secret';
  if (suffix.startsWith('IO') || suffix.startsWith('I2')) return 'other';
  return '';
}

function prefer(current, next) {
  if (!current) return next;
  const nextListed = next.price != null;
  const currentListed = current.price != null;
  if (nextListed && !currentListed) return next;
  return current;
}

export function indexFetchPrintings(rows) {
  const beta = new Map();
  const retail = new Map();
  const betaIconic = new Map();
  const retailIconic = new Map();
  const bstamp = new Map();
  const brawl = new Map();
  const brawlChamp = new Map();
  const prstamp = new Map();
  const ks = new Map();

  for (const row of rows || []) {
    const printing = parsePrinting(row);
    if (!printing) continue;
    const { set, number, suffix, name } = printing;
    if (set === 'wncb' && BETA_BASE.has(suffix)) beta.set(number, prefer(beta.get(number), printing));
    else if (set === 'wncb' && BETA_ICONIC.has(suffix)) {
      betaIconic.set(number, prefer(betaIconic.get(number), printing));
    } else if (set === 'wncb' && suffix.endsWith('_b_foil')) {
      bstamp.set(number, prefer(bstamp.get(number), printing));
    } else if (set === 'wncr' && BETA_BASE.has(suffix)) {
      retail.set(number, prefer(retail.get(number), printing));
    } else if (set === 'wncr' && RETAIL_ICONIC.has(suffix)) {
      const key = normName(name.replace(/\((?:ileg(?:end)?|io|isecret|i)\)/gi, ''));
      retailIconic.set(key, prefer(retailIconic.get(key), printing));
    } else if (set === 'NCB01') {
      const key = normName(name);
      const champ = suffix.endsWith('BC_foil') || /\(brawl champ\)/i.test(name);
      const bucket = champ ? brawlChamp : brawl;
      const current = bucket.get(key);
      const standard = suffix === 'N_standard_foil';
      if (!current || (standard && current.suffix !== 'N_standard_foil') || (current.price == null && printing.price != null && (standard || current.suffix !== 'N_standard_foil'))) {
        bucket.set(key, printing);
      }
    } else if (set === 'PRR') {
      prstamp.set(normName(name), prefer(prstamp.get(normName(name)), printing));
    } else if (set === 's1p' && KS_NUMBERS.has(number)) {
      ks.set(number, prefer(ks.get(number), printing));
    }
  }

  return { beta, retail, betaIconic, retailIconic, bstamp, brawl, brawlChamp, prstamp, ks };
}

export function fetchOfferFor(card, edition, printings) {
  if (!card || !printings?.length) return null;
  const index = indexFetchPrintings(printings);
  const number = padNumber(card.number || card.id);
  const name = normName(card.name);
  let printing = null;
  if (edition === 'beta') printing = index.beta.get(number);
  else if (edition === 'retail') printing = index.retail.get(number);
  else if (edition === 'retail_iconic') printing = index.retailIconic.get(name);
  else if (edition === 'beta_iconic') {
    const retailIconic = index.retailIconic.get(name);
    printing = retailIconic ? index.betaIconic.get(retailIconic.number) : null;
    if (!printing && retailIconic) {
      const kind = iconicClass(retailIconic.suffix);
      printing =
        [...index.betaIconic.values()].find(
          (row) =>
            iconicClass(row.suffix) === kind &&
            (name === normName(row.name) || name.startsWith(`${normName(row.name)} `)),
        ) || null;
    }
  }
  else if (edition === 'bstamp') printing = index.bstamp.get(number);
  else if (edition === 'brawl') printing = index.brawl.get(name);
  else if (edition === 'brawl_champ') printing = index.brawlChamp.get(name);
  else if (edition === 'prstamp') printing = index.prstamp.get(name);
  else if (edition === 'ks_promo') printing = index.ks.get(number);
  if (!printing) return null;
  return {
    price: printing.price,
    currency: printing.currency || 'AUD',
    available: printing.price != null,
    condition: printing.condition,
    url: printing.urlName ? `${CARD_PAGE}/${printing.urlName}` : FETCH_SHOP.url,
  };
}

export function readFetchCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!raw?.printings?.length || !raw.updatedAt) return null;
    if (Date.now() - new Date(raw.updatedAt).getTime() > CACHE_MS) return null;
    return raw;
  } catch {
    return null;
  }
}

export async function loadFetchCatalog() {
  const printings = [];
  for (let page = 0; page < 12; page += 1) {
    const url = `${API}?pageSize=${PAGE_SIZE}&pageOffset=${page}&gameIds=cyber&countryCode=AU&currencyCode=AUD`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (res.status === 429) {
      throw new Error('Fetch is rate limiting. Try again in a minute.');
    }
    if (!res.ok) throw new Error(`Fetch returned ${res.status}`);
    const data = await res.json();
    const content = data.searchResults?.content || [];
    printings.push(
      ...content.map((row) => ({
        id: row.id,
        cardName: row.cardName,
        urlName: row.urlName,
        bestListingPrice: row.bestListingPrice,
        bestListingCurrency: row.bestListingCurrency,
        bestListingCondition: row.bestListingCondition,
      })),
    );
    if (data.searchResults?.last || content.length < PAGE_SIZE) break;
  }
  const payload = { updatedAt: new Date().toISOString(), printings };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    /* quota */
  }
  return payload;
}
