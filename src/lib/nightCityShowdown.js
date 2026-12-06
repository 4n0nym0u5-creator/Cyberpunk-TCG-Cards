/**
 * Night City Showdown Season 1 — five event prize printings.
 * Catalog ids use NIGHTCITYSHOWDOWN-S1-##; set_code NCS.
 * Ownership uses β / R (each prize is its own card, not Brawl stamp lanes).
 */

export const NCS_SET_CODE = 'NCS';

/** Stable collector order (S1-01 … S1-05). */
export const NCS_CARD_IDS = [
  'NIGHTCITYSHOWDOWN-S1-01', // Sandevistan · participation
  'NIGHTCITYSHOWDOWN-S1-02', // Adam Smasher: Metal Over Meat · Top 8
  'NIGHTCITYSHOWDOWN-S1-03', // Sandevistan (Top 4)
  'NIGHTCITYSHOWDOWN-S1-04', // Adam Smasher: Metal Over Meat (Showdown Champ)
  'NIGHTCITYSHOWDOWN-S1-05', // Sandevistan (Judge)
];

export function isNcsCard(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId?.id;
  return Boolean(id && String(id).startsWith('NIGHTCITYSHOWDOWN'));
}

export function listNcsCards(cards) {
  const byId = new Map(cards.map((c) => [c.id, c]));
  return NCS_CARD_IDS.map((id) => byId.get(id)).filter(Boolean);
}

export function ncsProgress(cards, ownership, getOwn, ownsCard) {
  const list = listNcsCards(cards);
  let owned = 0;
  for (const c of list) {
    if (ownsCard(getOwn(ownership, c.id), c)) owned += 1;
  }
  return { owned, total: list.length, cards: list };
}
