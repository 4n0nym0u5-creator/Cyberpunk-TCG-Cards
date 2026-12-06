/**
 * Showcase extras gallery — KS Lucy & Rebecca, Beta/Retail box-topper Nova Rares,
 * starter-deck exclusives, Night City Brawl Season 1, and Night City Showdown
 * Season 1. Not MS01 (Legends live under Legends / Vault).
 * JUDGEPROMOS-001..003 stay in the catalog / Vault but are omitted here.
 */

import { ownsCard } from '../stats.js';
import {
  isNcbCard,
  listNcbCards,
  ownedBrawlLaneCount,
} from './nightCityBrawl.js';
import { isNcsCard, listNcsCards } from './nightCityShowdown.js';

/** @typedef {'ks' | 'topper_beta' | 'topper_retail' | 'starter' | 'brawl' | 'showdown'} PromoGroup */

export const PROMO_GROUP_LABELS = {
  ks: 'Kickstarter / Set 1 promos',
  topper_beta: 'Beta box toppers',
  topper_retail: 'Retail box toppers',
  starter: 'Starter exclusives',
  brawl: 'Night City Brawl · Season 1',
  showdown: 'Night City Showdown · Season 1',
};

export const PROMO_GROUP_ORDER = [
  'ks',
  'topper_beta',
  'topper_retail',
  'starter',
  'brawl',
  'showdown',
];

function isJudgePromoId(id) {
  return String(id || '').startsWith('JUDGEPROMO');
}

export function isPromoCard(cardOrId) {
  if (typeof cardOrId === 'string') {
    if (isJudgePromoId(cardOrId)) return false;
    return (
      cardOrId.startsWith('N001') ||
      cardOrId.startsWith('PRM') ||
      cardOrId.startsWith('BOXTOPPERS') ||
      cardOrId.startsWith('SD0') ||
      cardOrId.startsWith('NIGHTCITYBRAWL') ||
      cardOrId.startsWith('NIGHTCITYSHOWDOWN')
    );
  }
  if (isJudgePromoId(cardOrId?.id)) return false;
  return (
    cardOrId?.set_code === 'showcase' ||
    cardOrId?.set_code === 'NCB' ||
    cardOrId?.set_code === 'NCS'
  );
}

/** @returns {PromoGroup} */
export function promoGroup(card) {
  const id = card?.id || '';
  if (isNcsCard(card) || card?.set_code === 'NCS') return 'showdown';
  if (isNcbCard(card) || card?.set_code === 'NCB') return 'brawl';
  if (id.startsWith('BOXTOPPERS-BETA')) return 'topper_beta';
  if (id.startsWith('BOXTOPPERS-RETAIL')) return 'topper_retail';
  if (id.startsWith('SD0')) return 'starter';
  return 'ks';
}

/** Showcase exclusives for Promos (no NCB / NCS / Judge Promos set). */
export function listShowcasePromoCards(cards) {
  return cards
    .filter((c) => c.set_code === 'showcase' && !isJudgePromoId(c.id))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

/** Full Promos gallery pool: showcase + Night City Brawl + Showdown. */
export function listPromoCards(cards) {
  return [
    ...listShowcasePromoCards(cards),
    ...listNcbCards(cards),
    ...listNcsCards(cards),
  ];
}

/** Brawl uses BRAWL/CHAMP/JUDGE lanes; showcase + Showdown use β/R (+ Iconic). */
export function promoOwned(own, card) {
  if (promoGroup(card) === 'brawl') return ownedBrawlLaneCount(own) > 0;
  return ownsCard(own, card);
}

export function promoProgress(cards, ownership, getOwn) {
  const list = listPromoCards(cards);
  let owned = 0;
  for (const c of list) {
    if (promoOwned(getOwn(ownership, c.id), c)) owned += 1;
  }
  return { owned, total: list.length, cards: list };
}
