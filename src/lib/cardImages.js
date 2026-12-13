import { asset } from './assets.js';

let map = null;
let loadPromise = null;

/** Bump when card-images.json mapping changes so Pages/CDN clients refetch. */
const CARD_IMAGES_VERSION = '2026-12-13-brawl-champ';

export async function loadCardImages() {
  if (map) return map;
  if (!loadPromise) {
    const url = `${asset('data/card-images.json')}?v=${encodeURIComponent(CARD_IMAGES_VERSION)}`;
    loadPromise = fetch(url, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load card images');
        return r.json();
      })
      .then((data) => {
        map = data;
        return map;
      });
  }
  return loadPromise;
}

function resolveImageUrl(url) {
  if (!url) return url;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  return asset(url);
}

function resolveEntry(entry) {
  if (!entry) return null;
  return {
    ...entry,
    url: resolveImageUrl(entry.url),
    urlHi: resolveImageUrl(entry.urlHi || entry.url),
  };
}

/**
 * Prefer Iconic art when requested and we have that printing.
 * `source: 'retail'` selects the retail base printing when mapped.
 * Retail Iconic falls back to Beta Iconic.
 */
export function imageForCard(
  cardId,
  { iconic = false, iconicSource = 'beta', source = 'beta', champ = false } = {},
) {
  const entry = map?.[cardId];
  if (!entry) return null;
  if (champ) return resolveEntry(entry.champ) || null;
  if (iconic) {
    const iconicEntry =
      iconicSource === 'retail' ? entry.retailIconic || entry.iconic : entry.iconic;
    return resolveEntry(iconicEntry) || null;
  }
  if (source === 'retail' && entry.retail) return resolveEntry(entry.retail);
  return resolveEntry(entry.base) || null;
}

/** Beta base, retail base, and both Iconic printings when present. */
export function imagesForCard(cardId, { iconicSource = 'beta' } = {}) {
  const entry = map?.[cardId];
  if (!entry) {
    return { base: null, retail: null, iconic: null, betaIconic: null, retailIconic: null, champ: null };
  }
  const betaIconic = resolveEntry(entry.iconic) || null;
  const retailIconic = resolveEntry(entry.retailIconic) || null;
  const iconicEntry = iconicSource === 'retail' ? retailIconic || betaIconic : betaIconic;
  return {
    base: resolveEntry(entry.base) || null,
    retail: resolveEntry(entry.retail) || null,
    iconic: iconicEntry,
    betaIconic,
    retailIconic,
    champ: resolveEntry(entry.champ) || null,
  };
}
