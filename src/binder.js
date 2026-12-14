import { getOwn, ownedBaseCount, slotLabel } from './stats.js';
import { imageForCard } from './lib/cardImages.js';
import { promoGroup } from './lib/promos.js';
import { STREET_TAIL, streetTailEntry } from './lib/streetTail.js';
import { listNcbCards } from './lib/nightCityBrawl.js';

/** Copies of each Street card, in order from the front of the binder. */
export const STREET_COPIES = 6;
/** Pockets on one Street page (3×3). */
export const STREET_PAGE_POCKETS = 9;

/** Street: third-party 3×3 · 864 pockets · 48 double-sided sheets */
export const STREET_SHEETS = 48;
/** Vault: 9-pocket toploader binder · 360 pockets · 40 pages. */
export const VAULT_PAGE_POCKETS = 9;
export const VAULT_PAGES = 40;
/** Sequential binder pages (each physical sheet face = one page). */
export const STREET_PAGES = STREET_SHEETS * 2;

/** @deprecated use STREET_SHEETS */
export const BINDER_SHEETS = STREET_SHEETS;

/** 1-based page → physical sheet + face (odd = Front, even = Back). */
export function pageToSheetFace(page) {
  const p = Math.max(1, Number(page) || 1);
  return {
    sheet: Math.floor((p - 1) / 2) + 1,
    face: p % 2 === 1 ? 'F' : 'B',
  };
}

/** Physical sheet + face → 1-based sequential page. */
export function sheetFaceToPage(sheet, face) {
  const s = Math.max(1, Number(sheet) || 1);
  return (s - 1) * 2 + (face === 'B' ? 2 : 1);
}

