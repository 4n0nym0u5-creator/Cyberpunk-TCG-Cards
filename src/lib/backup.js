import { getOwn } from '../stats.js';

export const BACKUP_FORMAT = 'night-city-binder-backup';
export const BACKUP_VERSION = 1;

const LANES = [
  'beta_copies',
  'prerelease_copies',
  'retail_copies',
  'brawl_copies',
  'beta_iconic_copies',
  'retail_iconic_copies',
  'bstamp_copies',
  'prstamp_copies',
  'brawl_champ_copies',
  'brawl_judge_copies',
];

export function ownershipHasData(own) {
  if (!own) return false;
  if (own.price_override_usd != null && own.price_override_usd !== '') return true;
  return LANES.some((key) => (own[key] || 0) > 0) || (own.copies || 0) > 0;
}

export function buildCollectionBackup({ ownership, settings }) {
  const rows = {};
  for (const [cardId, own] of Object.entries(ownership || {})) {
    if (ownershipHasData(own)) rows[cardId] = own;
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: settings || null,
    ownership: rows,
  };
}

function rowsForAccount(rows, userId) {
  const ids = [...new Set(rows.map((row) => row.user_id).filter(Boolean))];
  if (ids.length <= 1) return rows;
  if (userId && ids.includes(userId)) return rows.filter((row) => row.user_id === userId);
  const counts = new Map();
  for (const row of rows) counts.set(row.user_id, (counts.get(row.user_id) || 0) + 1);
  const primary = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return rows.filter((row) => row.user_id === primary);
}

function mapRows(rows, userId) {
  const chosen = rowsForAccount(rows, userId);
  const raw = {};
  for (const row of chosen) {
    const cardId = row.card_id || row.cardId || row.id;
    if (!cardId) continue;
    raw[cardId] = row;
  }
  const ownership = {};
  for (const cardId of Object.keys(raw)) ownership[cardId] = getOwn(raw, cardId);
  return ownership;
}

/**
 * Accepts the site backup file, or an ownership.json array from a database snapshot.
 * @returns {{ settings: object|null, ownership: Record<string, object> }}
 */
export function parseCollectionBackup(text, { userId = null } = {}) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not JSON.');
  }

  if (Array.isArray(data)) {
    if (data.length && data[0].card_id == null && data[0].cardId == null) {
      throw new Error('That file is not a collection backup.');
    }
    return { settings: null, ownership: mapRows(data, userId) };
  }

  if (!data || typeof data !== 'object') {
    throw new Error('That file is not a collection backup.');
  }

  if (data.format === BACKUP_FORMAT && data.ownership && !Array.isArray(data.ownership)) {
    const raw = {};
    for (const [cardId, own] of Object.entries(data.ownership)) raw[cardId] = own;
    const ownership = {};
    for (const cardId of Object.keys(raw)) ownership[cardId] = getOwn(raw, cardId);
    return { settings: data.settings || null, ownership };
  }

  if (Array.isArray(data.ownership)) {
    return { settings: data.settings || null, ownership: mapRows(data.ownership, userId) };
  }

  throw new Error('That file is not a collection backup.');
}

/** Cards to write: backup rows that exist in the catalog, plus clears for owned cards the file omits. */
export function planRestore(parsed, { cards, ownership }) {
  const known = new Set((cards || []).map((card) => card.id));
  const writes = {};
  let skipped = 0;
  for (const [cardId, own] of Object.entries(parsed.ownership || {})) {
    if (!known.has(cardId)) {
      skipped += 1;
      continue;
    }
    writes[cardId] = own;
  }
  for (const [cardId, own] of Object.entries(ownership || {})) {
    if (writes[cardId] || !known.has(cardId) || !ownershipHasData(own)) continue;
    writes[cardId] = getOwn({}, cardId);
  }
  return { writes, skipped, kept: Object.keys(parsed.ownership || {}).length - skipped };
}