export function listMs01Legends(cards) {
  return cards
    .filter((c) => c.set_code === 'MS01' && c.type === 'Legend')
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** MS01 Units / Gear / Programs for Street (showcase Units live in Vault). */
export function listStreetCards(cards) {
  return cards.filter((c) => c.set_code === 'MS01' && c.type !== 'Legend');
}

/** Street binder order: MS01 colour-tree, starting at 6th Street Recruits. */
export function listStreetBinderCards(cards) {
  return listStreetCards(cards).sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * Where one Street copy sits on the 3×3 page.
 * Copies fill top-to-bottom, then the next column to the right.
 * @param {number} globalIndex 0-based index in that column-major order
 */
function streetGridSlot(globalIndex) {
  const global = Math.max(0, globalIndex);
  const page = Math.floor(global / STREET_PAGE_POCKETS) + 1;
  const offset = global % STREET_PAGE_POCKETS;
  const col = Math.floor(offset / 3);
  const row = offset % 3;
  return {
    page,
    row: row + 1,
    col: col + 1,
    pocket: row * 3 + col + 1,
  };
}

/**
 * 1-based Street page + pocket (1–9) where this card's first copy sits.
 * Six copies run top-to-bottom, then left-to-right, then onto the next page.
 */
export function streetPageForCard(cards, cardId) {
  const slots = listStreetSlots(cards);
  const ei = slots.findIndex((slot) => slot.card?.id === cardId);
  if (ei < 0) return { page: 1, pocket: 1 };
  const slot = streetGridSlot(ei);
  return { page: slot.page, pocket: slot.pocket };
}

/** Last Street page that still has a card (rest = spare overflow). */
export function streetLastFilledPage(cards) {
  const slots = listStreetSlots(cards);
  let last = -1;
  slots.forEach((slot, index) => {
    if (slot.card) last = index;
  });
  if (last < 0) return 1;
  return Math.max(1, Math.ceil((last + 1) / STREET_PAGE_POCKETS));
}

/**
 * Column-major Street slots. MS01 cards take six pockets (two full columns).
 * The starter tail uses the owned stack size and pads to the next column
 * so a short stack does not pull the following card up into the same column.
 */
function listStreetSlots(cards) {
  const slots = [];
  const pushRun = (card, copies) => {
    const padded = Math.ceil(copies / 3) * 3;
    for (let i = 0; i < padded; i += 1) {
      slots.push(
        i < copies
          ? { card, copyNeed: i + 1, copyTotal: copies }
          : { card: null, copyNeed: null, copyTotal: null },
      );
    }
  };
  for (const card of listStreetBinderCards(cards)) pushRun(card, STREET_COPIES);
  const byId = new Map(cards.map((card) => [card.id, card]));
  for (const tail of STREET_TAIL) {
    const card = byId.get(tail.id);
    if (card) pushRun(card, tail.copies);
  }
  return slots;
}

/** Showcase Legends packed into Vault after MS01 Legends + street Iconics. */
export function listVaultExtras(cards) {
  return cards
    .filter((c) => c.set_code === 'showcase' && c.type === 'Legend')
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** Showcase Units / promos + Night City Brawl + Showdown — Vault tail after street stamp playsets. */
export function listVaultShowcaseStreet(cards) {
  return cards
    .filter(
      (c) =>
        (c.set_code === 'showcase' ||
          c.set_code === 'NCB' ||
          c.set_code === 'NCS') &&
        c.type !== 'Legend' &&
        !streetTailEntry(c),
    )
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** Street cards with Beta Event B stamps (Mantis Blades) — Vault B playset after Saburo. */
export function listVaultStreetBstamps(cards) {
  return cards
    .filter((c) => c.set_code === 'MS01' && c.type !== 'Legend' && c.has_bstamp)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** Street cards with Pre-release WTNC W stamps (Gorilla Arms) — Vault W playset after Mantis B. */
export function listVaultStreetPrstamps(cards) {
  return cards
    .filter((c) => c.set_code === 'MS01' && c.type !== 'Legend' && c.has_prstamp)
    .sort((a, b) => a.sort_order - b.sort_order);
}

function emptyVaultSlot() {
  return { card: null, kind: 'spare', copyNeed: null, copyTotal: null };
}

function padVaultSection(slots) {
  while (slots.length % VAULT_PAGE_POCKETS !== 0) slots.push(emptyVaultSlot());
}

function pushVaultCopies(slots, card, copies, kind) {
  for (let n = 1; n <= copies; n += 1) {
    slots.push({ card, kind, copyNeed: n, copyTotal: copies });
  }
}

function ownedStampCopies(ownership, card, kind) {
  if (!ownership) return 0;
  const o = getOwn(ownership, card.id);
  return kind === 'bstamp' ? o.bstamp_copies || 0 : o.prstamp_copies || 0;
}

/**
 * One pocket per stamped legend, then only the extra copies actually owned,
 * then the street stamp (Mantis B or Gorilla W) as a single pocket.
 */
function pushVaultStampGroup(slots, legends, streetCards, kind, ownership) {
  const pushOne = (card, copyNeed) => {
    slots.push({ card, kind, copyNeed, copyTotal: 1 });
  };
  for (const legend of legends) pushOne(legend, 1);
  for (const legend of legends) {
    const owned = ownedStampCopies(ownership, legend, kind);
    for (let n = 2; n <= owned; n += 1) pushOne(legend, n);
  }
  for (const card of streetCards) pushOne(card, 1);
}

/** Base pocket, then Iconic A beside it when the card has one. */
function pushVaultPrinting(slots, card) {
  slots.push({ card, kind: 'extra', copyNeed: 1, copyTotal: 1 });
  if (card.has_iconic) {
    slots.push({ card, kind: 'iconic', copyNeed: null, copyTotal: null });
  }
}

/** MS01 cards with an Iconic alt, in collector order. Beta and retail each get a section. */
function listVaultIconics(cards) {
  return cards
    .filter((card) => card.set_code === 'MS01' && card.has_iconic)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

/**
 * 9-pocket Vault, left to right, top to bottom. Each group starts a fresh page.
 * Kickstarter / Set 1, Beta Legend playsets, B stamped Legends, WTNC stamped Legends,
 * starter exclusive Legends, beta box toppers, retail box toppers, Beta Iconics,
 * Retail Iconics, Night City Brawl Season 1, Brawl Champ, Showdown Season 1, then Judge Promos.
 * B and WTNC legends are one of each, then owned duplicates, then Mantis B or Gorilla W.
 * Dexter, Flathead, Minotaur, and Goro Losing His Way stay in the Street tail.
 */
export function listVaultSlots(cards, ownership = null) {
  const slots = [];
  const section = (push) => {
    padVaultSection(slots);
    const before = slots.length;
    push();
    if (slots.length === before) return;
    padVaultSection(slots);
  };

  const promos = cards
    .filter(
      (card) =>
        (card.set_code === 'showcase' || card.set_code === 'NCB' || card.set_code === 'NCS') &&
        !streetTailEntry(card),
    )
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const judges = promos.filter((card) => card.id.startsWith('JUDGEPROMO'));
  const grouped = (group) =>
    promos.filter((card) => !card.id.startsWith('JUDGEPROMO') && promoGroup(card) === group);

  section(() => {
    for (const card of grouped('ks')) pushVaultPrinting(slots, card);
  });
  section(() => {
    for (const legend of listMs01Legends(cards)) pushVaultCopies(slots, legend, 3, 'copy');
  });
  section(() => {
    pushVaultStampGroup(
      slots,
      listMs01Legends(cards).filter((legend) => legend.has_bstamp),
      listVaultStreetBstamps(cards),
      'bstamp',
      ownership,
    );
  });
  section(() => {
    pushVaultStampGroup(
      slots,
      listMs01Legends(cards).filter((legend) => legend.has_prstamp),
      listVaultStreetPrstamps(cards),
      'prstamp',
      ownership,
    );
  });
  section(() => {
    for (const card of grouped('starter')) {
      if (card.type === 'Legend') pushVaultPrinting(slots, card);
    }
  });
  section(() => {
    for (const card of grouped('topper_beta')) pushVaultPrinting(slots, card);
  });
  section(() => {
    for (const card of grouped('topper_retail')) pushVaultPrinting(slots, card);
  });
  const iconics = listVaultIconics(cards);
  section(() => {
    for (const card of iconics) {
      slots.push({ card, kind: 'iconic', iconicSource: 'beta', copyNeed: null, copyTotal: null });
    }
  });
  section(() => {
    for (const card of iconics) {
      slots.push({ card, kind: 'iconic', iconicSource: 'retail', copyNeed: null, copyTotal: null });
    }
  });
  section(() => {
    for (const card of grouped('brawl')) {
      slots.push({ card, kind: 'brawl', copyNeed: 1, copyTotal: 1 });
    }
  });
  section(() => {
    for (const card of listNcbCards(cards)) {
      slots.push({ card, kind: 'brawl_champ', copyNeed: 1, copyTotal: 1 });
    }
  });
  section(() => {
    for (const card of grouped('showdown')) pushVaultPrinting(slots, card);
  });
  section(() => {
    for (const card of judges) pushVaultPrinting(slots, card);
  });
  return slots;
}

function vaultSlotLocation(index) {
  return {
    page: Math.floor(index / VAULT_PAGE_POCKETS) + 1,
    pocket: (index % VAULT_PAGE_POCKETS) + 1,
  };
}

/** Vault extras kept for older callers: promo printings plus street stamp playsets. */
export function listVaultExtraSlots(cards, ownership = null) {
  return listVaultSlots(cards, ownership).filter(
    (slot) => slot.card && slot.kind !== 'copy' && !(slot.kind === 'iconic' && slot.card.set_code === 'MS01'),
  );
}

/** MS01 Units / Gear / Programs that have an Iconic alt — Vault Iconic A pockets. */
export function listVaultStreetIconics(cards) {
  return cards
    .filter((c) => c.set_code === 'MS01' && c.type !== 'Legend' && c.has_iconic)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** How many Vault pages the MS01 Legend playset rows occupy. */
export function vaultLegendFaceCount(cards) {
  return Math.ceil((listMs01Legends(cards).length * 3) / VAULT_PAGE_POCKETS);
}

/** 1-based Vault page for a showcase / Kickstarter extra (base or Iconic A). */
export function vaultPageForExtra(cards, cardId, { iconic = false, ownership = null } = {}) {
  const slots = listVaultSlots(cards, ownership);
  const want = iconic ? 'iconic' : 'extra';
  let ei = slots.findIndex((slot) => slot.card?.id === cardId && slot.kind === want);
  if (ei < 0) ei = slots.findIndex((slot) => slot.card?.id === cardId);
  if (ei < 0) return 1;
  return vaultSlotLocation(ei).page;
}

/** 1-based Vault page for a non-Legend MS01 Iconic A. */
export function vaultPageForStreetIconic(cards, cardId, ownership = null) {
  const slots = listVaultSlots(cards, ownership);
  const ei = slots.findIndex(
    (slot) => slot.card?.id === cardId && slot.kind === 'iconic' && slot.card.set_code === 'MS01',
  );
  if (ei < 0) return 1;
  return vaultSlotLocation(ei).page;
}

/** Last 1-based Vault page that still has a card pocket (after that = spare overflow). */
export function vaultLastFilledPage(cards, ownership = null) {
  const slots = listVaultSlots(cards, ownership);
  let last = -1;
  slots.forEach((slot, index) => {
    if (slot.card) last = index;
  });
  if (last < 0) return 1;
  return Math.max(1, Math.ceil((last + 1) / VAULT_PAGE_POCKETS));
}

function pushVaultLocations(locs, cards, cardId, { legend = false, ownership = null } = {}) {
  const slots = listVaultSlots(cards, ownership);
  const rows = [];
  slots.forEach((slot, index) => {
    if (slot.card?.id === cardId) rows.push({ slot, index });
  });
  if (!rows.length) return;

  if (legend) {
    const play = rows.find((row) => row.slot.kind === 'copy');
    if (play) {
      const { page, pocket } = vaultSlotLocation(play.index);
      locs.push({
        binder: 'vault',
        page,
        pocket,
        role: 'legend',
        label: `Vault · page ${page} · pocket ${pocket} · playset 1–3`,
      });
    }
  }

  const base = rows.find((row) => row.slot.kind === 'extra');
  if (base) {
    const { page, pocket } = vaultSlotLocation(base.index);
    locs.push({
      binder: 'vault',
      page,
      pocket,
      role: 'extra',
      label: `Vault · page ${page} · pocket ${pocket} · base`,
    });
  }

  const iconics = rows.filter((row) => row.slot.kind === 'iconic');
  const sourced = iconics.filter((row) => row.slot.iconicSource);
  if (sourced.length) {
    for (const source of ['beta', 'retail']) {
      const row = sourced.find((item) => item.slot.iconicSource === source);
      if (!row) continue;
      const { page, pocket } = vaultSlotLocation(row.index);
      const title = source === 'retail' ? 'Retail Iconic AR' : 'Beta Iconic Aβ';
      locs.push({
        binder: 'vault',
        page,
        pocket,
        role: 'iconic',
        label: `Vault · page ${page} · pocket ${pocket} · ${title}`,
      });
    }
  } else if (iconics[0]) {
    const { page, pocket } = vaultSlotLocation(iconics[0].index);
    locs.push({
      binder: 'vault',
      page,
      pocket,
      role: 'iconic',
      label: `Vault · page ${page} · pocket ${pocket} · Iconic A`,
    });
  }

  const brawl = rows.find((row) => row.slot.kind === 'brawl');
  if (brawl) {
    const { page, pocket } = vaultSlotLocation(brawl.index);
    locs.push({
      binder: 'vault',
      page,
      pocket,
      role: 'brawl',
      label: `Vault · page ${page} · pocket ${pocket} · Brawl`,
    });
  }

  const champ = rows.find((row) => row.slot.kind === 'brawl_champ');
  if (champ) {
    const { page, pocket } = vaultSlotLocation(champ.index);
    locs.push({
      binder: 'vault',
      page,
      pocket,
      role: 'brawl_champ',
      label: `Vault · page ${page} · pocket ${pocket} · Brawl Champ`,
    });
  }

  for (const kind of ['bstamp', 'prstamp']) {
    const row = rows.find((item) => item.slot.kind === kind);
    if (!row) continue;
    const { page, pocket } = vaultSlotLocation(row.index);
    const title = kind === 'bstamp' ? 'Nova Rare B' : 'Nova Rare W';
    locs.push({
      binder: 'vault',
      page,
      pocket,
      role: kind,
      label: `Vault · page ${page} · pocket ${pocket} · ${title}`,
    });
  }
}

/**
 * Where a card lives in the binders (may be multiple: Street base + Vault Iconic A).
 * @returns {{ binder: 'vault'|'street', page: number, pocket: number|null, role: string, label: string }[]}
 */
export function binderLocationsForCard(cards, card, ownership = null) {
  if (!card) return [];
  const locs = [];
  const tail = streetTailEntry(card);
  if (tail) {
    const { page, pocket } = streetPageForCard(cards, card.id);
    locs.push({
      binder: 'street',
      page,
      pocket,
      role: 'street',
      label: `Street · page ${page} · pocket ${pocket} · copies 1–${tail.copies}`,
    });
    if (String(card.id).startsWith('NIGHTCITYBRAWL')) {
      pushVaultLocations(locs, cards, card.id, { ownership });
    }
    return locs;
  }

  if (
    card.set_code === 'showcase' ||
    card.set_code === 'NCB' ||
    card.set_code === 'NCS'
  ) {
    pushVaultLocations(locs, cards, card.id, { ownership });
    return locs;
  }

  if (card.set_code === 'MS01' && card.type === 'Legend') {
    pushVaultLocations(locs, cards, card.id, { legend: true, ownership });
  } else if (card.set_code === 'MS01' && card.type !== 'Legend') {
    {
      const { page, pocket } = streetPageForCard(cards, card.id);
      locs.push({
        binder: 'street',
        page,
        pocket,
        role: 'street',
        label: `Street · page ${page} · pocket ${pocket} · copies 1–${STREET_COPIES}${
          card.sheet != null && card.face ? ` · ${slotLabel(card)}` : ''
        }${card.has_bstamp || card.has_prstamp ? ' (stamped Nova Rare → Vault)' : ''}`,
      });
    }
    pushVaultLocations(locs, cards, card.id, { ownership });
  }

  return locs;
}

/** @param {number} page 1-based sequential Vault page */
export function buildVaultPage(cards, page, ownership = null) {
  const slots = listVaultSlots(cards, ownership);
  const pageStart = (Math.max(1, Number(page) || 1) - 1) * VAULT_PAGE_POCKETS;
  const pockets = [];
  for (let i = 0; i < VAULT_PAGE_POCKETS; i += 1) {
    const slot = slots[pageStart + i] || emptyVaultSlot();
    pockets.push({
      index: i + 1,
      row: Math.floor(i / 3) + 1,
      col: (i % 3) + 1,
      card: slot.card,
      kind: slot.card ? slot.kind : null,
      iconicSource: slot.iconicSource || null,
      copyNeed: slot.copyNeed,
      copyTotal: slot.copyTotal,
      streetPlayset: false,
    });
  }
  return pockets;
}

export function buildVaultFace(cards, sheet, face, ownership = null) {
  return buildVaultPage(cards, sheetFaceToPage(sheet, face), ownership);
}

/**
 * Street 3×3 — six copies of each MS01 card, in collector order from page 1.
 * Each card fills a column top-to-bottom, then the next column to the right.
 * Starts at 6th Street Recruits. Showcase Units / Iconic A / Mantis B → Vault.
 */
export function buildStreetFace(cards, sheet, face) {
  return buildStreetPage(cards, sheetFaceToPage(sheet, face));
}

/** @param {number} page 1-based sequential Street page */
export function buildStreetPage(cards, page) {
  const slots = listStreetSlots(cards);
  const pageStart = (Math.max(1, Number(page) || 1) - 1) * STREET_PAGE_POCKETS;
  const pockets = [];
  for (let i = 0; i < STREET_PAGE_POCKETS; i += 1) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const slot = slots[pageStart + col * 3 + row] || null;
    pockets.push({
      index: i + 1,
      row: row + 1,
      col: col + 1,
      card: slot?.card || null,
      kind: slot?.card ? 'copy' : null,
      copyNeed: slot?.copyNeed ?? null,
      copyTotal: slot?.copyTotal ?? null,
      streetPlayset: Boolean(slot?.card),
    });
  }
  return pockets;
}

/** @deprecated */
export function buildFaceGrid(cards, sheet, face) {
  return buildStreetFace(cards, sheet, face);
}

export function streetZoneName(sheet, face = 'F', cards = []) {
  const page = sheetFaceToPage(sheet, face);
  const onPage = [
    ...new Map(
      buildStreetPage(cards, page)
        .filter((p) => p.card)
        .map((p) => [p.card.id, p.card]),
    ).values(),
  ];
  if (!onPage.length) return 'Overflow';
  if (onPage.every((card) => streetTailEntry(card))) return 'Starter extras · end of Street';
  const types = [...new Set(onPage.map((c) => c.type))];
  const bands = [...new Set(onPage.map((c) => c.band).filter(Boolean))];
  const typeLabel =
    types.length === 1 ? `${types[0]}s` : types.map((t) => `${t}s`).join(' / ');
  const bandLabel = bands.length ? ` · ${bands.join('/')}` : '';
  return `MS01 ${typeLabel}${bandLabel} · ×${STREET_COPIES}`;
}

function vaultPocketLabel(pocket) {
  if (pocket.kind === 'copy') return 'Beta Legends';
  if (pocket.kind === 'bstamp') {
    return pocket.card.type === 'Legend' ? 'B stamped Legends' : 'Mantis Blades Nova B';
  }
  if (pocket.kind === 'prstamp') {
    return pocket.card.type === 'Legend' ? 'WTNC stamped Legends' : 'Gorilla Arms Nova W';
  }
  if (pocket.kind === 'iconic' && pocket.card.set_code === 'MS01') {
    return pocket.iconicSource === 'retail' ? 'Retail Iconics' : 'Beta Iconics';
  }
  if (pocket.kind === 'brawl_champ') return 'Night City Brawl · Champ';
  if (pocket.kind === 'brawl') return 'Night City Brawl · Season 1';
  if (pocket.card.id.startsWith('JUDGEPROMO')) return 'Judge Promos';
  const labels = {
    ks: 'Kickstarter / Set 1 promos',
    topper_beta: 'Beta box toppers',
    topper_retail: 'Retail box toppers',
    starter: 'Starter exclusive Legends',
    brawl: 'Night City Brawl · Season 1',
    showdown: 'Night City Showdown · Season 1',
  };
  return labels[promoGroup(pocket.card)] || promoGroup(pocket.card);
}

export function vaultZoneName(sheet, face = 'F', cards = [], ownership = null) {
  const page = sheetFaceToPage(sheet, face);
  const slots = buildVaultPage(cards, page, ownership).filter((pocket) => pocket.card);
  if (!slots.length) return 'Overflow';
  return [...new Set(slots.map(vaultPocketLabel))].join(' · ');
}

/**
 * @returns {{ filled: boolean, complete: boolean, showIconicArt: boolean, isBstamp: boolean }}
 */
function pocketFilled(ownership, pocket) {
  if (!pocket.card) {
    return { filled: false, complete: false, showIconicArt: false, isBstamp: false };
  }
  const o = getOwn(ownership, pocket.card.id);
  const total = ownedBaseCount(o);
  if (pocket.kind === 'iconic') {
    const n =
      pocket.iconicSource === 'retail'
        ? o.retail_iconic_copies || 0
        : pocket.iconicSource === 'beta'
          ? o.beta_iconic_copies || 0
          : o.iconic_copies || 0;
    const filled = n > 0;
    return {
      filled,
      complete: filled,
      showIconicArt: true,
      isBstamp: false,
      isPrstamp: false,
    };
  }
  if (pocket.kind === 'copy') {
    // Regular copies only. B and WTNC stamps have their own Vault groups.
    const n = o.copies || 0;
    const need = pocket.copyTotal || (pocket.streetPlayset ? STREET_COPIES : 3);
    return {
      filled: n >= pocket.copyNeed,
      complete: n >= need,
      showIconicArt: false,
      isBstamp: false,
      isPrstamp: false,
    };
  }
  if (pocket.kind === 'brawl') {
    const n = o.brawl_copies || 0;
    return {
      filled: n >= (pocket.copyNeed || 1),
      complete: n >= (pocket.copyNeed || 1),
      showIconicArt: false,
      isBstamp: false,
      isPrstamp: false,
    };
  }
  if (pocket.kind === 'brawl_champ') {
    const n = o.brawl_champ_copies || 0;
    return {
      filled: n >= (pocket.copyNeed || 1),
      complete: n >= (pocket.copyNeed || 1),
      showIconicArt: false,
      isBstamp: false,
      isPrstamp: false,
    };
  }
  if (pocket.kind === 'extra') {
    return {
      filled: total > 0,
      complete: total >= 3,
      showIconicArt: false,
      isBstamp: false,
      isPrstamp: false,
    };
  }
  if (pocket.kind === 'bstamp') {
    const need = pocket.copyNeed || 1;
    const filled = (o.bstamp_copies || 0) >= need;
    return {
      filled,
      complete: filled,
      showIconicArt: false,
      isBstamp: filled,
      isPrstamp: false,
    };
  }
  if (pocket.kind === 'prstamp') {
    const need = pocket.copyNeed || 1;
    const filled = (o.prstamp_copies || 0) >= need;
    return {
      filled,
      complete: filled,
      showIconicArt: false,
      isBstamp: false,
      isPrstamp: filled,
    };
  }
  return {
    filled: total > 0,
    complete: total >= 3,
    showIconicArt: false,
    isBstamp: false,
    isPrstamp: false,
  };
}

export function renderBinder(root, state, handlers) {
  const mode = state.binderMode === 'vault' ? 'vault' : 'street';
  const { cards, ownership } = state;
  const maxPages = mode === 'vault' ? VAULT_PAGES : STREET_PAGES;
  const page = Math.min(Math.max(1, state.binderPage || 1), maxPages);
  const { sheet, face } = pageToSheetFace(page);

  const pockets =
    mode === 'vault'
      ? buildVaultFace(cards, sheet, face, ownership)
      : buildStreetFace(cards, sheet, face);

  const gridClass = 'binder-grid binder-grid-3x3';
  const lastFilled =
    mode === 'vault' ? vaultLastFilledPage(cards, ownership) : streetLastFilledPage(cards);
  const streetMs01LastPage =
    mode === 'street'
      ? Math.max(
          1,
          Math.ceil((listStreetBinderCards(cards).length * STREET_COPIES) / STREET_PAGE_POCKETS),
        )
      : 0;
  const zone =
    mode === 'vault'
      ? vaultZoneName(sheet, face, cards, ownership)
      : streetZoneName(sheet, face, cards);
  const pageRun = pockets
    .filter((pocket) => pocket.card)
    .reduce((groups, pocket) => {
      const existing = groups.find((group) => group.id === pocket.card.id);
      if (existing) existing.count += 1;
      else {
        groups.push({
          id: pocket.card.id,
          number: pocket.card.number,
          count: 1,
        });
      }
      return groups;
    }, []);
  const pageRunLabel = (
    pageRun.every((group) => group.count === 1)
      ? pageRun.map((group) => group.number)
      : pageRun.map((group) => `${group.number} ×${group.count}`)
  ).join(' · ');
  const eyebrow =
    mode === 'vault'
      ? `Vault · 3×3 toploader · ${VAULT_PAGES * VAULT_PAGE_POCKETS} pockets · ${VAULT_PAGES} pages · cards through p${lastFilled}`
      : `Street · 3×3 · 864 pockets · ${STREET_PAGES} pages · cards through p${lastFilled}`;

  root.innerHTML = `
    <section class="panel binder-panel">
      <header class="panel-head">
        <div class="binder-heading">
          <p class="eyebrow">${eyebrow}</p>
          <h2>Page ${page}${pageRunLabel ? ` · ${escapeHtml(pageRunLabel)}` : ''}</h2>
          <p class="muted">${escapeHtml(zone)}${
            page > lastFilled
              ? ` · spare overflow (last cards on page ${lastFilled})`
              : ''
          }</p>
        </div>
        <div class="binder-controls">
          <div class="seg" role="group" aria-label="Binder">
            <button type="button" class="seg-btn ${mode === 'street' ? 'on' : ''}" data-binder-mode="street">Street</button>
            <button type="button" class="seg-btn ${mode === 'vault' ? 'on' : ''}" data-binder-mode="vault">Vault</button>
          </div>
          <div class="binder-pager">
            <button type="button" class="btn ghost" data-binder="prev" ${page <= 1 ? 'disabled' : ''}>←</button>
            <label class="sheet-jump">
              <span class="sr-only">Page</span>
              <input type="number" min="1" max="${maxPages}" value="${page}" data-binder="jump" />
            </label>
            <button type="button" class="btn ghost" data-binder="next" ${page >= maxPages ? 'disabled' : ''}>→</button>
          </div>
        </div>
      </header>

      <div class="binder-page" data-page="${page}" data-mode="${mode}">
        <div class="${gridClass}">
          ${pockets
            .map((p) => {
              if (!p.card) {
                return `<div class="pocket empty" title="Spare pocket"><span class="pocket-idx">${p.index}</span><span class="pocket-spare">spare</span></div>`;
              }
              const { filled, complete, showIconicArt, isBstamp, isPrstamp } =
                pocketFilled(ownership, p);
              const wantIconic = p.kind === 'iconic' || showIconicArt;
              const wantChamp = p.kind === 'brawl_champ';
              const art = wantChamp
                ? imageForCard(p.card.id, { champ: true })
                : imageForCard(p.card.id, {
                    iconic: wantIconic,
                    iconicSource: p.iconicSource === 'retail' ? 'retail' : 'beta',
                  }) || (wantIconic ? null : imageForCard(p.card.id, { iconic: false }));
              const artUrl = art?.url || '';
              const isStampPocket =
                isBstamp ||
                isPrstamp ||
                p.kind === 'bstamp' ||
                p.kind === 'prstamp';
              const stampSuffix = isBstamp ? 'B' : isPrstamp ? 'W' : '';
              const roleLabel =
                p.kind === 'iconic'
                  ? p.iconicSource === 'retail'
                    ? 'AR'
                    : p.iconicSource === 'beta'
                      ? 'Aβ'
                      : 'A'
                  : p.kind === 'copy'
                    ? `${p.copyNeed}/${p.streetPlayset ? p.copyTotal || STREET_COPIES : 3}${stampSuffix}`
                    : p.kind === 'bstamp'
                      ? p.copyNeed > 1
                        ? `Nova B ${p.copyNeed}`
                        : 'Nova B'
                      : p.kind === 'prstamp'
                        ? p.copyNeed > 1
                          ? `Nova W ${p.copyNeed}`
                          : 'Nova W'
                        : p.kind === 'brawl_champ'
                          ? 'CHAMP'
                          : p.kind === 'brawl'
                            ? 'BRAWL'
                            : p.kind === 'extra'
                              ? 'base'
                              : slotLabel(p.card);
              const stampTitle = isBstamp
                ? ' · Nova Rare B stamp'
                : isPrstamp
                  ? ' · Nova Rare WTNC W stamp'
                  : p.kind === 'bstamp'
                    ? ' · Nova Rare B stamp pocket'
                    : p.kind === 'prstamp'
                      ? ' · Nova Rare WTNC W stamp pocket'
                      : '';
              const stampClass = isBstamp || p.kind === 'bstamp'
                ? 'is-bstamp has-bstamp-flag'
                : isPrstamp || p.kind === 'prstamp'
                  ? 'is-prstamp has-prstamp-flag'
                  : '';
              const rarityLabel = isStampPocket ? 'Nova Rare' : p.card.rarity;
              return `
                <button type="button" class="pocket ${filled ? 'owned' : 'missing'} ${complete ? 'complete' : ''} ${p.kind === 'iconic' && filled ? 'has-iconic' : ''} ${stampClass} ${artUrl ? 'has-art' : ''}"
                  data-card-id="${p.card.id}" data-art="${wantChamp ? 'champ' : wantIconic ? 'iconic' : 'base'}" data-iconic-source="${p.iconicSource === 'retail' ? 'retail' : 'beta'}" data-champ="${wantChamp ? '1' : '0'}" title="${escapeHtml(p.card.name)} (${escapeHtml(roleLabel)}${stampTitle})">
                  ${
                    artUrl
                      ? `<img class="pocket-art" src="${artUrl}" alt="${escapeHtml(p.card.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
                      : `<span class="pocket-art-fallback" aria-hidden="true">${escapeHtml(p.card.name.slice(0, 1))}</span>`
                  }
                  ${
                    (p.kind === 'bstamp' || p.kind === 'prstamp') && p.copyNeed > 1
                      ? `<span class="pocket-copy">${p.copyNeed}</span>`
                      : p.copyTotal > 1
                        ? `<span class="pocket-copy">${p.copyNeed}/${p.copyTotal}</span>`
                      : ''
                  }
                  <span class="pocket-overlay">
                    <span class="pocket-idx">${p.index} · ${roleLabel}</span>
                    <span class="pocket-num">${escapeHtml(p.card.number)}</span>
                    <span class="pocket-name">${escapeHtml(p.card.name)}</span>
                    <span class="pocket-meta">${escapeHtml(rarityLabel)}${art?.tcgNumber ? ` · ${escapeHtml(art.tcgNumber)}` : ''}</span>
                  </span>
                </button>`;
            })
            .join('')}
        </div>
      </div>

      <p class="hint">${
        mode === 'vault'
          ? `Vault: Kickstarter / Set 1, Beta Legend playsets, B stamped Legends, WTNC stamped Legends, starter exclusive Legends, beta then retail box toppers, Beta Iconics, Retail Iconics, Night City Brawl Season 1, Brawl Champ, then Showdown Season 1, through page ${lastFilled}. Each group starts a fresh page. Dexter, Flathead, Minotaur, and Goro Losing His Way stay in Street. Pages ${lastFilled + 1}–${VAULT_PAGES} are spare.`
          : `Street: six of each MS01 Unit / Gear / Program, top to bottom then left to right, through page ${streetMs01LastPage}. Then Dexter ×3, Flathead ×3, Minotaur ×2, and Goro Takemura Losing His Way ×2 (B017). Stamped Nova Rares, Iconic alts, and the other promos live in Vault.`
      }</p>    </section>
  `;

  root.querySelectorAll('[data-binder-mode]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.setMode(btn.dataset.binderMode));
  });
  root.querySelector('[data-binder="prev"]')?.addEventListener('click', () =>
    handlers.setPage(Math.max(1, page - 1)),
  );
  root.querySelector('[data-binder="next"]')?.addEventListener('click', () =>
    handlers.setPage(Math.min(maxPages, page + 1)),
  );
  root.querySelector('[data-binder="jump"]')?.addEventListener('change', (e) => {
    const n = Math.min(maxPages, Math.max(1, Number(e.target.value) || 1));
    handlers.setPage(n);
  });
  root.querySelectorAll('.pocket[data-card-id]').forEach((el) => {
    el.addEventListener('click', () =>
      handlers.openCard(el.dataset.cardId, {
        preferIconic: el.dataset.art === 'iconic',
        iconicSource: el.dataset.iconicSource === 'retail' ? 'retail' : 'beta',
        champ: el.dataset.champ === '1',
      }),
    );
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
