import './styles.css';
import { supabase, isConfigured, getAuthRedirectUrl } from './lib/supabase.js';
import { asset } from './lib/assets.js';
import {
  loadCatalog,
  loadOwnership,
  loadPrices,
  loadSettings,
  saveSettings,
  upsertOwnership,
  schemaReady,
  schemaError,
} from './lib/ownership.js';
import {
  buildCollectionBackup,
  ownershipHasData,
  parseCollectionBackup,
  planRestore,
} from './lib/backup.js';
import {
  computeProgress,
  computeCollectionCount,
  computeBandProgress,
  computePrintLaneProgress,
  BAND_ORDER,
  computeVaultProgress,
  computeValue,
  computeWanted,
  editionGaps,
  cardHome,
  formatMoney,
  DISPLAY_CURRENCIES,
  normalizeDisplayCurrency,
  getOwn,
  ownedBaseCount,
  ownsCard,
  deckCompletion,
  ownedIconicCount,
  formatOwnShort,
  formatOwnOwnedCell,
  listIconicCards,
  listArtists,
  cardsByArtist,
  nextEmptySlot,
  slotLabel,
  MAX_COPIES,
  BINDER_PLAYSET,
  clampCopies,
  COPY_SOURCES,
  COPY_SOURCE_LABELS,
  COPY_SOURCE_TITLES,
  COPY_SOURCE_HINTS,
  copySourcesForCard,
  preferredCopySourceForCard,
  ICONIC_SOURCES,
  ICONIC_SOURCE_LABELS,
  ICONIC_SOURCE_TITLES,
  ICONIC_SOURCE_HINTS,
  WANTED_EDITIONS,
  WANTED_EDITION_LABELS,
  WANTED_EDITION_TITLES,
  normalizeCopySource,
  normalizeIconicSource,
  sourceCopiesKey,
  iconicSourceCopiesKey,
  withSourceDelta,
  withIconicSourceDelta,
  withIconicSourceCount,
  withRegularTotal,
} from './stats.js';
import {
  SELLER_META,
  loadSellerStock,
  refreshSellerStock,
  indexOffers,
  joinWantedWithOffers,
  formatListingPrice,
  offersFor,
} from './lib/sellerStock.js';
import {
  renderBinder,
  STREET_PAGES,
  VAULT_PAGES,
  listMs01Legends,
  streetPageForCard,
  vaultPageForExtra,
  binderLocationsForCard,
} from './binder.js';
import { loadCardImages, imageForCard, imagesForCard } from './lib/cardImages.js';
import {
  loadArtistProfiles,
  artistOutboundLinks,
  hasCuratedProfile,
} from './lib/artistProfiles.js';
import { loadUsdToAud, FALLBACK_USD_AUD } from './lib/fx.js';
import {
  FETCH_SHOP,
  fetchConditionLabel,
  fetchOfferFor,
  loadFetchCatalog,
  readFetchCache,
} from './lib/fetchTcg.js';
import {
  STARTER_DECKS,
  resolveStarterCards,
  starterCardIds,
} from './lib/starterDecks.js';
import {
  META_DECKS,
  COMMUNITY_DECKS,
  META_SNAPSHOT,
  resolveMetaDecks,
  metaEntryGroups,
  cardBand,
} from './lib/metaDecks.js';
import { GALLERY_RANKING_NOTE } from './lib/deckInsights.js';
import {
  BETA_BOX_LEGEND_IDS,
  BETA_BOX_PROMO_IDS,
  BOX_TOPPER_IDS,
  BOX_TOPPER_BETA_IDS,
  BOX_TOPPER_RETAIL_IDS,
  resolveCardIds,
} from './lib/betaBox.js';
import {
  NCB_SET_CODE,
  ncbProgress,
  hasBrawlChamp,
  hasBrawlJudge,
} from './lib/nightCityBrawl.js';
import { NCS_SET_CODE, listNcsCards } from './lib/nightCityShowdown.js';
import {
  promoProgress,
  promoOwned,
  promoGroup,
  listShowcasePromoCards,
  PROMO_GROUP_LABELS,
  PROMO_GROUP_ORDER,
} from './lib/promos.js';
import {
  loadCardTags,
  applyCardTags,
  cardTags,
  cardHasTag,
  cardMatchesQuery,
  tagsInEntries,
} from './lib/cardTags.js';

const app = document.querySelector('#app');

const state = {
  session: null,
  user: null,
  cards: [],
  ownership: {},
  prices: {},
  pricesUpdatedAt: null,
  fx: { rate: FALLBACK_USD_AUD, date: null, fallback: true },
  settings: {
    completion_mode: 'ms01',
    value_count_copies: true,
    default_copy_source: 'beta',
    display_currency: 'USD',
  },
  view: 'dashboard',
  filter: {
    q: '',
    tag: '', // exact classification tag (MERC, ARASAKA, …)
    type: 'all',
    set: 'MS01',
    missing: false,
    underPlayset: false,
    underSix: false,
  },
  iconicFilter: 'all', // all | owned | missing
  iconicSource: 'all', // all | beta | retail
  legendFilter: 'all', // all | owned | missing
  legendBand: 'all', // all | red | yellow | green | blue
  promoFilter: 'all', // all | owned | missing
  promoGroup: 'all', // all | ks | topper_beta | topper_retail | starter | brawl | showdown
  deckCardQ: '',
  deckTag: '', // exact classification tag filter when set
  opsReveal: null, // dash keys | band id — see OPS_DASH_KEYS
  opsArtist: null, // selected illustrator when opsReveal === 'artists'
  opsArtistQ: '',
  opsPrintMode: 'base', // base | playset | iconic
  opsPrintSlice: null, // { lane, band, status } | { kind, band }
  binderMode: 'street',
  binderPage: 1,
  modalCardId: null,
  modalPreferIconic: false,
  modalIconicSource: 'beta',
  modalPrintSource: 'beta', // beta | retail — base printing shown in the detail popup
  modalShowChamp: false,
  artLightboxOpen: false,
  artLightboxDetail: false,
  busy: false,
  sellerStock: {
    updatedAt: null,
    source: null,
    sellers: SELLER_META,
    listings: [],
    from: 'empty',
  },
  fetchMarket: (() => {
    const cached = readFetchCache();
    return cached
      ? { ...cached, status: 'ready', error: null }
      : { updatedAt: null, printings: [], status: 'idle', error: null };
  })(),
  wantedFilter: {
    q: '',
    edition: 'all', // all | beta | retail | beta_iconic | retail_iconic
    inStockOnly: false,
    underPlayset: false,
    underSix: false,
    seller: 'all',
  },
  /** When set, Wanted only shows these catalog ids (deck gap deep-link). */
  wantedFocusIds: null,
  wantedFocusLabel: null,
  selectedDeckId: null,
  stockRefreshing: false,
};

function openCardModal(cardId, { preferIconic = false, iconicSource = 'beta', champ = false } = {}) {
  state.modalCardId = cardId;
  state.modalPreferIconic = Boolean(preferIconic);
  state.modalShowChamp = Boolean(champ);
  state.modalIconicSource = iconicSource === 'retail' ? 'retail' : 'beta';
  state.modalPrintSource = iconicSource === 'retail' ? 'retail' : 'beta';
  state.artLightboxOpen = false;
  state.artLightboxDetail = false;
  renderModal();
}

function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ========== Auth ========== */

/** True while the user must set a new password after a recovery email link. */
let pendingPasswordRecovery = false;
/** Aborts prior modal keydown listeners when re-rendering the detail dialog. */
let modalKeyAbort = null;

function authBlurb(mode) {
  if (mode === 'forgot') {
    return 'Enter your Netrunner ID. We will send a reset link to that inbox.';
  }
  if (mode === 'reset') {
    return 'Choose a new access code. After you save it, you are jacked back in.';
  }
  return 'Fill your 3×3 binder. Track MS01 completion, Iconic alts, and live USD value — synced across every device you jack into.';
}

function renderAuth(message = '', isError = false, mode = 'signin') {
  const configured = isConfigured;
  const isSignUp = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isReset = mode === 'reset';
  const showPassword = !isForgot;
  const submitLabel = isReset
    ? 'Save new access code'
    : isForgot
      ? 'Send reset link'
      : isSignUp
        ? 'Create account'
        : 'Jack in';

  app.innerHTML = `
    <div class="auth-screen">
      <div class="auth-bg" aria-hidden="true">
        <img src="${asset('brand/wall-smasher.webp')}" alt="" class="auth-bg-img" />
        <div class="auth-bg-fade"></div>
      </div>
      <div class="auth-card">
        <img class="auth-logo" src="${asset('brand/logo-yellow.webp')}" alt="Cyberpunk TCG" width="320" height="80" />
        <img class="auth-set-logo" src="${asset('brand/logo-wtnc.webp')}" alt="Welcome to Night City" width="280" height="60" />
        <h1>Night City <span class="glitch">Binder</span></h1>
        <p>${authBlurb(mode)}</p>
        ${
          configured
            ? `
          <form class="auth-form" id="auth-form">
            ${
              isReset
                ? ''
                : `<label>
              Netrunner ID (email)
              <input type="email" name="email" required placeholder="you@night.city" autocomplete="username" />
            </label>`
            }
            ${
              showPassword
                ? `<label>
              ${isReset ? 'New access code' : 'Access code (password)'}
              <input type="password" name="password" required minlength="6" placeholder="••••••••" autocomplete="${
                isSignUp || isReset ? 'new-password' : 'current-password'
              }" />
            </label>`
                : ''
            }
            ${
              isReset
                ? `<label>
              Confirm access code
              <input type="password" name="password_confirm" required minlength="6" placeholder="••••••••" autocomplete="new-password" />
            </label>`
                : ''
            }
            <button class="btn primary" type="submit">${submitLabel}</button>
            ${
              mode === 'signin'
                ? `<button class="btn ghost" type="button" id="auth-forgot">Forgot access code?</button>`
                : ''
            }
            ${
              isReset
                ? ''
                : `<button class="btn ghost" type="button" id="auth-mode-toggle">
              ${
                isForgot
                  ? 'Back to sign in'
                  : isSignUp
                    ? 'Already have an account? Sign in'
                    : 'New here? Create an account'
              }
            </button>`
            }
            <div class="auth-status ${isError ? 'error' : ''}" id="auth-status">${escapeHtml(message)}</div>
          </form>`
            : `
          <button class="btn primary" type="button" id="demo-enter">Enter Night City</button>
          <p class="demo-note">Supabase not linked yet — demo runs local-only.
            Copy <code>.env.example</code> → <code>.env</code>, run migration + seed, reload for cross-device sync.</p>
          <div class="auth-status ${isError ? 'error' : ''}">${escapeHtml(message)}</div>`
        }
      </div>
    </div>
  `;

  if (configured) {
    document.querySelector('#auth-forgot')?.addEventListener('click', () => {
      renderAuth('', false, 'forgot');
    });
    document.querySelector('#auth-mode-toggle')?.addEventListener('click', () => {
      if (isForgot || isSignUp) renderAuth('', false, 'signin');
      else renderAuth('', false, 'signup');
    });
    document.querySelector('#auth-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const passwordConfirm = String(fd.get('password_confirm') || '');
      const status = document.querySelector('#auth-status');
      status.classList.remove('error');

      if (isForgot) {
        status.textContent = 'Sending reset link…';
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: getAuthRedirectUrl(),
        });
        if (error) {
          status.textContent = error.message;
          status.classList.add('error');
          return;
        }
        status.textContent =
          'If that inbox has an account, a reset link is on the way. Open it on this device, then set a new access code.';
        return;
      }

      if (isReset) {
        if (password !== passwordConfirm) {
          status.textContent = 'Access codes do not match.';
          status.classList.add('error');
          return;
        }
        status.textContent = 'Saving new access code…';
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          status.textContent = error.message;
          status.classList.add('error');
          return;
        }
        pendingPasswordRecovery = false;
        if (!state.cards.length) await bootApp();
        return;
      }

      status.textContent = isSignUp ? 'Creating account…' : 'Jacking in…';

      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: getAuthRedirectUrl() },
        });
        if (error) {
          status.textContent = error.message;
          status.classList.add('error');
          return;
        }
        if (data.session) {
          // Email confirmations disabled — session ready
          return;
        }
        status.textContent =
          'Account created. Check your email to confirm, then Jack in. If the link 404s, fix Supabase Site URL (see SETUP.md).';
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        status.textContent = error.message;
        status.classList.add('error');
      }
    });
  } else {
    document.querySelector('#demo-enter')?.addEventListener('click', () => {
      localStorage.setItem('ncb-demo', '1');
      state.user = { id: 'demo-local', email: 'demo@local' };
      bootApp();
    });
  }
}

/** Format a USD market amount using the user's display currency. */
function money(usdAmount) {
  return formatMoney(
    usdAmount,
    state.settings.display_currency,
    state.fx?.rate || FALLBACK_USD_AUD,
  );
}

async function setDisplayCurrency(code) {
  const display_currency = normalizeDisplayCurrency(code);
  state.settings = await saveSettings(state.user?.id, {
    ...state.settings,
    display_currency,
  });
  if (display_currency === 'AUD' && state.fx?.fallback) {
    state.fx = await loadUsdToAud();
  }
  renderView();
}

/* ========== Data boot ========== */

async function bootApp() {
  app.innerHTML = `<div class="loading">Jacking in // NC</div>`;
  try {
    const [cards, ownership, pricePack, settings, sellerStock, tagPack] = await Promise.all([
      loadCatalog(),
      loadOwnership(state.user?.id),
      loadPrices(),
      loadSettings(state.user?.id),
      loadSellerStock(),
      loadCardTags(),
      loadCardImages(),
      loadArtistProfiles(),
    ]);
    applyCardTags(cards, tagPack.tags);
    state.cards = cards;
    state.ownership = ownership;
    state.prices = pricePack.map;
    state.pricesUpdatedAt = pricePack.updatedAt;
    state.settings = settings;
    state.sellerStock = sellerStock;
    state.fx = await loadUsdToAud();

    // Seed demo prices from rarity if empty
    if (!Object.keys(state.prices).length) {
      const base = {
        Common: 0.12,
        Uncommon: 0.2,
        Rare: 0.45,
        Epic: 4.5,
        Secret: 22,
        Promo: 8,
        Nova: 80,
      };
      const mult = { Common: 3, Uncommon: 4, Rare: 8, Epic: 12, Secret: 35, Promo: 5, Nova: 10 };
      for (const c of cards) {
        const b = base[c.rarity] ?? 0.25;
        state.prices[c.id] = { base: b };
        if (c.has_iconic) state.prices[c.id].iconic = b * (mult[c.rarity] ?? 10);
      }
      state.pricesUpdatedAt = 'estimate (refresh via npm run prices)';
    }

    renderShell();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<div class="loading">Failed to load: ${escapeHtml(err.message)}</div>`;
  }
}

/* ========== Shell ========== */

function renderShell() {
  if (state.view === 'brawl') {
    state.view = 'promos';
    state.promoGroup = 'brawl';
  }
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar no-print">
        <div class="brand">
          <a class="brand-lockup" href="#" data-view-home="dashboard" title="Night City Binder">
            <img class="brand-logo" src="${asset('brand/logo-yellow.webp')}" alt="Cyberpunk TCG" width="160" height="40" />
          </a>
          <div class="brand-text">
            <div class="logo-row">
              <strong>Night City Binder</strong>
              <span class="badge">MS01</span>
            </div>
            <span>Welcome to Night City · Beta</span>
          </div>
        </div>
        <nav class="nav" id="nav">
          <button type="button" data-view="dashboard">Ops</button>
          <button type="button" data-view="checklist">Checklist</button>
          <button type="button" data-view="decks">Decks</button>
          <button type="button" data-view="legends">Legends</button>
          <button type="button" data-view="promos">Promos</button>
          <button type="button" data-view="wanted">Wanted</button>
          <button type="button" data-view="binder">Binders</button>
          <button type="button" data-view="iconics">Iconics</button>
          <button type="button" data-view="value">Eddies</button>
        </nav>
        <div class="user-chip">
          ${
            isConfigured
              ? `<button type="button" class="btn ghost" id="sign-out">Jack out</button>`
              : `<span class="badge" style="background:var(--cp-danger);color:#fff">DEMO</span>`
          }
        </div>
      </header>
      ${
        !schemaReady
          ? `<div class="schema-banner no-print">
              <strong>Database tables missing.</strong>
              Sign-in worked, but Supabase has no <code>cards</code> / <code>ownership</code> tables yet — sync is off until you run the setup SQL.
              <a href="https://supabase.com/dashboard/project/orrxumsntcbuqjzldmos/sql/new" target="_blank" rel="noopener">Open SQL editor</a>
              → paste <code>supabase/setup-all.sql</code> from the repo → Run.
              ${schemaError ? `<span class="schema-err">${escapeHtml(schemaError)}</span>` : ''}
            </div>`
          : ''
      }
      <main class="main" id="view"></main>
      <footer class="app-foot no-print">
        <span>Fan collection tool · Art &amp; logos © CD PROJEKT / R. Talsorian / Cyberpunk TCG</span>
      </footer>
    </div>
    <div id="modal-root"></div>
  `;

  document.querySelector('[data-view-home]')?.addEventListener('click', (e) => {
    e.preventDefault();
    state.view = 'dashboard';
    renderShell();
  });

  document.querySelectorAll('#nav [data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.view;
      if (next === 'decks' && state.view === 'decks') {
        state.selectedDeckId = null;
      }
      state.view = next;
      renderShell();
    });
    if (btn.dataset.view === state.view) btn.classList.add('active');
  });

  document.querySelector('#sign-out')?.addEventListener('click', async () => {
    await supabase.auth.signOut();
    state.user = null;
    state.session = null;
    renderAuth();
  });

  renderView();
}

function renderView() {
  const root = document.querySelector('#view');
  if (!root) return;
  if (state.view === 'dashboard') renderDashboard(root);
  else if (state.view === 'checklist') renderChecklist(root);
  else if (state.view === 'decks') renderDecks(root);
  else if (state.view === 'legends') renderLegends(root);
  else if (state.view === 'promos') renderPromos(root);
  else if (state.view === 'wanted') renderWanted(root);
  else if (state.view === 'binder') renderBinderView(root);
  else if (state.view === 'iconics') renderIconics(root);
  else if (state.view === 'value') renderValue(root);
  renderModal();
}

/* ========== Ownership mutations ========== */

async function patchOwnership(cardId, patch) {
  const prev = getOwn(state.ownership, cardId);
  const next = { ...prev, ...patch };
  state.ownership = { ...state.ownership, [cardId]: next };
  renderView();
  try {
    await upsertOwnership(state.user?.id, cardId, next);
  } catch (err) {
    toast(err.message);
  }
}

async function setSourceCopiesDelta(cardId, source, delta) {
  const prev = getOwn(state.ownership, cardId);
  const next = withSourceDelta(prev, source, delta);
  await patchOwnership(cardId, next);
}

async function setBstampCopies(cardId, n) {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card?.has_bstamp) return;
  await patchOwnership(cardId, { bstamp_copies: clampCopies(n) });
}

async function setPrstampCopies(cardId, n) {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card?.has_prstamp) return;
  await patchOwnership(cardId, { prstamp_copies: clampCopies(n) });
}

async function setBrawlChampCopies(cardId, n) {
  const card = state.cards.find((c) => c.id === cardId);
  if (!hasBrawlChamp(card)) return;
  await patchOwnership(cardId, { brawl_champ_copies: clampCopies(n) });
}

async function setBrawlJudgeCopies(cardId, n) {
  const card = state.cards.find((c) => c.id === cardId);
  if (!hasBrawlJudge(card)) return;
  await patchOwnership(cardId, { brawl_judge_copies: clampCopies(n) });
}

async function setIconicSourceCopiesDelta(cardId, source, delta) {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card?.has_iconic) return;
  const prev = getOwn(state.ownership, cardId);
  const next = withIconicSourceDelta(prev, source, delta);
  await patchOwnership(cardId, next);
}

async function setIconicSourceCopies(cardId, source, n) {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card?.has_iconic) return;
  const prev = getOwn(state.ownership, cardId);
  const next = withIconicSourceCount(prev, source, n);
  await patchOwnership(cardId, next);
}

/**
 * Set combined binder fill (regular + stamps). Increases/decreases regular first
 * via default_copy_source; further decreases come from B / W / CHAMP / JUDGE.
 */
async function setCombinedCopies(cardId, targetRaw) {
  const card = state.cards.find((c) => c.id === cardId);
  const prev = getOwn(state.ownership, cardId);
  const target = clampCopies(targetRaw);
  const cur = ownedBaseCount(prev);
  if (target === cur) return;

  const preferred = preferredCopySourceForCard(
    card,
    state.settings.default_copy_source,
  );
  let next = { ...prev };
  let bstamp_copies = prev.bstamp_copies;
  let prstamp_copies = prev.prstamp_copies;
  let brawl_champ_copies = prev.brawl_champ_copies || 0;
  let brawl_judge_copies = prev.brawl_judge_copies || 0;

  if (target > cur) {
    next = withRegularTotal(prev, prev.copies + (target - cur), preferred);
  } else {
    let drop = cur - target;
    const fromRegular = Math.min(prev.copies, drop);
    next = withRegularTotal(prev, prev.copies - fromRegular, preferred);
    drop -= fromRegular;
    if (drop > 0 && card?.has_bstamp) {
      const fromB = Math.min(bstamp_copies, drop);
      bstamp_copies = Math.max(0, bstamp_copies - fromB);
      drop -= fromB;
    }
    if (drop > 0 && card?.has_prstamp) {
      const fromW = Math.min(prstamp_copies, drop);
      prstamp_copies = Math.max(0, prstamp_copies - fromW);
      drop -= fromW;
    }
    if (drop > 0 && hasBrawlChamp(card)) {
      const fromChamp = Math.min(brawl_champ_copies, drop);
      brawl_champ_copies = Math.max(0, brawl_champ_copies - fromChamp);
      drop -= fromChamp;
    }
    if (drop > 0 && hasBrawlJudge(card)) {
      brawl_judge_copies = Math.max(0, brawl_judge_copies - drop);
    }
  }
  await patchOwnership(cardId, {
    ...next,
    bstamp_copies: card?.has_bstamp ? bstamp_copies : 0,
    prstamp_copies: card?.has_prstamp ? prstamp_copies : 0,
    brawl_champ_copies: hasBrawlChamp(card) ? brawl_champ_copies : 0,
    brawl_judge_copies: hasBrawlJudge(card) ? brawl_judge_copies : 0,
  });
}

/** Binder 1–3 (combined) + β/R or BRAWL source steppers + B + W + Iconic A. */
function htmlCopyControls(card, ownership, { prefix = 'copy' } = {}) {
  const o = getOwn(ownership, card.id);
  const combined = ownedBaseCount(o);
  const preferred = preferredCopySourceForCard(
    card,
    state.settings.default_copy_source,
  );
  const playset = Array.from({ length: BINDER_PLAYSET }, (_, i) => i + 1)
    .map(
      (n) =>
        `<button type="button" class="copy-btn ${combined >= n ? 'on' : ''}" data-${prefix}="${n}" title="Set binder playset to ${n} (regular + B + W · adds/removes ${COPY_SOURCE_TITLES[preferred]})">${n}</button>`,
    )
    .join('');
  const canB = Boolean(card.has_bstamp);
  const canW = Boolean(card.has_prstamp);
  const canChamp = hasBrawlChamp(card);
  const canJudge = hasBrawlJudge(card);
  const aDisabled = !card.has_iconic;
  const atCap = o.copies >= MAX_COPIES;
  const iconicAtCap = ownedIconicCount(o) >= MAX_COPIES;
  const bHint =
    'Beta Event Nova Rare B-stamp — stamped promo printing (not the normal Common/Rare). Mantis Blades B lives in Vault; Legend B fills Vault playset after regulars.';
  const wHint =
    'Pre-release WTNC 2026 Nova Rare W-stamp — stamped promo printing (not the normal Common). Same idea as Mantis B. Gorilla Arms W lives in Vault after Mantis B; Legend W fills Vault playset after regulars/B. Use β/PR/R for normal copies.';
  const champHint =
    'BRAWL CHAMP — Night City Brawl Champion pack stamp (same 18-card pool). Separate from participation BRAWL copies.';
  const judgeHint =
    'BRAWL JUDGE — Judge pack stamp. Fixed promo: Maman Brigitte: Spirit of Death only.';
  const sourceSteppers = copySourcesForCard(card)
    .map((src) => {
      const key = sourceCopiesKey(src);
      const count = o[key] || 0;
      const label = COPY_SOURCE_LABELS[src];
      const title = COPY_SOURCE_TITLES[src];
      const hint = `${COPY_SOURCE_HINTS[src]} Owned: ${count}. Cap ${MAX_COPIES} across β+R+BRAWL.`;
      return `
      <div class="copy-stepper source-stepper source-${src}" title="${hint}">
        <span class="copy-stepper-label" title="${hint}">${label}</span>
        <button type="button" class="copy-step" data-${prefix}-source="${src}" data-${prefix}-source-delta="-1" ${count <= 0 ? 'disabled' : ''} title="${hint}" aria-label="Fewer ${title} copies">−</button>
        <span class="copy-count" title="${hint}">${count}</span>
        <button type="button" class="copy-step" data-${prefix}-source="${src}" data-${prefix}-source-delta="1" ${atCap ? 'disabled' : ''} title="${hint}" aria-label="More ${title} copies">+</button>
      </div>`;
    })
    .join('');
  const iconicSteppers = ICONIC_SOURCES.map((src) => {
    const key = iconicSourceCopiesKey(src);
    const count = o[key] || 0;
    const label = ICONIC_SOURCE_LABELS[src];
    const title = ICONIC_SOURCE_TITLES[src];
    const hint = `${ICONIC_SOURCE_HINTS[src]} Owned: ${count}. Cap ${MAX_COPIES} across Aβ+AR.`;
    return `
      <div class="copy-stepper iconic-stepper source-iconic-${src}" title="${hint}">
        <span class="copy-stepper-label" title="${hint}">${label}</span>
        <button type="button" class="copy-step" data-${prefix}-iconic-source="${src}" data-${prefix}-iconic-source-delta="-1" ${aDisabled || count <= 0 ? 'disabled' : ''} title="${hint}" aria-label="Fewer ${title} copies">−</button>
        <span class="copy-count" title="${hint}">${count}</span>
        <button type="button" class="copy-step" data-${prefix}-iconic-source="${src}" data-${prefix}-iconic-source-delta="1" ${aDisabled || iconicAtCap ? 'disabled' : ''} title="${hint}" aria-label="More ${title} copies">+</button>
      </div>`;
  }).join('');
  const bStepper = canB
    ? `<div class="copy-stepper bstamp-stepper" title="${bHint}">
        <span class="copy-stepper-label" title="${bHint}">B</span>
        <button type="button" class="copy-step" data-${prefix}-bstamp-delta="-1" ${o.bstamp_copies <= 0 ? 'disabled' : ''} title="${bHint}" aria-label="Fewer B-stamp copies">−</button>
        <span class="copy-count" title="${bHint}">${o.bstamp_copies}</span>
        <button type="button" class="copy-step" data-${prefix}-bstamp-delta="1" ${o.bstamp_copies >= MAX_COPIES ? 'disabled' : ''} title="${bHint}" aria-label="More B-stamp copies">+</button>
      </div>`
    : '';
  const wStepper = canW
    ? `<div class="copy-stepper prstamp-stepper" title="${wHint}">
        <span class="copy-stepper-label" title="${wHint}">W</span>
        <button type="button" class="copy-step" data-${prefix}-prstamp-delta="-1" ${(o.prstamp_copies || 0) <= 0 ? 'disabled' : ''} title="${wHint}" aria-label="Fewer WTNC W-stamp copies">−</button>
        <span class="copy-count" title="${wHint}">${o.prstamp_copies || 0}</span>
        <button type="button" class="copy-step" data-${prefix}-prstamp-delta="1" ${(o.prstamp_copies || 0) >= MAX_COPIES ? 'disabled' : ''} title="${wHint}" aria-label="More WTNC W-stamp copies">+</button>
      </div>`
    : '';
  const champStepper = canChamp
    ? `<div class="copy-stepper brawl-champ-stepper" title="${champHint}">
        <span class="copy-stepper-label" title="${champHint}">CHAMP</span>
        <button type="button" class="copy-step" data-${prefix}-brawl-champ-delta="-1" ${(o.brawl_champ_copies || 0) <= 0 ? 'disabled' : ''} title="${champHint}" aria-label="Fewer BRAWL CHAMP copies">−</button>
        <span class="copy-count" title="${champHint}">${o.brawl_champ_copies || 0}</span>
        <button type="button" class="copy-step" data-${prefix}-brawl-champ-delta="1" ${(o.brawl_champ_copies || 0) >= MAX_COPIES ? 'disabled' : ''} title="${champHint}" aria-label="More BRAWL CHAMP copies">+</button>
      </div>`
    : '';
  const judgeStepper = canJudge
    ? `<div class="copy-stepper brawl-judge-stepper" title="${judgeHint}">
        <span class="copy-stepper-label" title="${judgeHint}">JUDGE</span>
        <button type="button" class="copy-step" data-${prefix}-brawl-judge-delta="-1" ${(o.brawl_judge_copies || 0) <= 0 ? 'disabled' : ''} title="${judgeHint}" aria-label="Fewer BRAWL JUDGE copies">−</button>
        <span class="copy-count" title="${judgeHint}">${o.brawl_judge_copies || 0}</span>
        <button type="button" class="copy-step" data-${prefix}-brawl-judge-delta="1" ${(o.brawl_judge_copies || 0) >= MAX_COPIES ? 'disabled' : ''} title="${judgeHint}" aria-label="More BRAWL JUDGE copies">+</button>
      </div>`
    : '';
  return `
    <div class="copy-toggles">
      ${playset}
      ${sourceSteppers}
      ${bStepper}
      ${wStepper}
      ${champStepper}
      ${judgeStepper}
      ${iconicSteppers}
    </div>
  `;
}

function bindCopyControls(root, { prefix = 'copy', onChanged } = {}) {
  // Only playset 1/2/3 buttons — not data-${prefix}-* steppers.
  root.querySelectorAll(`.copy-btn[data-${prefix}]`).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.closest('[data-id]')?.dataset.id || state.modalCardId;
      if (!id) return;
      const n = Number(btn.getAttribute(`data-${prefix}`) || btn.dataset[prefix]);
      const cur = ownedBaseCount(getOwn(state.ownership, id));
      setCombinedCopies(id, cur === n ? n - 1 : n);
      onChanged?.();
    });
  });
  root.querySelectorAll(`[data-${prefix}-source-delta]`).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.closest('[data-id]')?.dataset.id || state.modalCardId;
      if (!id) return;
      const source =
        btn.getAttribute(`data-${prefix}-source`) ||
        btn.dataset[`${prefix}Source`];
      const delta = Number(
        btn.getAttribute(`data-${prefix}-source-delta`) ||
          btn.dataset[`${prefix}SourceDelta`],
      );
      setSourceCopiesDelta(id, source, delta);
      onChanged?.();
    });
  });
  root.querySelectorAll(`[data-${prefix}-bstamp-delta]`).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.closest('[data-id]')?.dataset.id || state.modalCardId;
      if (!id) return;
      const delta = Number(
        btn.getAttribute(`data-${prefix}-bstamp-delta`) ||
          btn.dataset[`${prefix}BstampDelta`],
      );
      const cur = getOwn(state.ownership, id).bstamp_copies;
      setBstampCopies(id, cur + delta);
      onChanged?.();
    });
  });
  root.querySelectorAll(`[data-${prefix}-prstamp-delta]`).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.closest('[data-id]')?.dataset.id || state.modalCardId;
      if (!id) return;
      const delta = Number(
        btn.getAttribute(`data-${prefix}-prstamp-delta`) ||
          btn.dataset[`${prefix}PrstampDelta`],
      );
      if (!Number.isFinite(delta) || delta === 0) return;
      const cur = getOwn(state.ownership, id).prstamp_copies || 0;
      setPrstampCopies(id, cur + delta);
      onChanged?.();
    });
  });
  root.querySelectorAll(`[data-${prefix}-brawl-champ-delta]`).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.closest('[data-id]')?.dataset.id || state.modalCardId;
      if (!id) return;
      const delta = Number(
        btn.getAttribute(`data-${prefix}-brawl-champ-delta`) ||
          btn.dataset[`${prefix}BrawlChampDelta`],
      );
      if (!Number.isFinite(delta) || delta === 0) return;
      const cur = getOwn(state.ownership, id).brawl_champ_copies || 0;
      setBrawlChampCopies(id, cur + delta);
      onChanged?.();
    });
  });
  root.querySelectorAll(`[data-${prefix}-brawl-judge-delta]`).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.closest('[data-id]')?.dataset.id || state.modalCardId;
      if (!id) return;
      const delta = Number(
        btn.getAttribute(`data-${prefix}-brawl-judge-delta`) ||
          btn.dataset[`${prefix}BrawlJudgeDelta`],
      );
      if (!Number.isFinite(delta) || delta === 0) return;
      const cur = getOwn(state.ownership, id).brawl_judge_copies || 0;
      setBrawlJudgeCopies(id, cur + delta);
      onChanged?.();
    });
  });
  root.querySelectorAll(`[data-${prefix}-iconic-source-delta]`).forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.closest('[data-id]')?.dataset.id || state.modalCardId;
      if (!id) return;
      const source =
        btn.getAttribute(`data-${prefix}-iconic-source`) ||
        btn.dataset[`${prefix}IconicSource`];
      const delta = Number(
        btn.getAttribute(`data-${prefix}-iconic-source-delta`) ||
          btn.dataset[`${prefix}IconicSourceDelta`],
      );
      setIconicSourceCopiesDelta(id, source, delta);
      onChanged?.();
    });
  });
}

/** Quick toggle Aβ or AR 0↔1. Detail modal for multi-copy. */
async function toggleIconic(cardId, source = 'beta') {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card?.has_iconic) return;
  const src = normalizeIconicSource(source);
  const prev = getOwn(state.ownership, cardId);
  const key = iconicSourceCopiesKey(src);
  const cur = prev[key] || 0;
  await setIconicSourceCopies(cardId, src, cur > 0 ? 0 : 1);
}
async function setOverride(cardId, value) {
  const prev = getOwn(state.ownership, cardId);
  const next = {
    ...prev,
    price_override_usd: value === '' || value == null ? null : Number(value),
  };
  state.ownership = { ...state.ownership, [cardId]: next };
  try {
    await upsertOwnership(state.user?.id, cardId, next);
    toast('Price override saved');
  } catch (err) {
    toast(err.message);
  }
  renderView();
}

/* ========== Dashboard ========== */

const OPS_DASH_KEYS = new Set([
  'ms01',
  'iconics',
  'iconics_beta',
  'iconics_retail',
  'value',
  'vault',
  'legends',
  'promos',
  'bstamps',
  'wstamps',
  'playsets',
  'starters',
  'betabox',
  'boxtoppers',
  'brawl',
  'artists',
]);
const OPS_BAND_KEYS = new Set(['red', 'yellow', 'green', 'blue']);

function ownedCountForIds(ids) {
  const byId = new Map(state.cards.map((c) => [c.id, c]));
  let owned = 0;
  let total = 0;
  for (const id of ids) {
    const c = byId.get(id);
    if (!c) continue;
    total += 1;
    if (ownsCard(getOwn(state.ownership, id), c)) owned += 1;
  }
  return { owned, total };
}

function starterDeckProgress() {
  return ownedCountForIds(starterCardIds());
}

function betaBoxProgress() {
  return ownedCountForIds([...BETA_BOX_LEGEND_IDS, ...BETA_BOX_PROMO_IDS]);
}

function boxTopperProgress() {
  return ownedCountForIds(BOX_TOPPER_IDS);
}

function brawlOpsProgress() {
  return ncbProgress(state.cards, state.ownership, getOwn);
}

function legendsOpsProgress() {
  const cards = listMs01Legends(state.cards);
  let owned = 0;
  for (const c of cards) {
    if (ownsCard(getOwn(state.ownership, c.id), c)) owned += 1;
  }
  return { owned, total: cards.length, cards };
}

function promosOpsProgress() {
  return promoProgress(state.cards, state.ownership, getOwn);
}

function iconicLaneOpsProgress(source) {
  const cards = listIconicCards(state.cards);
  const key = source === 'retail' ? 'retail_iconic_copies' : 'beta_iconic_copies';
  let owned = 0;
  for (const c of cards) {
    if ((getOwn(state.ownership, c.id)[key] || 0) > 0) owned += 1;
  }
  return { owned, total: cards.length, cards };
}

function stampOpsProgress(lane) {
  const key = lane === 'bstamp' ? 'bstamp_copies' : 'prstamp_copies';
  const flag = lane === 'bstamp' ? 'has_bstamp' : 'has_prstamp';
  const cards = state.cards
    .filter((c) => c.set_code === 'MS01' && c[flag])
    .sort((a, b) => a.sort_order - b.sort_order);
  let owned = 0;
  for (const c of cards) {
    if ((getOwn(state.ownership, c.id)[key] || 0) > 0) owned += 1;
  }
  return { owned, total: cards.length, cards };
}

function playsetOpsProgress() {
  const cards = state.cards
    .filter((c) => c.set_code === 'MS01')
    .sort((a, b) => a.sort_order - b.sort_order);
  let owned = 0;
  for (const c of cards) {
    if (ownedBaseCount(getOwn(state.ownership, c.id)) >= BINDER_PLAYSET) owned += 1;
  }
  return { owned, total: cards.length, cards };
}

function opsRevealSpec(key) {
  if (!key) return null;
  if (key === 'artists') {
    const artists = listArtists(state.cards);
    const selected = state.opsArtist;
    if (selected) {
      const cards = cardsByArtist(state.cards, selected);
      const links = artistOutboundLinks(selected);
      return {
        eyebrow: 'Illustrators',
        title: selected,
        hint: `${cards.length} card${cards.length === 1 ? '' : 's'} · open profile · tap a card for detail`,
        preferIconic: false,
        cards,
        artistBack: true,
        artistLinks: links,
        artistName: selected,
      };
    }
    const q = (state.opsArtistQ || '').trim().toLowerCase();
    const filtered = q
      ? artists.filter((a) => a.name.toLowerCase().includes(q))
      : artists;
    return {
      eyebrow: 'Illustrators',
      title: `${artists.length} contributing artists`,
      hint: 'Search · open an artist for their cards + profile links',
      preferIconic: false,
      cards: [],
      artists: filtered,
      artistTotal: artists.length,
      artistFilter: state.opsArtistQ || '',
    };
  }
  const ms01 = state.cards
    .filter((c) => c.set_code === 'MS01')
    .sort((a, b) => a.sort_order - b.sort_order);

  if (key === 'ms01') {
    return {
      eyebrow: 'MS01 base',
      title: `${ms01.filter((c) => ownedBaseCount(getOwn(state.ownership, c.id)) > 0).length} / ${ms01.length} base cards`,
      hint: 'Tap a card for detail · mark copies & Iconic A in the modal',
      preferIconic: false,
      cards: ms01,
    };
  }
  if (key === 'iconics') {
    const cards = listIconicCards(state.cards);
    const owned = cards.filter(
      (c) => ownedIconicCount(getOwn(state.ownership, c.id)) > 0,
    ).length;
    const beta = iconicLaneOpsProgress('beta');
    const retail = iconicLaneOpsProgress('retail');
    return {
      eyebrow: 'Iconic alts',
      title: `${owned} / ${cards.length} identities`,
      hint: `Aβ ${beta.owned}/${beta.total} · AR ${retail.owned}/${retail.total} · full gallery under Iconics`,
      preferIconic: true,
      iconicSource: 'beta',
      cards,
    };
  }
  if (key === 'iconics_beta') {
    const prog = iconicLaneOpsProgress('beta');
    return {
      eyebrow: 'Beta Iconics · Aβ',
      title: `${prog.owned} / ${prog.total} Aβ`,
      hint: 'Welcome to Night City Beta Iconic A · tap Aβ or open card · full gallery under Iconics',
      preferIconic: true,
      iconicSource: 'beta',
      cards: prog.cards,
    };
  }
  if (key === 'iconics_retail') {
    const prog = iconicLaneOpsProgress('retail');
    return {
      eyebrow: 'Retail Iconics · AR',
      title: `${prog.owned} / ${prog.total} AR`,
      hint: 'Retail / kit Iconic A · tap AR or open card · full gallery under Iconics',
      preferIconic: true,
      iconicSource: 'retail',
      cards: prog.cards,
    };
  }
  if (key === 'legends') {
    const prog = legendsOpsProgress();
    return {
      eyebrow: 'MS01 Legends',
      title: `${prog.owned} / ${prog.total} Legends`,
      hint: 'Colour-tree Legends · full gallery under Legends (colour + B/W stamps)',
      preferIconic: false,
      cards: prog.cards,
    };
  }
  if (key === 'promos') {
    const prog = promosOpsProgress();
    const showcase = listShowcasePromoCards(state.cards);
    const ncb = prog.cards.filter((c) => c.set_code === 'NCB');
    const ncs = listNcsCards(state.cards);
    return {
      eyebrow: 'Promos gallery',
      title: `${prog.owned} / ${prog.total} promos`,
      hint: 'Showcase + Night City Brawl + Showdown · full gallery under Promos',
      preferIconic: false,
      cards: [],
      sections: [
        {
          title: 'Showcase exclusives',
          subtitle: `${showcase.filter((c) => promoOwned(getOwn(state.ownership, c.id), c)).length} / ${showcase.length} owned · KS / toppers / starters`,
          cards: showcase,
        },
        {
          title: 'Night City Brawl · Season 1',
          subtitle: `${ncb.filter((c) => promoOwned(getOwn(state.ownership, c.id), c)).length} / ${ncb.length} owned · BRAWL / CHAMP / JUDGE`,
          cards: ncb,
        },
        {
          title: 'Night City Showdown · Season 1',
          subtitle: `${ncs.filter((c) => promoOwned(getOwn(state.ownership, c.id), c)).length} / ${ncs.length} owned · participation / Top 8 / Top 4 / Champ / Judge`,
          cards: ncs,
        },
      ],
    };
  }
  if (key === 'bstamps') {
    const prog = stampOpsProgress('bstamp');
    return {
      eyebrow: 'Beta Event B-stamps',
      title: `${prog.owned} / ${prog.total} B-stamps`,
      hint: 'Legend B-stamps + Mantis Blades B · mark B in the card modal · also on Legends',
      preferIconic: false,
      stampLane: 'bstamp',
      cards: prog.cards,
    };
  }
  if (key === 'wstamps') {
    const prog = stampOpsProgress('prstamp');
    return {
      eyebrow: 'WTNC 2026 W-stamps',
      title: `${prog.owned} / ${prog.total} W-stamps`,
      hint: 'Legend W-stamps + Gorilla Arms W · mark W in the card modal · also on Legends',
      preferIconic: false,
      stampLane: 'prstamp',
      cards: prog.cards,
    };
  }
  if (key === 'playsets') {
    const prog = playsetOpsProgress();
    const incomplete = prog.cards.filter(
      (c) => ownedBaseCount(getOwn(state.ownership, c.id)) < BINDER_PLAYSET,
    );
    return {
      eyebrow: 'MS01 playsets',
      title: `${prog.owned} / ${prog.total} at ×${BINDER_PLAYSET}+`,
      hint: `Binder playset threshold · showing ${incomplete.length} still under ×${BINDER_PLAYSET}`,
      preferIconic: false,
      cards: incomplete.length ? incomplete : prog.cards,
    };
  }
  if (key === 'value') {
    const { lines } = computeValue(state.cards, state.ownership, state.prices, state.settings);
    return {
      eyebrow: 'Market value',
      title: `${lines.length} valued lines`,
      hint: 'Owned copies and Iconic A that contribute to eddies',
      preferIconic: false,
      cards: lines.map((l) => l.card),
      values: Object.fromEntries(lines.map((l) => [l.card.id, l.value])),
    };
  }
  if (key === 'vault') {
    const legends = ms01.filter((c) => c.type === 'Legend');
    const streetIconics = ms01.filter((c) => c.type !== 'Legend' && c.has_iconic);
    const filled = legends.filter(
      (c) => ownedBaseCount(getOwn(state.ownership, c.id)) > 0,
    ).length;
    return {
      eyebrow: 'Vault',
      title: `${filled} / ${legends.length} Legends · ${streetIconics.filter((c) => ownedIconicCount(getOwn(state.ownership, c.id)) > 0).length} / ${streetIconics.length} street A`,
      hint: 'Legends playset ×3 + A · all other MS01 Iconic alts in Vault',
      preferIconic: false,
      cards: [...legends, ...streetIconics],
    };
  }
  if (key === 'starters') {
    const decks = resolveStarterCards(state.cards);
    const prog = starterDeckProgress();
    const sections = [];
    for (const deck of decks) {
      const legends = deck.entries.filter((e) => e.role === 'legend');
      const main = deck.entries.filter((e) => e.role === 'main');
      const deckOwned = deck.entries.filter(
        (e) => ownedBaseCount(getOwn(state.ownership, e.card.id)) > 0,
      ).length;
      sections.push({
        title: `${deck.name} · Legends`,
        subtitle: `${deck.subtitle} · ${deckOwned} / ${deck.entries.length} unique owned`,
        cards: legends.map((e) => e.card),
        qtys: Object.fromEntries(legends.map((e) => [e.card.id, e.qty])),
      });
      sections.push({
        title: `${deck.name} · Main deck (40)`,
        subtitle: 'Qty is copies in the sealed starter · ownership is still your collection',
        cards: main.map((e) => e.card),
        qtys: Object.fromEntries(main.map((e) => [e.card.id, e.qty])),
      });
    }
    return {
      eyebrow: 'Kickstarter / retail starters',
      title: `${prog.owned} / ${prog.total} unique cards · ${STARTER_DECKS.length} decks`,
      hint: 'The Heist + Embracing Power · exclusives are SD01/SD02 + Minotaur (β/R starter · BRAWL if from NCB) · shared cards are MS01',
      preferIconic: false,
      cards: [],
      sections,
    };
  }
  if (key === 'betabox') {
    const legends = resolveCardIds(state.cards, BETA_BOX_LEGEND_IDS);
    const promos = resolveCardIds(state.cards, BETA_BOX_PROMO_IDS);
    const legendOwned = legends.filter(
      (c) => ownsCard(getOwn(state.ownership, c.id), c),
    ).length;
    const promoOwned = promos.filter(
      (c) => ownsCard(getOwn(state.ownership, c.id), c),
    ).length;
    const prog = betaBoxProgress();
    return {
      eyebrow: 'Kickstarter Beta Box',
      title: `${prog.owned} / ${prog.total} card identities`,
      hint: 'Guaranteed stretch-goal Legends + KS promos · each box also includes 1 random Beta booster (not listed) and a playmat',
      preferIconic: false,
      cards: [],
      sections: [
        {
          title: 'Guaranteed Legends',
          subtitle: `${legendOwned} / ${legends.length} owned · final stretch goals put every MS01 Legend in the Beta Box`,
          cards: legends,
        },
        {
          title: 'Kickstarter promos',
          subtitle: `${promoOwned} / ${promos.length} owned · David / Lucy 004a·004b / Rebecca / Minotaur (KS Wave 2 + stretch)`,
          cards: promos,
        },
      ],
    };
  }
  if (key === 'boxtoppers') {
    const beta = resolveCardIds(state.cards, BOX_TOPPER_BETA_IDS);
    const retail = resolveCardIds(state.cards, BOX_TOPPER_RETAIL_IDS);
    const prog = boxTopperProgress();
    const betaOwned = beta.filter(
      (c) => ownsCard(getOwn(state.ownership, c.id), c),
    ).length;
    const retailOwned = retail.filter(
      (c) => ownsCard(getOwn(state.ownership, c.id), c),
    ).length;
    return {
      eyebrow: 'Booster Display box toppers',
      title: `${prog.owned} / ${prog.total} Nova Rare toppers`,
      hint: 'One random Nova Rare Legend per Beta or retail Booster Display · alt art vs starter Epic · full gallery also under Promos',
      preferIconic: false,
      cards: [],
      sections: [
        {
          title: 'Beta box toppers (β001–β006)',
          subtitle: `${betaOwned} / ${beta.length} owned · KS Beta Booster Display`,
          cards: beta,
        },
        {
          title: 'Retail box toppers (001–006)',
          subtitle: `${retailOwned} / ${retail.length} owned · retail Booster Display`,
          cards: retail,
        },
      ],
    };
  }
  if (key === 'brawl') {
    const prog = brawlOpsProgress();
    const champOwned = prog.cards.filter(
      (c) => (getOwn(state.ownership, c.id).brawl_champ_copies || 0) > 0,
    ).length;
    const judgeOwned = prog.cards.filter(
      (c) => (getOwn(state.ownership, c.id).brawl_judge_copies || 0) > 0,
    ).length;
    return {
      eyebrow: 'Night City Brawl · Season 1',
      title: `${prog.owned} / ${prog.total} Nova identities`,
      hint: `BRAWL / CHAMP / JUDGE · ${champOwned} CHAMP · ${judgeOwned} JUDGE · full gallery also under Promos`,
      preferIconic: false,
      cards: [],
      sections: [
        {
          title: 'Season 1 pool (18)',
          subtitle:
            'Participation BRAWL · CHAMP stamp on all 18 · JUDGE stamp on Maman Brigitte only',
          cards: prog.cards,
        },
      ],
    };
  }
  if (OPS_BAND_KEYS.has(key)) {
    const cards = ms01.filter((c) => c.band === key);
    const label = key.charAt(0).toUpperCase() + key.slice(1);
    const owned = cards.filter(
      (c) => ownedBaseCount(getOwn(state.ownership, c.id)) > 0,
    ).length;
    return {
      eyebrow: `${label} band`,
      title: `${owned} / ${cards.length} cards`,
      hint: 'Base owned (≥1 copy) · tap card for detail',
      preferIconic: false,
      cards,
    };
  }
  return null;
}

function htmlOpsCardGrid(spec) {
  if (!spec?.cards?.length) {
    return `<p class="hint">No cards in this section.</p>`;
  }
  const qtys = spec.qtys || null;
  const iconicSource =
    spec.printLane === 'retail' || spec.iconicSource === 'retail' ? 'retail' : 'beta';
  const printLane = spec.printLane === 'retail' || spec.printLane === 'beta' ? spec.printLane : null;
  const printIconic = spec.printMode === 'iconic';
  const stampLane = spec.stampLane === 'bstamp' || spec.stampLane === 'prstamp' ? spec.stampLane : null;
  const iconicLabel = ICONIC_SOURCE_LABELS[iconicSource];
  return `
    <div class="iconic-grid ops-reveal-grid">
      ${spec.cards
        .map((c) => {
          const o = getOwn(state.ownership, c.id);
          const preferIconic = Boolean((spec.preferIconic || printIconic) && c.has_iconic);
          const stampOwned = stampLane
            ? ((stampLane === 'bstamp' ? o.bstamp_copies : o.prstamp_copies) || 0) > 0
            : false;
          const iconicOwned = preferIconic
            ? ((iconicSource === 'retail' ? o.retail_iconic_copies : o.beta_iconic_copies) || 0) > 0
            : ownedIconicCount(o) > 0;
          const laneCopies = printLane
            ? printIconic
              ? (printLane === 'retail' ? o.retail_iconic_copies : o.beta_iconic_copies) || 0
              : (printLane === 'retail' ? o.retail_copies : o.beta_copies) || 0
            : 0;
          const owned = printLane
            ? laneCopies >= (spec.printMode === 'playset' ? BINDER_PLAYSET : 1)
            : preferIconic
              ? iconicOwned
              : stampLane
                ? stampOwned
                : ownsCard(o, c);
          const art = preferIconic
            ? imageForCard(c.id, { iconic: true, iconicSource }) ||
              imageForCard(c.id, { iconic: false, source: iconicSource })
            : imageForCard(c.id, {
                iconic: false,
                source: printLane === 'retail' ? 'retail' : 'beta',
              });
          const artUrl = art?.url || '';
          const band = c.band || '';
          const valueNote =
            spec.values && spec.values[c.id] != null
              ? ` · ${money(spec.values[c.id])}`
              : '';
          const ownNote = preferIconic ? '' : ` · ${formatOwnShort(o)}`;
          const qty = qtys?.[c.id];
          const qtyNote = qty != null ? ` · ×${qty} in deck` : '';
          const stampNote = stampLane
            ? ` · ${stampLane === 'bstamp' ? 'B' : 'W'}-stamp`
            : '';
          const sub = preferIconic
            ? `${escapeHtml(c.rarity)} · ${escapeHtml(band)} · ${escapeHtml(iconicLabel)}`
            : `${escapeHtml(c.type)} · ${escapeHtml(c.rarity)}${stampNote}${ownNote === ' · —' ? '' : ownNote}${valueNote}${qtyNote}`;
          const exclusive =
            c.id.startsWith('SD0') || c.id.startsWith('NIGHTCITYBRAWL') ? 'exclusive' : '';
          return `
            <article class="iconic-tile ${owned ? 'owned' : 'missing'} band-${band} ${exclusive}" data-card-id="${c.id}">
              <button type="button" class="iconic-tile-art" data-open="${c.id}" data-iconic-source="${printLane || iconicSource}" data-prefer-iconic="${preferIconic ? '1' : '0'}" title="${escapeHtml(c.name)}">
                ${
                  artUrl
                    ? `<img src="${artUrl}" alt="${escapeHtml(c.name)}${preferIconic ? ` (${escapeHtml(iconicLabel)})` : ''}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
                    : `<span class="iconic-tile-ph">No art</span>`
                }
                ${preferIconic ? `<span class="iconic-tile-badge">${escapeHtml(iconicLabel)}</span>` : ''}
                ${qty != null ? `<span class="iconic-tile-qty" title="${qty} copies in starter">×${qty}</span>` : ''}
              </button>
              <div class="iconic-tile-meta">
                <span class="iconic-tile-num">${escapeHtml(c.number)}${c.id.startsWith('SD0') ? ' · excl' : ''}</span>
                <span class="iconic-tile-name">${escapeHtml(c.name)}</span>
                <span class="iconic-tile-sub">${sub}</span>
                ${
                  preferIconic && c.has_iconic
                    ? `<button type="button" class="iconic-btn ${iconicOwned ? 'on' : ''}" data-toggle-a="${c.id}" data-iconic-source="${iconicSource}" title="Toggle ${escapeHtml(ICONIC_SOURCE_TITLES[iconicSource])} (0↔1)"> ${escapeHtml(iconicLabel)}</button>`
                    : c.has_iconic && !stampLane
                      ? `<button type="button" class="iconic-btn ${ownedIconicCount(o) > 0 ? 'on' : ''}" data-toggle-a="${c.id}" data-iconic-source="beta" title="Toggle Beta Iconic Aβ (0↔1; use card detail for AR / more copies)">Aβ</button>`
                      : ''
                }
              </div>
            </article>`;
        })
        .join('')}
    </div>`;
}

function htmlOpsSections(sections) {
  if (!sections?.length) return `<p class="hint">No cards in this section.</p>`;
  return sections
    .map(
      (section) => `
    <div class="ops-section">
      <div class="ops-section-head">
        <h3>${escapeHtml(section.title)}</h3>
        ${section.subtitle ? `<p class="muted">${escapeHtml(section.subtitle)}</p>` : ''}
      </div>
      ${htmlOpsCardGrid(section)}
    </div>`,
    )
    .join('');
}

function htmlArtistProfileLinks(links) {
  if (!links?.length) return '';
  return `
    <div class="artist-profile-links">
      ${links
        .map(
          (l) => `
        <a class="artist-profile-link" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`,
        )
        .join('')}
    </div>`;
}

function htmlArtistList(artists, { filter = '', total = 0 } = {}) {
  return `
    <div class="artist-explore">
      <label class="artist-search">
        <span class="sr-only">Search artists</span>
        <input type="search" id="ops-artist-q" placeholder="Search illustrators…" value="${escapeHtml(filter)}" autocomplete="off" />
      </label>
      ${
        !artists?.length
          ? `<p class="hint">${filter.trim() ? 'No artists match that search.' : 'No illustrator credits loaded yet.'}</p>`
          : `<p class="hint artist-explore-count">${artists.length}${total && artists.length !== total ? ` / ${total}` : ''} shown</p>
    <div class="artist-list">
      ${artists
        .map((a) => {
          const curated = hasCuratedProfile(a.name);
          return `
        <button type="button" class="artist-row" data-ops-artist="${escapeHtml(a.name)}">
          <span class="artist-row-main">
            <span class="artist-name">${escapeHtml(a.name)}</span>
            ${curated ? `<span class="artist-profile-badge" title="Curated profile links">profile</span>` : ''}
          </span>
          <span class="artist-count">${a.count} card${a.count === 1 ? '' : 's'}</span>
        </button>`;
        })
        .join('')}
    </div>`
      }
    </div>`;
}

function htmlOpsRevealPanel(key) {
  const spec = opsRevealSpec(key);
  if (!spec) return '';
  const body = spec.artists
    ? htmlArtistList(spec.artists, {
        filter: spec.artistFilter || '',
        total: spec.artistTotal || spec.artists.length,
      })
    : `${spec.artistLinks ? htmlArtistProfileLinks(spec.artistLinks) : ''}${
        spec.sections?.length ? htmlOpsSections(spec.sections) : htmlOpsCardGrid(spec)
      }`;
  const closeLabel = spec.artistBack ? 'All artists' : 'Close';
  return `
    <section class="panel ops-reveal" id="ops-reveal" data-ops-key="${escapeHtml(key)}">
      <header class="panel-head">
        <div>
          <p class="eyebrow">${escapeHtml(spec.eyebrow)}</p>
          <h2>${escapeHtml(spec.title)}</h2>
          <p class="muted">${escapeHtml(spec.hint)}</p>
        </div>
        <button type="button" class="btn ghost no-print" data-ops-close>${closeLabel}</button>
      </header>
      ${body}
    </section>`;
}

function bindOpsRevealControls(root) {
  const onClick = (e) => {
    const artistBtn = e.target.closest('[data-ops-artist]');
    if (artistBtn && root.contains(artistBtn)) {
      state.opsReveal = 'artists';
      state.opsArtist = artistBtn.dataset.opsArtist || null;
      renderView();
      requestAnimationFrame(() => {
        document.querySelector('#ops-reveal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return;
    }
    const closeBtn = e.target.closest('[data-ops-close]');
    if (closeBtn && root.contains(closeBtn)) {
      if (state.opsReveal === 'artists' && state.opsArtist) {
        state.opsArtist = null;
        renderView();
        requestAnimationFrame(() => {
          document.querySelector('#ops-reveal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        return;
      }
      state.opsReveal = null;
      state.opsArtist = null;
      renderView();
      return;
    }

    const openBtn = e.target.closest('[data-open]');
    if (openBtn && root.contains(openBtn)) {
      const revealSpec = opsRevealSpec(state.opsReveal);
      const preferIconic = Boolean(
        openBtn.dataset.preferIconic === '1' ||
          state.opsReveal === 'iconics' ||
          state.opsReveal === 'iconics_beta' ||
          state.opsReveal === 'iconics_retail' ||
          (revealSpec?.preferIconic &&
            state.cards.find((c) => c.id === openBtn.dataset.open)?.has_iconic),
      );
      const iconicSource =
        openBtn.dataset.iconicSource ||
        revealSpec?.iconicSource ||
        'beta';
      openCardModal(openBtn.dataset.open, { preferIconic, iconicSource });
      return;
    }

    const iconicBtn = e.target.closest('[data-toggle-a]');
    if (iconicBtn && root.contains(iconicBtn)) {
      e.preventDefault();
      toggleIconic(iconicBtn.dataset.toggleA, iconicBtn.dataset.iconicSource || 'beta');
      return;
    }

    const printModeBtn = e.target.closest('[data-print-mode]');
    if (printModeBtn && root.contains(printModeBtn)) {
      state.opsPrintMode = printModeBtn.dataset.printMode || 'base';
      state.opsPrintSlice = null;
      renderView();
      return;
    }
    const printSliceBtn = e.target.closest('[data-print-lane], [data-print-kind]');
    if (printSliceBtn && root.contains(printSliceBtn)) {
      const lane = printSliceBtn.dataset.printLane || null;
      const kind = printSliceBtn.dataset.printKind || null;
      const band = printSliceBtn.dataset.printBand || 'all';
      const type = printSliceBtn.dataset.printType || null;
      const status = printSliceBtn.dataset.printStatus || 'owned';
      const prev = state.opsPrintSlice;
      const same =
        prev &&
        prev.lane === lane &&
        prev.kind === kind &&
        prev.band === band &&
        (prev.type || null) === type &&
        prev.status === status;
      const keep = printSliceBtn.dataset.printKeep === '1';
      const opening = !prev;
      state.opsPrintSlice = same && !keep ? null : { lane, kind, band, type, status };
      renderView();
      if (opening && state.opsPrintSlice) {
        requestAnimationFrame(() => {
          document.querySelector('#print-slice')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      return;
    }

    const revealBtn = e.target.closest('[data-ops-reveal]');
    if (!revealBtn || !root.contains(revealBtn)) return;
    const key = revealBtn.dataset.opsReveal;
    if (!key) return;
    const next = state.opsReveal === key ? null : key;
    state.opsReveal = next;
    state.opsArtist = null;
    renderView();
    if (state.opsReveal) {
      requestAnimationFrame(() => {
        document.querySelector('#ops-reveal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const search = root.querySelector('#ops-artist-q');
  if (search) {
    search.addEventListener('input', () => {
      state.opsArtistQ = search.value || '';
      renderView();
      requestAnimationFrame(() => {
        const again = document.querySelector('#ops-artist-q');
        if (again) {
          again.focus();
          const len = again.value.length;
          again.setSelectionRange(len, len);
        }
      });
    });
  }

  // Replace prior delegated listener so re-renders never stack handlers.
  if (root._opsRevealClick) root.removeEventListener('click', root._opsRevealClick);
  root._opsRevealClick = onClick;
  root.addEventListener('click', onClick);
}

function printLaneName(mode, lane) {
  if (mode === 'iconic') return lane === 'retail' ? 'AR' : 'Aβ';
  return lane === 'retail' ? 'Retail' : 'Beta';
}

function printSliceRows(prog, slice) {
  if (!slice) return [];
  return prog.rows.filter((row) => {
    if (slice.type && row.card.type !== slice.type) return false;
    if (slice.band && slice.band !== 'all' && row.card.band !== slice.band) return false;
    if (slice.kind === 'both') return row.beta && row.retail;
    if (slice.kind === 'beta-only') return row.beta && !row.retail;
    if (slice.kind === 'retail-only') return row.retail && !row.beta;
    if (slice.kind === 'neither') return !row.beta && !row.retail;
    const has = slice.lane === 'retail' ? row.retail : row.beta;
    return slice.status === 'missing' ? !has : has;
  });
}

function printSliceTitle(prog, slice) {
  if (!slice) return '';
  const scope = [];
  if (slice.band && slice.band !== 'all') {
    scope.push(BAND_ORDER.find((b) => b.id === slice.band)?.label || slice.band);
  }
  if (slice.type) scope.push(slice.type);
  const where = scope.length ? scope.join(' · ') : 'MS01';
  if (slice.kind === 'both') return `${where} · both printings`;
  if (slice.kind === 'beta-only') return `${where} · ${printLaneName(prog.mode, 'beta')} only`;
  if (slice.kind === 'retail-only') return `${where} · ${printLaneName(prog.mode, 'retail')} only`;
  if (slice.kind === 'neither') return `${where} · neither printing`;
  const lane = printLaneName(prog.mode, slice.lane === 'retail' ? 'retail' : 'beta');
  return `${where} · ${lane} · ${slice.status === 'missing' ? 'still needed' : 'owned'}`;
}

function htmlPrintBars(groups, { mode, slice, axis }) {
  const betaName = printLaneName(mode, 'beta');
  const retailName = printLaneName(mode, 'retail');
  return groups
    .map((group) => {
      const betaOn =
        slice?.lane === 'beta' &&
        slice?.status === 'owned' &&
        !slice?.kind &&
        (axis === 'type' ? slice.type === group.id : slice.band === group.id && !slice.type);
      const retailOn =
        slice?.lane === 'retail' &&
        slice?.status === 'owned' &&
        !slice?.kind &&
        (axis === 'type' ? slice.type === group.id : slice.band === group.id && !slice.type);
      const scope =
        axis === 'type'
          ? `data-print-type="${group.id}" data-print-band="all"`
          : `data-print-band="${group.id}"`;
      const betaH = group.total ? Math.round((group.beta / group.total) * 100) : 0;
      const retailH = group.total ? Math.round((group.retail / group.total) * 100) : 0;
      return `
        <div class="print-chart-group">
          <div class="print-chart-bars">
            <div class="print-bar-col">
              <span class="print-bar-val">${group.beta}</span>
              <button type="button" class="print-bar beta ${betaOn ? 'on' : ''}" data-print-lane="beta" data-print-status="owned" ${scope} aria-label="${escapeHtml(group.label)} ${betaName} ${group.beta} of ${group.total}" title="${escapeHtml(group.label)} ${betaName} ${group.beta}/${group.total} (${group.betaPct}%)">
                <span class="print-bar-fill" style="height:${betaH}%"></span>
              </button>
            </div>
            <div class="print-bar-col">
              <span class="print-bar-val">${group.retail}</span>
              <button type="button" class="print-bar retail ${retailOn ? 'on' : ''}" data-print-lane="retail" data-print-status="owned" ${scope} aria-label="${escapeHtml(group.label)} ${retailName} ${group.retail} of ${group.total}" title="${escapeHtml(group.label)} ${retailName} ${group.retail}/${group.total} (${group.retailPct}%)">
                <span class="print-bar-fill" style="height:${retailH}%"></span>
              </button>
            </div>
          </div>
          <span class="print-chart-label">${escapeHtml(group.label)}</span>
          <span class="print-chart-total">${group.total}</span>
        </div>`;
    })
    .join('');
}

function htmlPrintLanePanel() {
  const mode = ['base', 'playset', 'iconic'].includes(state.opsPrintMode) ? state.opsPrintMode : 'base';
  const prog = computePrintLaneProgress(state.cards, state.ownership, { mode });
  const slice = state.opsPrintSlice;
  const betaName = printLaneName(mode, 'beta');
  const retailName = printLaneName(mode, 'retail');
  const hint =
    mode === 'playset'
      ? `MS01 cards with ×${BINDER_PLAYSET} copies on that printing. Bars count a finished playset, not a single copy.`
      : mode === 'iconic'
        ? 'MS01 Iconic identities. Aβ is the beta Iconic printing; AR is the retail Iconic printing.'
        : 'MS01 identities with at least one Beta copy versus at least one Retail copy. Promos and Brawl cards stay out of this chart.';
  const modes = [
    { id: 'base', label: 'Identities' },
    { id: 'playset', label: 'Playsets' },
    { id: 'iconic', label: 'Iconics' },
  ];
  const split = [
    { kind: 'beta-only', label: `${betaName} only`, n: prog.betaOnly, cls: 'beta' },
    { kind: 'both', label: 'Both', n: prog.both, cls: 'both' },
    { kind: 'retail-only', label: `${retailName} only`, n: prog.retailOnly, cls: 'retail' },
    { kind: 'neither', label: 'Neither', n: prog.neither, cls: 'neither' },
  ].filter((seg) => seg.n > 0);
  const kpiOn = (lane) =>
    slice?.lane === lane && slice?.status === 'owned' && slice?.band === 'all' && !slice?.type && !slice?.kind;
  const sliceCards = printSliceRows(prog, slice).map((row) => row.card);
  const sliceLane =
    slice?.lane === 'retail' || slice?.kind === 'retail-only' ? 'retail' : 'beta';
  const haveAttrs = slice
    ? `data-print-lane="${slice.lane || ''}" data-print-kind="${slice.kind || ''}" data-print-band="${slice.band || 'all'}" data-print-type="${slice.type || ''}"`
    : '';

  return `
    <section class="panel print-panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Printings</p>
          <h2>Beta vs Retail</h2>
          <p class="muted">${hint} Tap a bar to list the cards.</p>
        </div>
        <div class="seg no-print" role="group" aria-label="Completion measure">
          ${modes
            .map(
              (item) =>
                `<button type="button" class="seg-btn ${mode === item.id ? 'on' : ''}" data-print-mode="${item.id}">${item.label}</button>`,
            )
            .join('')}
        </div>
      </header>
      <div class="print-kpis">
        <button type="button" class="print-kpi beta ${kpiOn('beta') ? 'on' : ''}" data-print-lane="beta" data-print-band="all" data-print-status="owned" title="List every MS01 card you have in ${betaName}">
          <span>${betaName}</span>
          <strong>${prog.betaPct}%</strong>
          <em>${prog.beta} / ${prog.total}</em>
        </button>
        <button type="button" class="print-kpi retail ${kpiOn('retail') ? 'on' : ''}" data-print-lane="retail" data-print-band="all" data-print-status="owned" title="List every MS01 card you have in ${retailName}">
          <span>${retailName}</span>
          <strong>${prog.retailPct}%</strong>
          <em>${prog.retail} / ${prog.total}</em>
        </button>
      </div>
      <div class="print-legend">
        <span><i class="print-swatch beta"></i>${betaName}</span>
        <span><i class="print-swatch retail"></i>${retailName}</span>
      </div>
      <div class="print-chart" role="group" aria-label="Completion by colour">
        ${htmlPrintBars(prog.bands, { mode, slice, axis: 'band' })}
      </div>
      <h3 class="print-subhead">By type</h3>
      <div class="print-chart print-chart-types" role="group" aria-label="Completion by card type">
        ${htmlPrintBars(prog.types, { mode, slice, axis: 'type' })}
      </div>
      <h3 class="print-subhead">Overlap</h3>
      <div class="print-split" role="group" aria-label="How Beta and Retail overlap">
        ${split
          .map((seg) => {
            const on = slice?.kind === seg.kind && (!slice.band || slice.band === 'all') && !slice.type;
            return `<button type="button" class="print-split-seg ${seg.cls} ${on ? 'on' : ''}" data-print-kind="${seg.kind}" data-print-band="all" style="flex-grow:${seg.n}" title="${escapeHtml(seg.label)} ${seg.n}">
              <span class="print-split-n">${seg.n}</span>
              <span class="print-split-l">${escapeHtml(seg.label)}</span>
            </button>`;
          })
          .join('')}
      </div>
      ${
        slice
          ? `<div class="print-slice" id="print-slice">
              <div class="print-slice-head">
                <h3>${escapeHtml(printSliceTitle(prog, slice))}</h3>
                <span class="muted">${sliceCards.length}</span>
                ${
                  slice.kind
                    ? ''
                    : `<div class="seg no-print" role="group" aria-label="Owned or missing">
                        <button type="button" class="seg-btn ${slice.status !== 'missing' ? 'on' : ''}" ${haveAttrs} data-print-status="owned" data-print-keep="1">Have</button>
                        <button type="button" class="seg-btn ${slice.status === 'missing' ? 'on' : ''}" ${haveAttrs} data-print-status="missing" data-print-keep="1">Need</button>
                      </div>`
                }
              </div>
              ${htmlOpsCardGrid({
                cards: sliceCards,
                printLane: sliceLane,
                printMode: mode,
              })}
            </div>`
          : ''
      }
    </section>`;
}

function renderDashboard(root) {
  const progress = computeProgress(state.cards, state.ownership, state.settings);
  const collection = computeCollectionCount(state.cards, state.ownership);
  const bands = computeBandProgress(state.cards, state.ownership);
  const vault = computeVaultProgress(state.cards, state.ownership);
  const value = computeValue(state.cards, state.ownership, state.prices, state.settings);
  const next = nextEmptySlot(state.cards, state.ownership);
  const ms01Pct = progress.ms01Total
    ? Math.round((progress.ms01Owned / progress.ms01Total) * 100)
    : 0;
  const iconicPct = progress.iconicTotal
    ? Math.round((progress.iconicOwned / progress.iconicTotal) * 100)
    : 0;
  const pricedCount = Object.keys(state.prices).length;
  const starters = starterDeckProgress();
  const startersPct = starters.total
    ? Math.round((starters.owned / starters.total) * 100)
    : 0;
  const betaBox = betaBoxProgress();
  const betaBoxPct = betaBox.total
    ? Math.round((betaBox.owned / betaBox.total) * 100)
    : 0;
  const boxToppers = boxTopperProgress();
  const boxToppersPct = boxToppers.total
    ? Math.round((boxToppers.owned / boxToppers.total) * 100)
    : 0;
  const brawl = brawlOpsProgress();
  const brawlPct = brawl.total ? Math.round((brawl.owned / brawl.total) * 100) : 0;
  const legends = legendsOpsProgress();
  const legendsPct = legends.total ? Math.round((legends.owned / legends.total) * 100) : 0;
  const promos = promosOpsProgress();
  const promosPct = promos.total ? Math.round((promos.owned / promos.total) * 100) : 0;
  const iconicBeta = iconicLaneOpsProgress('beta');
  const iconicBetaPct = iconicBeta.total
    ? Math.round((iconicBeta.owned / iconicBeta.total) * 100)
    : 0;
  const iconicRetail = iconicLaneOpsProgress('retail');
  const iconicRetailPct = iconicRetail.total
    ? Math.round((iconicRetail.owned / iconicRetail.total) * 100)
    : 0;
  const bstamps = stampOpsProgress('bstamp');
  const bstampsPct = bstamps.total ? Math.round((bstamps.owned / bstamps.total) * 100) : 0;
  const wstamps = stampOpsProgress('prstamp');
  const wstampsPct = wstamps.total ? Math.round((wstamps.owned / wstamps.total) * 100) : 0;
  const playsets = playsetOpsProgress();
  const playsetsPct = playsets.total ? Math.round((playsets.owned / playsets.total) * 100) : 0;
  const reveal = state.opsReveal;
  const dashReveal = OPS_DASH_KEYS.has(reveal) ? reveal : null;
  const bandReveal = OPS_BAND_KEYS.has(reveal) ? reveal : null;

  root.innerHTML = `
    <section class="hero-strip">
      <div class="hero-media" aria-hidden="true">
        <img src="${asset('brand/banner.webp')}" alt="" class="hero-banner" />
        <div class="hero-fade"></div>
      </div>
      <div class="hero-copy">
        <img class="hero-set-logo" src="${asset('brand/logo-wtnc.webp')}" alt="Welcome to Night City" width="340" height="72" />
        <p class="eyebrow">Collector ops · Beta set MS01</p>
        <h1>Build the binder. Own the street.</h1>
        <p>Vault holds Legends plus stamped Nova Rares (Mantis B, Gorilla Arms W) · Street holds normal MS01 Units / Gear / Programs. Use β/PR/R for normal copies; B/W for stamped Nova promos.</p>
      </div>
      <div class="hero-product no-print" aria-hidden="true">
        <img src="${asset('brand/box.webp')}" alt="" class="hero-box" />
        <img src="${asset('brand/booster.webp')}" alt="" class="hero-booster" />
      </div>
    </section>

    <section class="cast-rail no-print" aria-label="Night City cast">
      ${[
        ['wall-jackie.webp', 'Jackie'],
        ['wall-lucy.webp', 'Lucy'],
        ['wall-smasher.webp', 'Adam Smasher'],
        ['wall-hanako.webp', 'Hanako'],
        ['wall-dumdum.webp', 'Dum Dum'],
      ]
        .map(
          ([src, name]) => `
        <figure class="cast-card">
          <img src="${asset(`brand/${src}`)}" alt="${name}" loading="lazy" />
          <figcaption>${name}</figcaption>
        </figure>`,
        )
        .join('')}
    </section>

    <section class="dash-grid">
      <div class="stat-card" title="All owned pieces across regular, B/W stamps, and Iconic A">
        <h3>Total cards</h3>
        <div class="value">${collection.copies}</div>
        <div class="sub">${collection.uniqueOwned} / ${collection.uniqueTotal} unique owned</div>
      </div>
      <button type="button" class="stat-card stat-card-link ${reveal === 'ms01' ? 'open' : ''}" data-ops-reveal="ms01" aria-expanded="${reveal === 'ms01'}" title="Reveal MS01 cards">
        <h3>MS01 base</h3>
        <div class="value">${progress.ms01Owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${progress.ms01Total}</span></div>
        <div class="sub">${ms01Pct}% · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${ms01Pct}%"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'iconics' ? 'open' : ''}" data-ops-reveal="iconics" aria-expanded="${reveal === 'iconics'}" title="Reveal Iconic alts">
        <h3>Iconic alts</h3>
        <div class="value">${progress.iconicOwned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${progress.iconicTotal}</span></div>
        <div class="sub">${iconicPct}% identities · Aβ ${iconicBeta.owned} · AR ${iconicRetail.owned}</div>
        <div class="progress-track"><div class="progress-fill" style="width:${iconicPct}%;background:var(--cp-danger)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'iconics_beta' ? 'open' : ''}" data-ops-reveal="iconics_beta" aria-expanded="${reveal === 'iconics_beta'}" title="Reveal Beta Iconic Aβ">
        <h3>Beta Iconics Aβ</h3>
        <div class="value">${iconicBeta.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${iconicBeta.total}</span></div>
        <div class="sub">${iconicBetaPct}% · WTNC Beta Iconic A · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${iconicBetaPct}%;background:var(--tree-yellow)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'iconics_retail' ? 'open' : ''}" data-ops-reveal="iconics_retail" aria-expanded="${reveal === 'iconics_retail'}" title="Reveal Retail Iconic AR">
        <h3>Retail Iconics AR</h3>
        <div class="value">${iconicRetail.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${iconicRetail.total}</span></div>
        <div class="sub">${iconicRetailPct}% · retail / kit Iconic A · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${iconicRetailPct}%;background:var(--tree-blue)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'value' ? 'open' : ''}" data-ops-reveal="value" aria-expanded="${reveal === 'value'}" title="Reveal valued cards">
        <h3>Market value</h3>
        <div class="value">${money(value.total)}</div>
        <div class="sub">${value.priced} lines · ${pricedCount} priced · tap to reveal</div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'vault' ? 'open' : ''}" data-ops-reveal="vault" aria-expanded="${reveal === 'vault'}" title="Reveal Vault pockets">
        <h3>Vault</h3>
        <div class="value">${vault.vaultFilled}<span style="font-size:1rem;color:var(--cp-muted)"> / ${vault.vaultPockets}</span></div>
        <div class="sub">${vault.vaultPct}% · Legends + all Iconic A · ${vault.vaultCapacity} cap</div>
        <div class="progress-track"><div class="progress-fill" style="width:${vault.vaultPct}%;background:var(--tree-blue)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'legends' ? 'open' : ''}" data-ops-reveal="legends" aria-expanded="${reveal === 'legends'}" title="Reveal MS01 Legends">
        <h3>Legends</h3>
        <div class="value">${legends.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${legends.total}</span></div>
        <div class="sub">${legendsPct}% · colour tree · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${legendsPct}%;background:var(--tree-red)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'playsets' ? 'open' : ''}" data-ops-reveal="playsets" aria-expanded="${reveal === 'playsets'}" title="Reveal MS01 playset progress">
        <h3>Playsets</h3>
        <div class="value">${playsets.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${playsets.total}</span></div>
        <div class="sub">${playsetsPct}% at ×${BINDER_PLAYSET}+ · tap for shortfalls</div>
        <div class="progress-track"><div class="progress-fill" style="width:${playsetsPct}%"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'bstamps' ? 'open' : ''}" data-ops-reveal="bstamps" aria-expanded="${reveal === 'bstamps'}" title="Reveal Beta Event B-stamps">
        <h3>B-stamps</h3>
        <div class="value">${bstamps.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${bstamps.total}</span></div>
        <div class="sub">${bstampsPct}% · Legends + Mantis B · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${bstampsPct}%;background:var(--tree-yellow)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'wstamps' ? 'open' : ''}" data-ops-reveal="wstamps" aria-expanded="${reveal === 'wstamps'}" title="Reveal WTNC 2026 W-stamps">
        <h3>W-stamps</h3>
        <div class="value">${wstamps.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${wstamps.total}</span></div>
        <div class="sub">${wstampsPct}% · Legends + Gorilla W · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${wstampsPct}%;background:var(--tree-blue)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'promos' ? 'open' : ''}" data-ops-reveal="promos" aria-expanded="${reveal === 'promos'}" title="Reveal Promos gallery pool">
        <h3>Promos</h3>
        <div class="value">${promos.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${promos.total}</span></div>
        <div class="sub">${promosPct}% · showcase + Brawl + Showdown · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${promosPct}%;background:var(--cp-cyan)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'starters' ? 'open' : ''}" data-ops-reveal="starters" aria-expanded="${reveal === 'starters'}" title="Reveal Kickstarter starter deck lists">
        <h3>Starter decks</h3>
        <div class="value">${starters.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${starters.total}</span></div>
        <div class="sub">${startersPct}% · Heist + Embracing Power · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${startersPct}%;background:var(--tree-green)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'betabox' ? 'open' : ''}" data-ops-reveal="betabox" aria-expanded="${reveal === 'betabox'}" title="Reveal Kickstarter Beta Box card contents">
        <h3>Beta Box</h3>
        <div class="value">${betaBox.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${betaBox.total}</span></div>
        <div class="sub">${betaBoxPct}% · Legends + KS promos · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${betaBoxPct}%;background:var(--tree-yellow)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'boxtoppers' ? 'open' : ''}" data-ops-reveal="boxtoppers" aria-expanded="${reveal === 'boxtoppers'}" title="Reveal Beta Booster Display box topper pool">
        <h3>Box toppers</h3>
        <div class="value">${boxToppers.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${boxToppers.total}</span></div>
        <div class="sub">${boxToppersPct}% · Beta + retail Nova · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${boxToppersPct}%;background:var(--cp-cyan)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'brawl' ? 'open' : ''}" data-ops-reveal="brawl" aria-expanded="${reveal === 'brawl'}" title="Reveal Night City Brawl Season 1 pool">
        <h3>Night City Brawl</h3>
        <div class="value">${brawl.owned}<span style="font-size:1rem;color:var(--cp-muted)"> / ${brawl.total}</span></div>
        <div class="sub">${brawlPct}% · S1 Nova · BRAWL / CHAMP / JUDGE · tap to reveal</div>
        <div class="progress-track"><div class="progress-fill" style="width:${brawlPct}%;background:var(--tree-green)"></div></div>
      </button>
      <button type="button" class="stat-card stat-card-link ${reveal === 'artists' ? 'open' : ''}" data-ops-reveal="artists" aria-expanded="${reveal === 'artists'}" title="Browse illustrators and profiles">
        <h3>Artists</h3>
        <div class="value">${listArtists(state.cards).length}</div>
        <div class="sub">illustrators · cards + profiles</div>
      </button>
    </section>
    ${dashReveal ? htmlOpsRevealPanel(dashReveal) : ''}

    ${htmlPrintLanePanel()}

    <section class="panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Colour tree</p>
          <h2>Completeness by band</h2>
          <p class="muted">Tap a band to reveal its cards · base owned (≥1) · Iconic A per colour</p>
        </div>
      </header>
      <div class="band-breakdown">
        ${bands
          .map(
            (b) => `
          <button type="button" class="band-stat band-stat-link band-${b.id} ${reveal === b.id ? 'open' : ''}" data-ops-reveal="${b.id}" aria-expanded="${reveal === b.id}" title="Reveal ${b.label} band">
            <div class="band-stat-head">
              <span class="band-stat-name">${b.label}</span>
              <span class="band-stat-range">${b.range}</span>
            </div>
            <div class="band-stat-counts">
              <strong>${b.owned}</strong><span> / ${b.total}</span>
              <em>${b.pct}%</em>
            </div>
            <div class="progress-track"><div class="progress-fill band-fill" style="width:${b.pct}%"></div></div>
            <div class="band-stat-iconic">
              Iconic A <strong>${b.iconicOwned}</strong> / ${b.iconicTotal}
              <span class="muted">(${b.iconicPct}%)</span>
            </div>
          </button>`,
          )
          .join('')}
      </div>
      ${bandReveal ? htmlOpsRevealPanel(bandReveal) : ''}
    </section>

    <section class="panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Next empty slot</p>
          <h2>${next ? escapeHtml(next.name) : 'Binder locked — complete'}</h2>
          <p class="muted">${next ? `${next.number} · ${slotLabel(next)} · ${next.type}` : 'All MS01 slots owned at least once. Preem work, choom.'}</p>
        </div>
        ${
          next
            ? `<div class="no-print" style="display:flex;gap:0.45rem;flex-wrap:wrap">
                <button type="button" class="btn primary" id="goto-next">Open checklist</button>
                <button type="button" class="btn" id="goto-binder">Show binder</button>
              </div>`
            : ''
        }
      </header>
      <div class="settings-row no-print">
        <label>
          Completion mode
          <select id="completion-mode">
            <option value="ms01" ${state.settings.completion_mode === 'ms01' ? 'selected' : ''}>MS01 only (${progress.ms01Total})</option>
            <option value="everything_beta" ${state.settings.completion_mode === 'everything_beta' ? 'selected' : ''}>Everything Beta</option>
          </select>
        </label>
        <label>
          Default source (1 / 2 / 3)
          <select id="default-copy-source">
            ${COPY_SOURCES.map(
              (src) =>
                `<option value="${src}" ${normalizeCopySource(state.settings.default_copy_source) === src ? 'selected' : ''}>${COPY_SOURCE_TITLES[src]}</option>`,
            ).join('')}
          </select>
        </label>
        <label>
          Value currency
          <select id="display-currency">
            ${DISPLAY_CURRENCIES.map(
              (code) =>
                `<option value="${code}" ${normalizeDisplayCurrency(state.settings.display_currency) === code ? 'selected' : ''}>${code}</option>`,
            ).join('')}
          </select>
        </label>
        <label>
          <input type="checkbox" id="count-copies" ${state.settings.value_count_copies ? 'checked' : ''} />
          Value counts all copies
        </label>
      </div>
      <div class="settings-row no-print">
        <button type="button" class="btn" id="backup-export">Export backup</button>
        <button type="button" class="btn" id="backup-import-btn">Import backup</button>
        <input type="file" id="backup-import" accept="application/json,.json" hidden />
      </div>
      <p class="hint no-print">Export saves this account's collection and settings. Import replaces those counts with the file. Cards left out of the file are cleared.</p>
      ${
        state.settings.completion_mode === 'everything_beta'
          ? `<p class="hint">Everything Beta includes showcase promos, Nova toppers, starter exclusives, Night City Brawl, and Night City Showdown. Stamped Nova Rares: Mantis B and Gorilla Arms W on their MS01 cards (Vault). Rebecca is showcase; Minotaur / NCB live under Promos → Brawl; Showdown prizes under Promos → Showdown. Standalone Judge Promos set cards are omitted from Promos.</p>`
          : `<p class="hint">Colour tree bands: <span style="color:var(--tree-red)">Red 001–035</span> · <span style="color:var(--tree-yellow)">Yellow 036–070</span> · <span style="color:var(--tree-green)">Green 071–105</span> · <span style="color:var(--tree-blue)">Blue 106–140</span>. Inside each: Legends → Units → Gear → Programs.</p>`
      }
    </section>
  `;

  bindOpsRevealControls(root);

  document.querySelector('#goto-next')?.addEventListener('click', () => {
    state.view = 'checklist';
    state.filter.q = next?.number || '';
    renderShell();
  });
  document.querySelector('#goto-binder')?.addEventListener('click', () => {
    if (!next) return;
    state.view = 'binder';
    const home = cardHome(next);
    state.binderMode = home;
    if (
      home === 'vault' &&
      (next.set_code === 'showcase' ||
        next.set_code === 'NCB' ||
        next.set_code === 'NCS')
    ) {
      state.binderPage = vaultPageForExtra(state.cards, next.id, {
        ownership: state.ownership,
      });
    } else if (home === 'vault' && next.type === 'Legend') {
      const legends = listMs01Legends(state.cards);
      const idx = legends.findIndex((c) => c.id === next.id);
      state.binderPage = Math.max(0, idx) + 1;
    } else {
      state.binderPage = streetPageForCard(state.cards, next.id).page;
    }
    renderShell();
  });
  document.querySelector('#completion-mode')?.addEventListener('change', async (e) => {
    state.settings = await saveSettings(state.user?.id, {
      ...state.settings,
      completion_mode: e.target.value,
    });
    renderView();
  });
  document.querySelector('#count-copies')?.addEventListener('change', async (e) => {
    state.settings = await saveSettings(state.user?.id, {
      ...state.settings,
      value_count_copies: e.target.checked,
    });
    renderView();
  });
  document.querySelector('#default-copy-source')?.addEventListener('change', async (e) => {
    state.settings = await saveSettings(state.user?.id, {
      ...state.settings,
      default_copy_source: normalizeCopySource(e.target.value),
    });
    renderView();
  });
  document.querySelector('#display-currency')?.addEventListener('change', async (e) => {
    await setDisplayCurrency(e.target.value);
  });
  document.querySelector('#backup-export')?.addEventListener('click', () => {
    const payload = buildCollectionBackup({
      ownership: state.ownership,
      settings: state.settings,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const day = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `night-city-binder-backup-${day}.json`;
    link.click();
    URL.revokeObjectURL(url);
    const count = Object.keys(payload.ownership).length;
    toast(`Exported ${count} cards`);
  });
  document.querySelector('#backup-import-btn')?.addEventListener('click', () => {
    document.querySelector('#backup-import')?.click();
  });
  document.querySelector('#backup-import')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = parseCollectionBackup(await file.text(), { userId: state.user?.id });
      const plan = planRestore(parsed, { cards: state.cards, ownership: state.ownership });
      const cleared = Object.values(plan.writes).filter((own) => !ownershipHasData(own)).length;
      const ok = window.confirm(
        `Replace this account's collection with ${plan.kept} cards from ${file.name}? ${cleared} current cards will be cleared.`,
      );
      if (!ok) return;
      toast('Restoring backup…');
      for (const [cardId, own] of Object.entries(plan.writes)) {
        await upsertOwnership(state.user?.id, cardId, own);
      }
      if (parsed.settings) {
        state.settings = await saveSettings(state.user?.id, {
          ...state.settings,
          ...parsed.settings,
        });
      }
      state.ownership = await loadOwnership(state.user?.id);
      toast(
        plan.skipped
          ? `Restored ${plan.kept} cards · ${plan.skipped} unknown ids skipped`
          : `Restored ${plan.kept} cards`,
      );
      renderShell();
    } catch (err) {
      toast(err.message || 'Import failed');
    }
  });
}

/* ========== MS01 Legends by colour + stamps ========== */

function filterLegendPool(cards, ownFilter, isOwned) {
  return cards.filter((c) => {
    const owned = isOwned(getOwn(state.ownership, c.id), c);
    if (ownFilter === 'owned') return owned;
    if (ownFilter === 'missing') return !owned;
    return true;
  });
}

function renderLegends(root) {
  const all = listMs01Legends(state.cards);
  const bPool = all.filter((c) => c.has_bstamp);
  const wPool = all.filter((c) => c.has_prstamp);
  const ownFilter = state.legendFilter || 'all';
  const bandFilter = state.legendBand || 'all';

  const baseOwned = all.filter((c) => ownsCard(getOwn(state.ownership, c.id), c)).length;
  const bOwned = bPool.filter((c) => (getOwn(state.ownership, c.id).bstamp_copies || 0) > 0).length;
  const wOwned = wPool.filter((c) => (getOwn(state.ownership, c.id).prstamp_copies || 0) > 0).length;
  const pct = all.length ? Math.round((baseOwned / all.length) * 100) : 0;

  const colourList = filterLegendPool(
    all.filter((c) => bandFilter === 'all' || c.band === bandFilter),
    ownFilter,
    (o, c) => ownsCard(o, c),
  );
  const colourSections = BAND_ORDER.map((meta) => ({
    ...meta,
    cards: colourList.filter((c) => c.band === meta.id),
  })).filter((s) => s.cards.length > 0);

  const bList = filterLegendPool(bPool, ownFilter, (o) => (o.bstamp_copies || 0) > 0);
  const wList = filterLegendPool(wPool, ownFilter, (o) => (o.prstamp_copies || 0) > 0);

  const tileHtml = (c, { owned, badge, sub }) => {
    const art = imageForCard(c.id, { iconic: false });
    const artUrl = art?.url || '';
    const band = c.band || '';
    return `
      <article class="iconic-tile ${owned ? 'owned' : 'missing'} band-${band}" data-card-id="${c.id}">
        <button type="button" class="iconic-tile-art" data-open="${c.id}" title="${escapeHtml(c.name)}">
          ${
            artUrl
              ? `<img src="${artUrl}" alt="${escapeHtml(c.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
              : `<span class="iconic-tile-ph">No art</span>`
          }
          <span class="iconic-tile-badge">${badge}</span>
        </button>
        <div class="iconic-tile-meta">
          <span class="iconic-tile-num">${escapeHtml(c.number)}</span>
          <span class="iconic-tile-name">${escapeHtml(c.name)}</span>
          <span class="iconic-tile-sub">${sub}</span>
        </div>
      </article>`;
  };

  const colourTile = (c) => {
    const o = getOwn(state.ownership, c.id);
    const p = state.prices[c.id] || {};
    const price = o.price_override_usd != null ? o.price_override_usd : p.base;
    const ownNote = formatOwnShort(o);
    const ownSuffix = ownNote && ownNote !== '—' ? ` · ${ownNote}` : '';
    return tileHtml(c, {
      owned: ownsCard(o, c),
      badge: price != null ? money(price) : '—',
      sub: `${escapeHtml(c.rarity)} · ${escapeHtml(c.band || '')}${ownSuffix}`,
    });
  };

  const stampTile = (c, lane) => {
    const o = getOwn(state.ownership, c.id);
    const n = lane === 'bstamp' ? o.bstamp_copies || 0 : o.prstamp_copies || 0;
    const label = lane === 'bstamp' ? 'B' : 'W';
    return tileHtml(c, {
      owned: n > 0,
      badge: n > 0 ? `×${n}${label}` : label,
      sub: `${escapeHtml(c.rarity)} · ${escapeHtml(c.band || '')} · ${label}-stamp${n > 0 ? ` ×${n}` : ''}`,
    });
  };

  const colourBlock = colourSections.length
    ? colourSections
        .map(
          (s) => `
        <div class="band-header ${s.id}">${escapeHtml(s.label)} · ${s.range} · ${s.cards.length}</div>
        <div class="iconic-grid">${s.cards.map(colourTile).join('')}</div>`,
        )
        .join('')
    : `<p class="hint">No Legends in this colour filter.</p>`;

  const stampBlock = (title, hint, cards, lane, headerClass) => `
      <div class="band-header ${headerClass}">${escapeHtml(title)} · ${cards.length}</div>
      <p class="hint">${escapeHtml(hint)}</p>
      ${
        cards.length
          ? `<div class="iconic-grid">${cards.map((c) => stampTile(c, lane)).join('')}</div>`
          : `<p class="hint">No stamps in this filter.</p>`
      }`;

  root.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">MS01 Legends · colour + stamps</p>
          <h2>${baseOwned} / ${all.length} Legends</h2>
          <p class="muted">${pct}% base · B-stamp ${bOwned}/${bPool.length} · WTNC W ${wOwned}/${wPool.length} · colour filter shows ${colourList.length}</p>
        </div>
        <div class="progress-track iconic-head-track">
          <div class="progress-fill" style="width:${pct}%;background:var(--tree-red)"></div>
        </div>
      </header>
      <p class="hint no-print">Colour tree is the full 21 Legend identities (β / R). Below: <strong>Beta Event B-stamp</strong> and <strong>WTNC 2026 W-stamp</strong> Legend pools — owned means that stamp lane, not regular copies. Street stamps (Mantis B, Gorilla Arms W) stay in Vault. Iconics under <strong>Iconics</strong>; starters / toppers under <strong>Promos</strong>.</p>
      <div class="toolbar no-print">
        <div class="seg" role="group" aria-label="Legend ownership filter">
          ${['all', 'owned', 'missing']
            .map(
              (f) =>
                `<button type="button" class="seg-btn ${ownFilter === f ? 'on' : ''}" data-legend-filter="${f}">${
                  f === 'all' ? 'All' : f === 'owned' ? 'Owned' : 'Missing'
                }</button>`,
            )
            .join('')}
        </div>
        <div class="seg" role="group" aria-label="Legend colour filter">
          ${[['all', 'All colours'], ...BAND_ORDER.map((b) => [b.id, b.label])]
            .map(
              ([f, label]) =>
                `<button type="button" class="seg-btn ${bandFilter === f ? 'on' : ''}" data-legend-band="${f}">${label}</button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="band-header showcase">By colour · ${colourList.length}</div>
      ${colourBlock}

      ${stampBlock(
        'Beta Event B-stamp',
        'Nova Rare B-stamp Legends from Beta Event kits · mark B in the card modal',
        bList,
        'bstamp',
        'yellow',
      )}

      ${stampBlock(
        'WTNC 2026 W-stamp',
        'Pre-release WTNC 2026 Nova Rare W-stamp Legends · mark W in the card modal',
        wList,
        'prstamp',
        'blue',
      )}
    </section>
  `;

  root.querySelectorAll('[data-legend-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.legendFilter = btn.dataset.legendFilter;
      renderView();
    });
  });
  root.querySelectorAll('[data-legend-band]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.legendBand = btn.dataset.legendBand;
      renderView();
    });
  });
  root.querySelectorAll('[data-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openCardModal(btn.dataset.open, { preferIconic: false });
    });
  });
}

/* ========== Promos gallery ========== */

function renderPromos(root) {
  const prog = promoProgress(state.cards, state.ownership, getOwn);
  const ownFilter = state.promoFilter || 'all';
  if (state.promoGroup === 'judge') state.promoGroup = 'all';
  const groupFilter = state.promoGroup || 'all';
  const list = prog.cards.filter((c) => {
    if (groupFilter !== 'all' && promoGroup(c) !== groupFilter) return false;
    const owned = promoOwned(getOwn(state.ownership, c.id), c);
    if (ownFilter === 'owned') return owned;
    if (ownFilter === 'missing') return !owned;
    return true;
  });
  const pct = prog.total ? Math.round((prog.owned / prog.total) * 100) : 0;
  const sections = PROMO_GROUP_ORDER
    .map((g) => ({
      key: g,
      label: PROMO_GROUP_LABELS[g],
      cards: list.filter((c) => promoGroup(c) === g),
    }))
    .filter((s) => s.cards.length > 0);

  const tileHtml = (c) => {
    const o = getOwn(state.ownership, c.id);
    const owned = promoOwned(o, c);
    const art = imageForCard(c.id, { iconic: false });
    const artUrl = art?.url || '';
    const p = state.prices[c.id] || {};
    const price = o.price_override_usd != null ? o.price_override_usd : p.base;
    const priceNote = price != null ? money(price) : '—';
    const ownNote = formatOwnShort(o);
    const ownSuffix = ownNote && ownNote !== '—' ? ` · ${ownNote}` : '';
    return `
      <article class="iconic-tile ${owned ? 'owned' : 'missing'} exclusive" data-card-id="${c.id}">
        <button type="button" class="iconic-tile-art" data-open="${c.id}" title="${escapeHtml(c.name)}">
          ${
            artUrl
              ? `<img src="${artUrl}" alt="${escapeHtml(c.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
              : `<span class="iconic-tile-ph">No art</span>`
          }
          <span class="iconic-tile-badge">${priceNote}</span>
        </button>
        <div class="iconic-tile-meta">
          <span class="iconic-tile-num">${escapeHtml(c.number)}</span>
          <span class="iconic-tile-name">${escapeHtml(c.name)}</span>
          <span class="iconic-tile-sub">${escapeHtml(c.type)} · ${escapeHtml(c.rarity)}${ownSuffix}</span>
        </div>
      </article>`;
  };

  root.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Showcase extras · not MS01</p>
          <h2>${prog.owned} / ${prog.total} promos</h2>
          <p class="muted">${pct}% owned · ${list.length} shown · KS · toppers · starters · Brawl · Showdown</p>
        </div>
        <div class="progress-track iconic-head-track">
          <div class="progress-fill" style="width:${pct}%;background:var(--cp-cyan)"></div>
        </div>
      </header>
      <p class="hint no-print">KS Set 1 promos, <strong>Beta</strong> / <strong>retail</strong> Nova toppers, starter exclusives, <strong>Night City Brawl</strong>, and <strong>Night City Showdown</strong> Season 1. Showcase + Showdown ownership uses β / R (+ Iconic). Brawl uses <strong>BRAWL</strong> / <strong>CHAMP</strong> / <strong>JUDGE</strong> (starter Minotaur β/R does not count in the Brawl group).</p>
      <div class="toolbar no-print">
        <div class="seg" role="group" aria-label="Promo ownership filter">
          ${['all', 'owned', 'missing']
            .map(
              (f) =>
                `<button type="button" class="seg-btn ${ownFilter === f ? 'on' : ''}" data-promo-filter="${f}">${
                  f === 'all' ? 'All' : f === 'owned' ? 'Owned' : 'Missing'
                }</button>`,
            )
            .join('')}
        </div>
        <div class="seg" role="group" aria-label="Promo group filter">
          ${[
            ['all', 'All groups'],
            ['ks', 'KS / Set 1'],
            ['topper_beta', 'Beta toppers'],
            ['topper_retail', 'Retail toppers'],
            ['starter', 'Starters'],
            ['brawl', 'Brawl'],
            ['showdown', 'Showdown'],
          ]
            .map(
              ([f, label]) =>
                `<button type="button" class="seg-btn ${groupFilter === f ? 'on' : ''}" data-promo-group="${f}">${label}</button>`,
            )
            .join('')}
        </div>
      </div>
      ${
        sections.length
          ? sections
              .map(
                (s) => `
        <div class="band-header showcase">${escapeHtml(s.label)} · ${s.cards.length}</div>
        <div class="iconic-grid">${s.cards.map(tileHtml).join('')}</div>`,
              )
              .join('')
          : `<p class="hint">No promos in this filter.</p>`
      }
    </section>
  `;

  root.querySelectorAll('[data-promo-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.promoFilter = btn.dataset.promoFilter;
      renderView();
    });
  });
  root.querySelectorAll('[data-promo-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.promoGroup = btn.dataset.promoGroup;
      renderView();
    });
  });
  root.querySelectorAll('[data-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openCardModal(btn.dataset.open, { preferIconic: false });
    });
  });
}

/* ========== Iconics gallery ========== */

function renderIconics(root) {
  const all = listIconicCards(state.cards);
  const ownFilter = state.iconicFilter || 'all';
  const sourceFilter = state.iconicSource || 'all';
  const betaOwned = all.filter(
    (c) => (getOwn(state.ownership, c.id).beta_iconic_copies || 0) > 0,
  ).length;
  const retailOwned = all.filter(
    (c) => (getOwn(state.ownership, c.id).retail_iconic_copies || 0) > 0,
  ).length;
  const eitherOwned = all.filter(
    (c) => ownedIconicCount(getOwn(state.ownership, c.id)) > 0,
  ).length;
  const totalSlots = all.length * 2;
  const slotOwned = betaOwned + retailOwned;
  const pct = totalSlots ? Math.round((slotOwned / totalSlots) * 100) : 0;

  const laneCount = (o, source) =>
    source === 'beta' ? o.beta_iconic_copies || 0 : o.retail_iconic_copies || 0;

  const filterLane = (source) =>
    all.filter((c) => {
      const n = laneCount(getOwn(state.ownership, c.id), source);
      if (ownFilter === 'owned') return n > 0;
      if (ownFilter === 'missing') return n <= 0;
      return true;
    });

  const betaList = filterLane('beta');
  const retailList = filterLane('retail');
  const showBeta = sourceFilter === 'all' || sourceFilter === 'beta';
  const showRetail = sourceFilter === 'all' || sourceFilter === 'retail';

  const tileHtml = (c, source) => {
    const o = getOwn(state.ownership, c.id);
    const n = laneCount(o, source);
    const owned = n > 0;
    const label = ICONIC_SOURCE_LABELS[source];
    const title = ICONIC_SOURCE_TITLES[source];
    const art =
      imageForCard(c.id, { iconic: true, iconicSource: source }) ||
      imageForCard(c.id, { iconic: false });
    const artUrl = art?.url || '';
    const band = c.band || '';
    return `
      <article class="iconic-tile ${owned ? 'owned' : 'missing'} band-${band}" data-card-id="${c.id}">
        <button type="button" class="iconic-tile-art" data-open="${c.id}" data-iconic-source="${source}" title="${escapeHtml(c.name)} (${escapeHtml(title)})">
          ${
            artUrl
              ? `<img src="${artUrl}" alt="${escapeHtml(c.name)} (${escapeHtml(label)})" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
              : `<span class="iconic-tile-ph">No art</span>`
          }
          <span class="iconic-tile-badge">${owned ? `×${n}${label}` : label}</span>
        </button>
        <div class="iconic-tile-meta">
          <span class="iconic-tile-num">${escapeHtml(c.number)}</span>
          <span class="iconic-tile-name">${escapeHtml(c.name)}</span>
          <span class="iconic-tile-sub">${escapeHtml(c.rarity)} · ${escapeHtml(band)} · ${escapeHtml(label)}${n > 1 ? ` ×${n}` : ''}</span>
          <button type="button" class="iconic-btn ${owned ? 'on' : ''}" data-toggle-a="${c.id}" data-iconic-source="${source}" title="Toggle ${escapeHtml(title)} (0↔1; open card for more copies)">${escapeHtml(label)}</button>
        </div>
      </article>`;
  };

  const sectionHtml = (source, cards, headerClass) => {
    const label = source === 'beta' ? 'Beta Iconics · Aβ' : 'Retail Iconics · AR';
    const hint =
      source === 'beta'
        ? 'Welcome to Night City Beta Iconic A printings'
        : 'Retail / kit Iconic A printings';
    const ownedN = source === 'beta' ? betaOwned : retailOwned;
    return `
      <div class="band-header ${headerClass}">${escapeHtml(label)} · ${ownedN}/${all.length} · showing ${cards.length}</div>
      <p class="hint">${escapeHtml(hint)}</p>
      ${
        cards.length
          ? `<div class="iconic-grid">${cards.map((c) => tileHtml(c, source)).join('')}</div>`
          : `<p class="hint">No Iconics in this filter.</p>`
      }`;
  };

  root.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Iconic alt arts · MS01 · Aβ / AR</p>
          <h2>${slotOwned} / ${totalSlots} Iconic printings</h2>
          <p class="muted">${pct}% of Aβ+AR slots · Aβ ${betaOwned}/${all.length} · AR ${retailOwned}/${all.length} · ${eitherOwned} identities with any A · tap ${ICONIC_SOURCE_LABELS.beta}/${ICONIC_SOURCE_LABELS.retail} for 0↔1</p>
        </div>
        <div class="progress-track iconic-head-track">
          <div class="progress-fill" style="width:${pct}%;background:var(--cp-danger)"></div>
        </div>
      </header>
      <p class="hint no-print"><strong>Aβ</strong> = Beta Iconic · <strong>AR</strong> = Retail Iconic. Artwork follows the printing source when available; retail falls back to Beta Iconic, then base. Open a card for multi-copy counts.</p>
      <div class="toolbar no-print">
        <div class="seg" role="group" aria-label="Iconic ownership filter">
          ${['all', 'owned', 'missing']
            .map(
              (f) =>
                `<button type="button" class="seg-btn ${ownFilter === f ? 'on' : ''}" data-iconic-filter="${f}">${
                  f === 'all' ? 'All' : f === 'owned' ? 'Owned' : 'Missing'
                }</button>`,
            )
            .join('')}
        </div>
        <div class="seg" role="group" aria-label="Iconic source filter">
          ${[
            ['all', 'Beta + Retail'],
            ['beta', 'Beta Aβ'],
            ['retail', 'Retail AR'],
          ]
            .map(
              ([f, label]) =>
                `<button type="button" class="seg-btn ${sourceFilter === f ? 'on' : ''}" data-iconic-source-filter="${f}">${label}</button>`,
            )
            .join('')}
        </div>
      </div>
      ${showBeta ? sectionHtml('beta', betaList, 'yellow') : ''}
      ${showRetail ? sectionHtml('retail', retailList, 'blue') : ''}
      ${!showBeta && !showRetail ? `<p class="hint">No Iconics in this filter.</p>` : ''}
    </section>
  `;

  root.querySelectorAll('[data-iconic-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.iconicFilter = btn.dataset.iconicFilter;
      renderView();
    });
  });
  root.querySelectorAll('[data-iconic-source-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.iconicSource = btn.dataset.iconicSourceFilter;
      renderView();
    });
  });
  root.querySelectorAll('[data-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openCardModal(btn.dataset.open, {
        preferIconic: true,
        iconicSource: btn.dataset.iconicSource,
      });
    });
  });
  root.querySelectorAll('[data-toggle-a]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleIconic(btn.dataset.toggleA, btn.dataset.iconicSource || 'beta');
    });
  });
}

/* ========== Checklist ========== */

function checklistMatchesFilters(c, { ignoreQuery = false, ignoreTag = false } = {}) {
  const { q, tag, type, set, missing, underPlayset, underSix } = state.filter;
  if (set === 'MS01' && c.set_code !== 'MS01') return false;
  if (set === 'showcase' && c.set_code !== 'showcase') return false;
  if (set === NCB_SET_CODE && c.set_code !== NCB_SET_CODE) return false;
  if (set === NCS_SET_CODE && c.set_code !== NCS_SET_CODE) return false;
  if (type !== 'all' && c.type !== type) return false;
  const owned = ownedBaseCount(getOwn(state.ownership, c.id));
  if (missing && owned > 0) return false;
  if (underPlayset && owned >= BINDER_PLAYSET) return false;
  if (underSix && owned >= 6) return false;
  if (!ignoreTag && tag && !cardHasTag(c, tag)) return false;
  if (ignoreQuery) return true;
  const query = (q || '').trim().toLowerCase();
  if (!query) return true;
  if (cardMatchesQuery(c, query)) return true;
  if (c.artist && c.artist.toLowerCase().includes(query)) return true;
  if (slotLabel(c).toLowerCase().includes(query)) return true;
  return false;
}

function filteredCards() {
  return state.cards.filter((c) => checklistMatchesFilters(c));
}

function renderChecklist(root) {
  const list = filteredCards();
  const activeTag = state.filter.tag || '';
  const tagPool = state.cards.filter((c) =>
    checklistMatchesFilters(c, { ignoreQuery: true, ignoreTag: true }),
  );
  const tagStats = tagsInEntries(tagPool);
  let lastBand = null;
  let lastSet = null;
  const rows = [];

  for (const c of list) {
    if (c.set_code === 'showcase' && lastSet !== 'showcase') {
      rows.push(`<div class="band-header showcase">Showcase extras · Kickstarter / promo / starter (not MS01)</div>`);
      lastSet = 'showcase';
      lastBand = null;
    } else if (c.set_code === NCB_SET_CODE && lastSet !== NCB_SET_CODE) {
      rows.push(`<div class="band-header showcase">Night City Brawl · Season 1 Nova (18)</div>`);
      lastSet = NCB_SET_CODE;
      lastBand = null;
    } else if (c.set_code === NCS_SET_CODE && lastSet !== NCS_SET_CODE) {
      rows.push(`<div class="band-header showcase">Night City Showdown · Season 1 (5)</div>`);
      lastSet = NCS_SET_CODE;
      lastBand = null;
    } else if (c.set_code === 'MS01' && c.band && c.band !== lastBand) {
      const labels = {
        red: 'Red band · 001–035',
        yellow: 'Yellow band · 036–070',
        green: 'Green band · 071–105',
        blue: 'Blue band · 106–140',
      };
      rows.push(`<div class="band-header ${c.band}">${labels[c.band]}</div>`);
      lastBand = c.band;
      lastSet = 'MS01';
    }

    const o = getOwn(state.ownership, c.id);
    const complete = ownedBaseCount(o) >= BINDER_PLAYSET;
    const p = state.prices[c.id] || {};
    const price = o.price_override_usd != null ? o.price_override_usd : p.base;
    const home = cardHome(c);
    const tags = cardTags(c);
    const tagLine = tags.length
      ? ` · ${tags.map((t) => escapeHtml(t.toUpperCase())).join(' · ')}`
      : '';

    rows.push(`
      <div class="card-row ${complete ? 'complete' : ''}" data-id="${c.id}">
        ${htmlCopyControls(c, state.ownership, { prefix: 'copy' })}
        <div class="card-id">${escapeHtml(c.number)}</div>
        <div class="card-main">
          <div class="name">${escapeHtml(c.name)}<span class="home-tag ${home}">${home}</span>${c.notes ? ' <span class="notes-flag" title="' + escapeHtml(c.notes) + '">*</span>' : ''}</div>
          <div class="meta">${c.type} · ${c.rarity}${c.eurodollars != null ? ` · E$${c.eurodollars}` : ''}${c.artist ? ` · ${escapeHtml(c.artist)}` : ''}${tagLine}</div>
        </div>
        <div class="card-side">
          <span class="price">${price != null ? money(price) : '—'}</span>
          <span>${home === 'vault' && c.type === 'Legend' ? 'Vault playset' : slotLabel(c)}</span>
        </div>
      </div>
    `);
  }

  root.innerHTML = `
    <section class="panel checklist-panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Collector order · colour tree</p>
          <h2>Set checklist</h2>
          <p class="muted print-only">CYBERPUNK TCG — Welcome to Night City (Beta) · MS01 checklist · 1–3 binder · regular + B up to ${MAX_COPIES} each · A = Iconic</p>
        </div>
        <div class="no-print" style="display:flex;gap:0.4rem;flex-wrap:wrap">
          <button type="button" class="btn primary" id="print-btn">Print checklist</button>
        </div>
      </header>

      <div class="toolbar no-print">
        <input type="search" id="filter-q" placeholder="Search name, number, tag (MERC, ARASAKA…)" value="${escapeHtml(state.filter.q)}" />
        <select id="filter-type">
          <option value="all">All types</option>
          ${['Legend', 'Unit', 'Gear', 'Program'].map((t) => `<option value="${t}" ${state.filter.type === t ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <select id="filter-set">
          <option value="MS01" ${state.filter.set === 'MS01' ? 'selected' : ''}>MS01 set</option>
          <option value="showcase" ${state.filter.set === 'showcase' ? 'selected' : ''}>Showcase extras</option>
          <option value="${NCB_SET_CODE}" ${state.filter.set === NCB_SET_CODE ? 'selected' : ''}>Night City Brawl</option>
          <option value="${NCS_SET_CODE}" ${state.filter.set === NCS_SET_CODE ? 'selected' : ''}>Night City Showdown</option>
          <option value="all" ${state.filter.set === 'all' ? 'selected' : ''}>All cards</option>
        </select>
        <label style="display:flex;align-items:center;gap:0.35rem;font-size:0.85rem;color:var(--muted)">
          <input type="checkbox" id="filter-missing" ${state.filter.missing ? 'checked' : ''} />
          Missing only
        </label>
        <label style="display:flex;align-items:center;gap:0.35rem;font-size:0.85rem;color:var(--muted)" title="Regular + B/W stamps under binder playset of ${BINDER_PLAYSET}">
          <input type="checkbox" id="filter-under-playset" ${state.filter.underPlayset ? 'checked' : ''} />
          Under playset (&lt;${BINDER_PLAYSET})
        </label>
        <label style="display:flex;align-items:center;gap:0.35rem;font-size:0.85rem;color:var(--muted)" title="Regular + B/W stamps under 6 copies">
          <input type="checkbox" id="filter-under-six" ${state.filter.underSix ? 'checked' : ''} />
          Under 6
        </label>
        ${
          activeTag || (state.filter.q || '').trim()
            ? `<button type="button" class="btn ghost" id="filter-clear-tags">Clear search/tag</button>`
            : ''
        }
      </div>
      ${
        tagStats.length
          ? `<div class="deck-tag-chips no-print" role="group" aria-label="Filter by classification tag">
          ${tagStats
            .map(
              ({ tag, count }) =>
                `<button type="button" class="seg-btn deck-tag-chip ${activeTag === tag ? 'on' : ''}" data-checklist-tag="${escapeHtml(tag)}" title="${escapeHtml(tag)} · ${count} in view">${escapeHtml(tag.toUpperCase())}<span class="deck-tag-count">${count}</span></button>`,
            )
            .join('')}
        </div>`
          : ''
      }

      <div class="checklist-body">${rows.join('') || '<p class="muted">No cards match.</p>'}</div>
    </section>
  `;

  const syncFilters = () => {
    state.filter.q = document.querySelector('#filter-q')?.value || '';
    state.filter.type = document.querySelector('#filter-type')?.value || 'all';
    state.filter.set = document.querySelector('#filter-set')?.value || 'MS01';
    state.filter.missing = Boolean(document.querySelector('#filter-missing')?.checked);
    state.filter.underPlayset = Boolean(
      document.querySelector('#filter-under-playset')?.checked,
    );
    state.filter.underSix = Boolean(document.querySelector('#filter-under-six')?.checked);
    renderChecklist(root);
  };

  document.querySelector('#filter-q')?.addEventListener('input', () => {
    state.filter.q = document.querySelector('#filter-q').value;
    // debounce light: re-render on change end via input is fine for 150 cards
    renderChecklist(root);
    const input = document.querySelector('#filter-q');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  });
  document.querySelector('#filter-type')?.addEventListener('change', syncFilters);
  document.querySelector('#filter-set')?.addEventListener('change', syncFilters);
  document.querySelector('#filter-missing')?.addEventListener('change', syncFilters);
  document.querySelector('#filter-under-playset')?.addEventListener('change', syncFilters);
  document.querySelector('#filter-under-six')?.addEventListener('change', syncFilters);
  document.querySelector('#filter-clear-tags')?.addEventListener('click', () => {
    state.filter.q = '';
    state.filter.tag = '';
    renderChecklist(root);
  });
  root.querySelectorAll('[data-checklist-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.checklistTag || '';
      state.filter.tag = state.filter.tag === tag ? '' : tag;
      renderChecklist(root);
    });
  });
  document.querySelector('#print-btn')?.addEventListener('click', () => window.print());

  bindCopyControls(root, { prefix: 'copy' });
  root.querySelectorAll('.card-row .card-main').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.closest('[data-id]')?.dataset.id;
      if (!id) return;
      openCardModal(id, { preferIconic: false });
    });
  });
}

/* ========== Binder ========== */

function renderBinderView(root) {
  renderBinder(root, state, {
    setMode: (mode) => {
      const next = mode === 'vault' ? 'vault' : 'street';
      const enteringStreet = next === 'street' && state.binderMode !== 'street';
      state.binderMode = next;
      const max = state.binderMode === 'vault' ? VAULT_PAGES : STREET_PAGES;
      if (enteringStreet) {
        state.binderPage = 1;
      } else {
        state.binderPage = Math.min(max, Math.max(1, state.binderPage || 1));
      }
      renderView();
    },
    setPage: (n) => {
      state.binderPage = n;
      renderView();
    },
    openCard: (id, opts = {}) => openCardModal(id, opts),
  });
}

/* ========== Wanted (β/R gaps + AU singles) ========== */

function listingMoney(listing) {
  return formatListingPrice(
    listing,
    state.settings.display_currency,
    state.fx?.rate || FALLBACK_USD_AUD,
  );
}

function htmlWantedOffers(offers) {
  if (!offers?.length) {
    return `<span class="muted wanted-none">No AU listing</span>`;
  }
  return `<ul class="wanted-offers">${offers
    .map((o) => {
      const seller = SELLER_META[o.seller_id]?.name || o.seller_id;
      const stock = o.available ? 'in stock' : 'sold out';
      const cls = o.available ? 'wanted-offer' : 'wanted-offer sold';
      return `<li class="${cls}">
        <a href="${escapeHtml(o.url)}" target="_blank" rel="noopener" title="${escapeHtml(o.title)}">${escapeHtml(seller)}</a>
        <span class="wanted-price">${listingMoney(o)}</span>
        <span class="muted">${stock}</span>
      </li>`;
    })
    .join('')}</ul>`;
}

function htmlFetchOffer(offer) {
  if (!offer) return `<span class="muted wanted-none">No Fetch listing</span>`;
  const condition = fetchConditionLabel(offer.condition);
  const stock = offer.available ? condition || 'in stock' : 'no listing';
  return `<ul class="wanted-offers"><li class="wanted-offer${offer.available ? '' : ' sold'}">
    <a href="${escapeHtml(offer.url)}" target="_blank" rel="noopener">Fetch</a>
    <span class="wanted-price">${offer.available ? listingMoney(offer) : '—'}</span>
    <span class="muted">${escapeHtml(stock)}</span>
  </li></ul>`;
}

function ensureFetchMarket() {
  if (state.fetchMarket.status === 'loading' || state.fetchMarket.status === 'error') return;
  if (state.fetchMarket.printings?.length) return;
  refreshFetchMarket();
}

async function refreshFetchMarket() {
  if (state.fetchMarket.status === 'loading') return;
  state.fetchMarket = { ...state.fetchMarket, status: 'loading', error: null };
  if (state.view === 'wanted') renderView();
  try {
    const payload = await loadFetchCatalog();
    state.fetchMarket = { ...payload, status: 'ready', error: null };
    const listed = payload.printings.filter((row) => row.bestListingPrice != null).length;
    toast(`Fetch updated · ${listed} listings`);
  } catch (err) {
    state.fetchMarket = {
      ...state.fetchMarket,
      status: 'error',
      error: err.message || 'Fetch failed',
    };
    toast(state.fetchMarket.error);
  }
  if (state.view === 'wanted') renderView();
}

async function onRefreshSellerStock() {
  if (state.stockRefreshing) return;
  state.stockRefreshing = true;
  renderView();
  toast('Refreshing AU singles stock…');
  try {
    const { stock, error, warning } = await refreshSellerStock(state.cards);
    state.sellerStock = stock;
    if (error) toast(error);
    else {
      const n = stock.listings.filter((l) => l.available).length;
      toast(
        warning
          ? `Stock updated · ${n} in stock · ${warning}`
          : `Stock updated · ${n} in-stock listings`,
      );
    }
  } catch (err) {
    toast(err.message || String(err));
  } finally {
    state.stockRefreshing = false;
    renderView();
  }
}

function wantedThreshold(filter) {
  let threshold = 1;
  if (filter?.underPlayset) threshold = Math.max(threshold, BINDER_PLAYSET);
  if (filter?.underSix) threshold = Math.max(threshold, 6);
  return threshold;
}

function openWantedForDeckGaps(deck, missingLines) {
  const ids = [...new Set((missingLines || []).map((l) => l.id).filter(Boolean))];
  state.wantedFocusIds = ids.length ? ids : null;
  state.wantedFocusLabel = deck
    ? `${deck.rank}. ${deck.name} · ${ids.length} card${ids.length === 1 ? '' : 's'} short`
    : null;
  state.wantedFilter = {
    ...state.wantedFilter,
    q: '',
    edition: 'all',
    underPlayset: true,
    underSix: false,
    inStockOnly: false,
  };
  state.view = 'wanted';
  renderShell();
}

function clearWantedFocus() {
  state.wantedFocusIds = null;
  state.wantedFocusLabel = null;
  renderView();
}

function htmlDeckColorWallet(wallet, { compact = false } = {}) {
  const parts = wallet?.parts || [];
  if (!parts.length) return '';
  const chips = parts
    .map(
      (p) =>
        `<span class="deck-color band-${escapeHtml(p.band)}" title="${escapeHtml(p.band)} colour-tree">${escapeHtml(String(p.qty))}<span class="deck-color-label">${escapeHtml(p.band)}</span></span>`,
    )
    .join('');
  return `<div class="deck-colors ${compact ? 'compact' : ''}" aria-label="Deck colour wallet">${chips}</div>`;
}

function renderDecks(root) {
  const decks = resolveMetaDecks(state.cards);
  const selected = state.selectedDeckId
    ? decks.find((d) => d.id === state.selectedDeckId)
    : null;

  if (selected) {
    const completion = deckCompletion(state.ownership, selected.entries);
    const groups = metaEntryGroups(selected.entries);
    const listNote =
      selected.listStatus === 'full'
        ? 'Published full list'
        : 'Core shell · staples + Legends (not a full invented 40)';
    const ranked = !selected.community && selected.rank != null;
    const sharePct =
      selected.share != null
        ? `${Math.round(selected.share * 1000) / 10}% share`
        : null;
    const galleryBit =
      selected.galleryRank != null ? `Gallery #${selected.galleryRank}` : null;
    const eyebrow = selected.featured
      ? 'Decks · EOR Chicago · 1st of 1,715 · 13-1-1'
      : ranked
      ? [
          'Decks',
          galleryBit,
          `Contender #${selected.rank}`,
          `Tier ${selected.tier}`,
          `score ${selected.score}`,
          sharePct,
        ]
          .filter(Boolean)
          .join(' · ')
      : ['Decks', galleryBit || 'Community', selected.author || 'shared list']
          .filter(Boolean)
          .join(' · ');

    const deckQ = state.deckCardQ || '';
    const deckTag = state.deckTag || '';
    const entryVisible = (entry) => {
      const c = entry.card;
      if (!c) return false;
      if (deckTag && !cardHasTag(c, deckTag)) return false;
      return cardMatchesQuery(c, deckQ);
    };
    const filterEntries = (entries) => (entries || []).filter(entryVisible);
    const deckTagStats = tagsInEntries(selected.entries);
    const shownCount =
      filterEntries(groups.legends).length +
      groups.mainByType.reduce((n, g) => n + filterEntries(g.entries).length, 0) +
      filterEntries(groups.side).length;

    const tile = (entry, line) => {
      const c = entry.card;
      const short = line?.short || 0;
      const owned = line?.owned || 0;
      const need = entry.qty;
      const done = short <= 0;
      const band = cardBand(c) || 'neutral';
      const art = imageForCard(c.id, { iconic: false });
      const artUrl = art?.url || '';
      const tags = cardTags(c);
      const tagLine = tags.length
        ? tags.map((t) => escapeHtml(t.toUpperCase())).join(' · ')
        : '';
      return `
        <article class="iconic-tile ${done ? 'owned' : 'missing'} band-${band}" data-card-id="${c.id}">
          <button type="button" class="iconic-tile-art" data-open="${c.id}" title="${escapeHtml(c.name)}">
            ${
              artUrl
                ? `<img src="${escapeHtml(artUrl)}" alt="${escapeHtml(c.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
                : `<span class="iconic-tile-ph">No art</span>`
            }
            <span class="iconic-tile-qty" title="Need ${need} · own ${owned}">${owned}/${need}</span>
          </button>
          <div class="iconic-tile-meta">
            <span class="iconic-tile-num">${escapeHtml(c.number)}</span>
            <span class="iconic-tile-name">${escapeHtml(c.name)}</span>
            <span class="iconic-tile-sub">${escapeHtml(c.type)} · ${
              short > 0 ? `need ${short} more` : 'complete'
            }${tagLine ? ` · ${tagLine}` : ''}</span>
          </div>
        </article>`;
    };

    const lineById = Object.fromEntries(completion.lines.map((l) => [l.id, l]));
    const sectionHtml = (title, entries) => {
      const shown = filterEntries(entries);
      if (!shown.length) return '';
      return `
        <div class="ops-section">
          <div class="ops-section-head">
            <h3>${escapeHtml(title)}</h3>
            <p class="muted">${shown.length}${shown.length !== entries.length ? ` / ${entries.length}` : ''} card${shown.length === 1 ? '' : 's'}</p>
          </div>
          <div class="iconic-grid ops-reveal-grid">
            ${shown.map((e) => tile(e, lineById[e.id])).join('')}
          </div>
        </div>`;
    };

    root.innerHTML = `
      <section class="panel decks-panel">
        <header class="panel-head">
          <div>
            <p class="eyebrow">${escapeHtml(eyebrow)}</p>
            <h2>${escapeHtml(selected.name)}</h2>
            <p class="muted">${escapeHtml(selected.archetype)} · ${escapeHtml(listNote)} · owned ${completion.owned}/${completion.required} (${completion.pct}%)</p>
            ${htmlDeckColorWallet(selected.colorWallet)}
          </div>
          <div class="panel-head-actions no-print">
            <button type="button" class="btn ghost" id="decks-back">All decks</button>
            ${
              completion.missing.length
                ? `<button type="button" class="btn primary" id="deck-wanted">Find ${completion.missing.length} gap${completion.missing.length === 1 ? '' : 's'} in Wanted</button>`
                : `<button type="button" class="btn" disabled>List complete</button>`
            }
          </div>
        </header>
        <p class="deck-plan">${escapeHtml(selected.plan)}</p>
        <p class="deck-why">${escapeHtml(selected.why)}</p>
        ${
          selected.strategy ||
          selected.combos ||
          selected.powerInsight ||
          (selected.strategyDetail && selected.strategyDetail.length)
            ? `<div class="deck-strategy ops-section">
          <div class="ops-section-head"><h3>How to win</h3></div>
          ${selected.powerInsight ? `<p class="deck-power">${escapeHtml(selected.powerInsight)}</p>` : ''}
          ${selected.strategy ? `<p class="deck-strategy-body">${escapeHtml(selected.strategy)}</p>` : ''}
          ${selected.combos ? `<p class="deck-combos"><span class="deck-combos-label">Key combos</span> ${escapeHtml(selected.combos)}</p>` : ''}
          ${
            Array.isArray(selected.strategyDetail) && selected.strategyDetail.length
              ? `<div class="deck-strategy-detail">${selected.strategyDetail
                  .map((s) => {
                    const paras = String(s.body || '')
                      .split(/\n\n+/)
                      .filter(Boolean)
                      .map((p) => `<p>${escapeHtml(p)}</p>`)
                      .join('');
                    const steps =
                      Array.isArray(s.steps) && s.steps.length
                        ? `<ol class="deck-strategy-steps">${s.steps
                            .map((step) => `<li>${escapeHtml(step)}</li>`)
                            .join('')}</ol>`
                        : '';
                    return `
                <section class="deck-strategy-block">
                  <h4>${escapeHtml(s.title)}</h4>
                  ${paras}
                  ${steps}
                </section>`;
                  })
                  .join('')}</div>`
              : ''
          }
        </div>`
            : ''
        }
        <p class="hint no-print">Sources: ${(selected.sources || [])
          .map(
            (s) =>
              `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.label)}</a> (${escapeHtml(s.asOf)})`,
          )
          .join(' · ')}. Tap a card for ownership. Colour wallet = Ops colour-tree bands (Legends + main).</p>
        <div class="deck-progress">
          <div class="progress-track"><div class="progress-fill" style="width:${completion.pct}%"></div></div>
          <span class="muted">${completion.uniqueComplete}/${completion.unique} unique lines filled · ${completion.missing.reduce((n, m) => n + m.short, 0)} copies short</span>
        </div>
        <div class="toolbar deck-card-toolbar no-print">
          <label class="deck-card-search">
            <span class="sr-only">Search deck cards</span>
            <input type="search" id="deck-card-q" placeholder="Search name or tag (MERC, ARASAKA…)" value="${escapeHtml(deckQ)}" autocomplete="off" />
          </label>
          ${
            deckTag || deckQ
              ? `<button type="button" class="btn ghost" id="deck-card-clear">Clear</button>`
              : ''
          }
          <span class="muted deck-card-shown">${shownCount} shown</span>
        </div>
        ${
          deckTagStats.length
            ? `<div class="deck-tag-chips no-print" role="group" aria-label="Filter by classification tag">
            ${deckTagStats
              .map(
                ({ tag, count }) =>
                  `<button type="button" class="seg-btn deck-tag-chip ${deckTag === tag ? 'on' : ''}" data-deck-tag="${escapeHtml(tag)}" title="${escapeHtml(tag)} · ${count} in list">${escapeHtml(tag.toUpperCase())}<span class="deck-tag-count">${count}</span></button>`,
              )
              .join('')}
          </div>`
            : ''
        }
        ${sectionHtml('Legends', groups.legends)}
        ${groups.mainByType.map((g) => sectionHtml(`Main · ${g.type}`, g.entries)).join('')}
        ${groups.side.length ? sectionHtml('Sideboard', groups.side) : ''}
        ${
          shownCount === 0
            ? `<p class="hint">No cards match ${deckTag ? `tag ${escapeHtml(deckTag.toUpperCase())}` : 'that search'}.</p>`
            : ''
        }
      </section>
    `;

    document.querySelector('#decks-back')?.addEventListener('click', () => {
      state.selectedDeckId = null;
      state.deckCardQ = '';
      state.deckTag = '';
      renderView();
    });
    document.querySelector('#deck-wanted')?.addEventListener('click', () => {
      openWantedForDeckGaps(selected, completion.missing);
    });
    const qInput = document.querySelector('#deck-card-q');
    qInput?.addEventListener('input', () => {
      state.deckCardQ = qInput.value;
      renderView();
      const again = document.querySelector('#deck-card-q');
      if (again) {
        again.focus();
        const len = again.value.length;
        again.setSelectionRange(len, len);
      }
    });
    document.querySelector('#deck-card-clear')?.addEventListener('click', () => {
      state.deckCardQ = '';
      state.deckTag = '';
      renderView();
    });
    root.querySelectorAll('[data-deck-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.deckTag || '';
        state.deckTag = state.deckTag === tag ? '' : tag;
        renderView();
      });
    });
    root.querySelectorAll('[data-open]').forEach((el) => {
      el.addEventListener('click', () => openCardModal(el.dataset.open));
    });
    return;
  }

  const deckRow = (deck) => {
    const completion = deckCompletion(state.ownership, deck.entries);
    const legends = deck.entries
      .filter((e) => e.role === 'legend')
      .map((e) => e.card?.name || e.id)
      .join(' · ');
    const listBadge = deck.listStatus === 'full' ? 'Full list' : 'Core shell';
    const metaLine = deck.community
      ? `${escapeHtml(deck.archetype)} · ${escapeHtml(listBadge)} · by ${escapeHtml(deck.author || 'community')}`
      : `${escapeHtml(deck.archetype)} · ${escapeHtml(listBadge)} · score ${deck.score}${
          deck.share != null ? ` · ${Math.round(deck.share * 1000) / 10}% share` : ''
        }`;
    const rankLabel =
      deck.galleryRank != null ? `#${deck.galleryRank}` : deck.community ? '★' : `#${deck.rank}`;
    const tierHtml = deck.featured
      ? `<span class="deck-tier tier-champion">1st</span>`
      : deck.community
      ? `<span class="deck-tier tier-community">COM</span>`
      : `<span class="deck-tier tier-${deck.tier}">T${deck.tier}</span>`;
    return `
      <button type="button" class="deck-row" data-deck-id="${escapeHtml(deck.id)}">
        <span class="deck-rank">${rankLabel}</span>
        ${tierHtml}
        <span class="deck-main">
          <strong>${escapeHtml(deck.name)}</strong>
          <span class="muted">${metaLine}</span>
          ${htmlDeckColorWallet(deck.colorWallet, { compact: true })}
          <span class="deck-plan-line">${escapeHtml(deck.plan)}</span>
          ${
            deck.powerInsight
              ? `<span class="deck-power-line muted">${escapeHtml(deck.powerInsight)}</span>`
              : ''
          }
          <span class="deck-legends muted">${escapeHtml(legends)}</span>
        </span>
        <span class="deck-pct">
          <span class="deck-pct-num">${completion.pct}%</span>
          <span class="muted">${completion.owned}/${completion.required}</span>
          <span class="progress-track"><span class="progress-fill" style="width:${completion.pct}%"></span></span>
        </span>
      </button>`;
  };

  const byGallery = decks
    .slice()
    .sort(
      (a, b) =>
        (a.galleryRank ?? 999) - (b.galleryRank ?? 999) ||
        String(a.name).localeCompare(String(b.name)),
    );
  const powerBoard = byGallery
    .map((d) => {
      const tag = d.community ? 'community' : `Contender #${d.rank}`;
      return `
        <button type="button" class="deck-power-chip" data-deck-id="${escapeHtml(d.id)}">
          <span class="deck-power-chip-rank">#${d.galleryRank ?? '—'}</span>
          <span class="deck-power-chip-body">
            <strong>${escapeHtml(d.name)}</strong>
            <span class="muted">${escapeHtml(tag)} · ${escapeHtml(d.archetype)}</span>
          </span>
        </button>`;
    })
    .join('');

  const ranked = decks
    .filter((d) => !d.community)
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map(deckRow)
    .join('');
  const community = decks
    .filter((d) => d.community)
    .slice()
    .sort(
      (a, b) =>
        (b.featured === true) - (a.featured === true) ||
        (a.galleryRank ?? 999) - (b.galleryRank ?? 999),
    )
    .map(deckRow)
    .join('');
  const champion = decks.find((d) => d.featured);

  root.innerHTML = `
    <section class="panel decks-panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Decks · Standard top 10 · snapshot ${escapeHtml(META_SNAPSHOT.asOf)}</p>
          <h2>Prebuilt gallery</h2>
          <p class="muted">${META_DECKS.length} Contender-ranked · ${COMMUNITY_DECKS.length} community lists · gallery power rank 1–${byGallery.length}</p>
        </div>
      </header>
      ${
        champion
          ? `<button type="button" class="deck-row deck-champion" data-deck-id="${escapeHtml(champion.id)}">
        <span class="deck-rank">1st</span>
        <span class="deck-tier tier-champion">EOR</span>
        <span class="deck-main">
          <strong>${escapeHtml(champion.name)}</strong>
          <span class="muted">Ryan Miles · Chicago · 13-1-1 · 1,715 players · playbook inside</span>
          <span class="deck-plan-line">${escapeHtml(champion.plan)}</span>
        </span>
        <span class="deck-pct"><span class="deck-pct-num">Open</span></span>
      </button>`
          : ''
      }
      <p class="hint deck-caveat">${escapeHtml(META_SNAPSHOT.caveat)}</p>
      <p class="hint muted">${escapeHtml(META_SNAPSHOT.popularNote)}</p>
      <div class="ops-section deck-power-board">
        <div class="ops-section-head">
          <h3>Gallery power ranking</h3>
          <p class="muted">${escapeHtml(GALLERY_RANKING_NOTE)}</p>
        </div>
        <div class="deck-power-grid">
          ${powerBoard}
        </div>
      </div>
      <div class="deck-list ops-reveal">
        ${ranked}
      </div>
      <div class="ops-section deck-community">
        <div class="ops-section-head">
          <h3>Community lists</h3>
          <p class="muted">Shared Standard lists · colour wallet uses Ops colour-tree bands</p>
        </div>
        <div class="deck-list">
          ${community}
        </div>
      </div>
    </section>
  `;

  root.querySelectorAll('[data-deck-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedDeckId = btn.dataset.deckId;
      state.deckCardQ = '';
      state.deckTag = '';
      renderView();
    });
  });
}

function renderWanted(root) {
  ensureFetchMarket();
  const f = state.wantedFilter;
  const threshold = wantedThreshold(f);
  const gaps = computeWanted(state.cards, state.ownership, state.settings, {
    threshold,
  });
  const offerIndex = indexOffers(state.sellerStock.listings);
  const fetchSeller = f.seller === 'fetch';
  let rows = joinWantedWithOffers(gaps, offerIndex, {
    inStockOnly: f.inStockOnly && !fetchSeller && f.seller !== 'all',
    sellerId: fetchSeller ? 'all' : f.seller,
  }).map((row) => ({
    ...row,
    fetchOffer: fetchOfferFor(row.card, row.edition, state.fetchMarket.printings),
  }));
  if (fetchSeller) rows = rows.filter((row) => row.fetchOffer?.available);
  else if (f.inStockOnly && f.seller === 'all') {
    rows = rows.filter((row) => row.inStock.length > 0 || row.fetchOffer?.available);
  }
  if (WANTED_EDITIONS.includes(f.edition)) {
    rows = rows.filter((r) => r.edition === f.edition);
  }
  const focusIds = Array.isArray(state.wantedFocusIds) ? state.wantedFocusIds : null;
  if (focusIds?.length) {
    const set = new Set(focusIds);
    rows = rows.filter((r) => set.has(r.card.id));
  }
  const q = f.q.trim().toLowerCase();
  if (q) {
    rows = rows.filter((r) => {
      const hay = `${r.card.name} ${r.card.number} ${r.card.id} ${r.card.rarity}`.toLowerCase();
      return hay.includes(q);
    });
  }

  const countEd = (ed) => gaps.filter((g) => g.edition === ed).length;
  const betaGaps = countEd('beta');
  const retailGaps = countEd('retail');
  const brawlGaps = countEd('brawl');
  const brawlChampGaps = countEd('brawl_champ');
  const brawlJudgeGaps = countEd('brawl_judge');
  const betaIconicGaps = countEd('beta_iconic');
  const retailIconicGaps = countEd('retail_iconic');
  const bstampGaps = countEd('bstamp');
  const prstampGaps = countEd('prstamp');
  const ksGaps = countEd('ks_promo');
  const withStock = joinWantedWithOffers(gaps, offerIndex, { inStockOnly: true }).length;
  const fetchListed = gaps.filter(
    (gap) => fetchOfferFor(gap.card, gap.edition, state.fetchMarket.printings)?.available,
  ).length;
  const fetchNote =
    state.fetchMarket.status === 'loading'
      ? 'Fetch loading'
      : state.fetchMarket.status === 'error'
        ? 'Fetch unavailable'
        : state.fetchMarket.updatedAt
          ? `Fetch ${fetchListed} listed`
          : 'Fetch not loaded';
  const currency = normalizeDisplayCurrency(state.settings.display_currency);
  const updated = state.sellerStock.updatedAt
    ? (() => {
        try {
          return new Date(state.sellerStock.updatedAt).toLocaleString();
        } catch {
          return String(state.sellerStock.updatedAt);
        }
      })()
    : 'no stock snapshot';
  const sourceNote =
    state.sellerStock.from === 'supabase'
      ? 'live cache'
      : state.sellerStock.from === 'local'
        ? 'local snapshot'
        : 'empty';
  const thresholdNote =
    threshold > 1 ? ` · under ${threshold} of that edition` : ' · missing that edition';

  root.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Wanted · β / R / BRAWL / CHAMP / JUDGE / Aβ / AR / B / W / KS · AU shops + Fetch</p>
          <h2>${rows.length} gap${rows.length === 1 ? '' : 's'}</h2>
          <p class="muted">${betaGaps} β · ${retailGaps} R · ${brawlGaps} BRAWL · ${brawlChampGaps} CHAMP · ${brawlJudgeGaps} JUDGE · ${betaIconicGaps} Aβ · ${retailIconicGaps} AR · ${bstampGaps} B · ${prstampGaps} W · ${ksGaps} KS · ${withStock} with in-stock AU offer · ${escapeHtml(fetchNote)}${thresholdNote} · ${escapeHtml(sourceNote)} · ${escapeHtml(updated)}</p>
        </div>
        <div class="panel-head-actions no-print">
          <button type="button" class="btn" id="refresh-fetch" ${state.fetchMarket.status === 'loading' ? 'disabled' : ''}>
            ${state.fetchMarket.status === 'loading' ? 'Fetching…' : 'Refresh Fetch'}
          </button>
          <button type="button" class="btn primary" id="refresh-stock" ${state.stockRefreshing ? 'disabled' : ''}>
            ${state.stockRefreshing ? 'Refreshing…' : 'Refresh stock'}
          </button>
        </div>
      </header>
      ${
        focusIds?.length
          ? `<p class="hint deck-wanted-focus no-print">Filtered to deck gaps: <strong>${escapeHtml(state.wantedFocusLabel || `${focusIds.length} cards`)}</strong> · under-playset on · <button type="button" class="btn ghost" id="clear-wanted-focus">Clear deck filter</button></p>`
          : ''
      }
      <p class="hint no-print">Shortfalls for <strong>β</strong>, <strong>R</strong>, <strong>BRAWL</strong> / <strong>CHAMP</strong> / <strong>JUDGE</strong> (Night City Brawl), <strong>Aβ</strong>/<strong>AR</strong> Iconics, <strong>B</strong>-stamp, <strong>W</strong> (WTNC) stamp, and <strong>KS</strong> promos (David / Lucy / Rebecca). <strong>Refresh Fetch</strong> loads the lowest Australian listing on Fetch TCG (cached ~12h). Judge stamps are not a separate Fetch printing. <strong>Refresh stock</strong> still pulls the other AU shops.</p>
      <div class="toolbar wanted-filters no-print">
        <input type="search" id="wanted-q" placeholder="Search name, number…" value="${escapeHtml(f.q)}" />
        <select id="wanted-edition">
          <option value="all" ${f.edition === 'all' ? 'selected' : ''}>All editions</option>
          <option value="beta" ${f.edition === 'beta' ? 'selected' : ''}>β Beta</option>
          <option value="retail" ${f.edition === 'retail' ? 'selected' : ''}>R Retail</option>
          <option value="brawl" ${f.edition === 'brawl' ? 'selected' : ''}>BRAWL Nova Rare</option>
          <option value="brawl_champ" ${f.edition === 'brawl_champ' ? 'selected' : ''}>BRAWL CHAMP</option>
          <option value="brawl_judge" ${f.edition === 'brawl_judge' ? 'selected' : ''}>BRAWL JUDGE</option>
          <option value="beta_iconic" ${f.edition === 'beta_iconic' ? 'selected' : ''}>Aβ Iconic Beta</option>
          <option value="retail_iconic" ${f.edition === 'retail_iconic' ? 'selected' : ''}>AR Iconic Retail</option>
          <option value="bstamp" ${f.edition === 'bstamp' ? 'selected' : ''}>B stamp</option>
          <option value="prstamp" ${f.edition === 'prstamp' ? 'selected' : ''}>W WTNC stamp</option>
          <option value="ks_promo" ${f.edition === 'ks_promo' ? 'selected' : ''}>KS Kickstarter promos</option>
        </select>
        <select id="wanted-seller">
          <option value="all" ${f.seller === 'all' ? 'selected' : ''}>All sellers</option>
          <option value="fetch" ${f.seller === 'fetch' ? 'selected' : ''}>Fetch TCG</option>
          ${Object.values(SELLER_META)
            .map(
              (s) =>
                `<option value="${s.id}" ${f.seller === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`,
            )
            .join('')}
        </select>
        <label class="chk" title="Include editions with fewer than ${BINDER_PLAYSET} copies">
          <input type="checkbox" id="wanted-under-playset" ${f.underPlayset ? 'checked' : ''} />
          Under playset (&lt;${BINDER_PLAYSET})
        </label>
        <label class="chk" title="Include editions with fewer than 6 copies">
          <input type="checkbox" id="wanted-under-six" ${f.underSix ? 'checked' : ''} />
          Under 6
        </label>
        <label class="chk">
          <input type="checkbox" id="wanted-instock" ${f.inStockOnly ? 'checked' : ''} />
          In stock only
        </label>
      </div>
      <div class="wanted-shops no-print">
        ${Object.values(SELLER_META)
          .map(
            (s) =>
              `<a class="btn ghost" href="${escapeHtml(s.collectionUrl)}" target="_blank" rel="noopener">${escapeHtml(s.name)} ↗</a>`,
          )
          .join('')}
        <a class="btn ghost" href="${escapeHtml(FETCH_SHOP.url)}" target="_blank" rel="noopener">${escapeHtml(FETCH_SHOP.name)} ↗</a>
      </div>
      <table class="value-table wanted-table">
        <thead>
          <tr>
            <th></th>
            <th>Card</th>
            <th>Need</th>
            <th>Owned</th>
            <th>AU offers (${currency})</th>
            <th>Fetch (${currency})</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows
              .map(({ card, edition, own, offers, fetchOffer }) => {
                const preferIconic =
                  edition === 'beta_iconic' || edition === 'retail_iconic';
                const iconicSource = edition === 'retail_iconic' ? 'retail' : 'beta';
                const thumb =
                  imageForCard(card.id, { iconic: preferIconic, iconicSource }) ||
                  (preferIconic ? imageForCard(card.id, { iconic: false }) : null);
                const need = WANTED_EDITION_LABELS[edition] || edition;
                const showOffers =
                  f.seller !== 'all'
                    ? offers.filter((o) => o.seller_id === f.seller)
                    : offers;
                return `<tr data-open-wanted="${card.id}" data-prefer-iconic="${preferIconic ? '1' : '0'}" data-iconic-source="${iconicSource}">
                  <td class="wanted-thumb">
                    ${
                      thumb?.url
                        ? `<img src="${thumb.url}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
                        : ''
                    }
                  </td>
                  <td>
                    <button type="button" class="linkish wanted-name" data-open-wanted="${card.id}" data-prefer-iconic="${preferIconic ? '1' : '0'}" data-iconic-source="${iconicSource}">${escapeHtml(card.name)}</button><br/>
                    <span class="muted" style="font-family:var(--font-mono);font-size:0.75rem">${escapeHtml(card.number)} · ${escapeHtml(card.rarity)}</span>
                  </td>
                  <td><span class="wanted-need" data-ed="${edition}" title="${escapeHtml(WANTED_EDITION_TITLES[edition] || '')}">${need}</span></td>
                  <td class="muted">${formatOwnOwnedCell(own)}</td>
                  <td>${htmlWantedOffers(showOffers)}</td>
                  <td>${htmlFetchOffer(fetchOffer)}</td>
                </tr>`;
              })
              .join('') ||
            `<tr><td colspan="6" class="muted">No gaps match these filters — either you meet the β / R / Aβ / AR / B / W / KS thresholds, or stock filters hid the rest.</td></tr>`
          }
        </tbody>
      </table>
    </section>
  `;

  const syncFilters = () => {
    state.wantedFilter = {
      q: document.querySelector('#wanted-q')?.value || '',
      edition: document.querySelector('#wanted-edition')?.value || 'all',
      seller: document.querySelector('#wanted-seller')?.value || 'all',
      underPlayset: Boolean(document.querySelector('#wanted-under-playset')?.checked),
      underSix: Boolean(document.querySelector('#wanted-under-six')?.checked),
      inStockOnly: Boolean(document.querySelector('#wanted-instock')?.checked),
    };
    renderWanted(root);
  };

  document.querySelector('#wanted-q')?.addEventListener('input', () => {
    state.wantedFilter.q = document.querySelector('#wanted-q').value;
    renderWanted(root);
  });
  document.querySelector('#wanted-edition')?.addEventListener('change', syncFilters);
  document.querySelector('#wanted-seller')?.addEventListener('change', syncFilters);
  document.querySelector('#wanted-under-playset')?.addEventListener('change', syncFilters);
  document.querySelector('#wanted-under-six')?.addEventListener('change', syncFilters);
  document.querySelector('#wanted-instock')?.addEventListener('change', syncFilters);
  document.querySelector('#refresh-stock')?.addEventListener('click', () => onRefreshSellerStock());
  document.querySelector('#refresh-fetch')?.addEventListener('click', () => refreshFetchMarket());
  document.querySelector('#clear-wanted-focus')?.addEventListener('click', () => clearWantedFocus());
  root.querySelectorAll('[data-open-wanted]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      e.preventDefault();
      openCardModal(el.dataset.openWanted, {
        preferIconic: el.dataset.preferIconic === '1',
        iconicSource: el.dataset.iconicSource,
      });
    });
  });
}

/* ========== Value ========== */

function renderValue(root) {
  const value = computeValue(state.cards, state.ownership, state.prices, state.settings);
  const pricedCount = Object.keys(state.prices).length;
  const currency = normalizeDisplayCurrency(state.settings.display_currency);
  const rate = state.fx?.rate || FALLBACK_USD_AUD;
  const fxNote =
    currency === 'AUD'
      ? state.fx?.fallback
        ? ` · AUD ≈ ${rate.toFixed(4)} × USD (fallback rate)`
        : ` · AUD ${rate.toFixed(4)} × USD${state.fx?.date ? ` · FX ${state.fx.date}` : ''}`
      : '';
  const updated = state.pricesUpdatedAt
    ? typeof state.pricesUpdatedAt === 'string' && state.pricesUpdatedAt.includes('estimate')
      ? state.pricesUpdatedAt
      : (() => {
          try {
            return new Date(state.pricesUpdatedAt).toLocaleString();
          } catch {
            return String(state.pricesUpdatedAt);
          }
        })()
    : 'no price file';

  root.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <div>
          <p class="eyebrow">Collection value · ${currency}</p>
          <h2>${money(value.total)}</h2>
          <p class="muted">TCGPlayer market (USD source)${escapeHtml(fxNote)} · ${escapeHtml(String(updated))} · ${value.priced} owned lines · ${pricedCount} cards priced</p>
        </div>
        <div class="panel-head-actions no-print">
          <div class="currency-toggle" role="group" aria-label="Display currency">
            ${DISPLAY_CURRENCIES.map(
              (code) =>
                `<button type="button" class="btn ${currency === code ? 'primary' : ''}" data-currency="${code}">${code}</button>`,
            ).join('')}
          </div>
          <button type="button" class="btn" id="reload-prices">Reload prices</button>
        </div>
      </header>
      <p class="hint no-print">Uses TCGPlayer market prices from <code>data/card-prices.json</code> (or Supabase <code>card_prices</code> when seeded). Switch USD/AUD for display only — AUD uses a daily mid-market FX rate. With “Value counts all copies” on Ops, regular + B/W-stamp copies multiply base/override, and Iconic A copies multiply Iconic market. Overrides stay in USD. Refresh file: <code>npm run prices:fetch</code>.</p>
      <table class="value-table">
        <thead>
          <tr><th>Card</th><th>Home</th><th>Owned</th><th>Value (${currency})</th></tr>
        </thead>
        <tbody>
          ${value.lines
            .slice(0, 100)
            .map(
              ({ card, value: v, own }) => `
            <tr>
              <td>
                <strong>${escapeHtml(card.name)}</strong><br/>
                <span class="muted" style="font-family:var(--font-mono);font-size:0.75rem">${escapeHtml(card.number)}</span>
              </td>
              <td class="muted">${cardHome(card)}</td>
              <td class="muted">${formatOwnOwnedCell(own)}</td>
              <td class="num">${money(v)}</td>
            </tr>`,
            )
            .join('') || `<tr><td colspan="4" class="muted">Own some cards to see value — or reload prices if the table is empty.</td></tr>`}
        </tbody>
      </table>
    </section>
  `;

  root.querySelectorAll('[data-currency]').forEach((btn) => {
    btn.addEventListener('click', () => setDisplayCurrency(btn.dataset.currency));
  });

  document.querySelector('#reload-prices')?.addEventListener('click', async () => {
    toast('Reloading prices…');
    try {
      const pack = await loadPrices();
      state.prices = pack.map;
      state.pricesUpdatedAt = pack.updatedAt;
      state.fx = await loadUsdToAud();
      if (!Object.keys(state.prices).length) {
        toast('No prices loaded — run npm run prices:fetch');
      } else {
        toast(`Loaded ${Object.keys(state.prices).length} card prices`);
      }
      renderView();
    } catch (err) {
      toast(err.message);
    }
  });
}

/* ========== Modal ========== */

/** Character / title key before the subtitle (e.g. "Judy Álvarez" from "Judy Álvarez: …"). */
function characterKey(name) {
  return String(name || '')
    .split(':')[0]
    .replace(/\s*\((Judge Promo|Pre-release)\)\s*/gi, '')
    .trim()
    .toLowerCase();
}

/** Other printings of the same character (different card ids). */
function relatedPrintings(cards, card) {
  const key = characterKey(card?.name);
  if (!key) return [];
  return cards
    .filter((x) => x.id !== card.id && characterKey(x.name) === key)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

/** Which printing the detail popup is showing. */
function selectedModalArt(arts) {
  if (state.modalShowChamp && arts.champ?.url) {
    return { art: arts.champ, key: 'champ', label: 'Brawl Champ' };
  }
  const wantRetail = state.modalPrintSource === 'retail';
  if (state.modalPreferIconic) {
    if (wantRetail && arts.retailIconic?.url) {
      return { art: arts.retailIconic, key: 'retail_iconic', label: 'Retail Iconic AR' };
    }
    if (arts.betaIconic?.url || arts.iconic?.url) {
      return {
        art: arts.betaIconic || arts.iconic,
        key: 'beta_iconic',
        label: 'Beta Iconic Aβ',
      };
    }
  }
  if (wantRetail && arts.retail?.url) {
    return { art: arts.retail, key: 'retail', label: 'Retail' };
  }
  return { art: arts.base, key: 'beta', label: arts.retail?.url ? 'Beta' : 'Base' };
}

/**
 * Clickable thumbs for Beta / Retail / Iconic printings plus other character cards.
 * Same-card art switches the hero image; other cards open their detail modal.
 */
function htmlModalVariantStrip(card, arts, { selectedKey, related, iconicSource }) {
  const tiles = [];
  if (arts.base?.url) {
    tiles.push({
      kind: 'art',
      art: 'beta',
      label: arts.retail?.url ? 'Beta' : 'Base',
      url: arts.base.url,
      on: selectedKey === 'beta',
      title: `${card.name} · Beta`,
    });
  }
  if (arts.retail?.url) {
    tiles.push({
      kind: 'art',
      art: 'retail',
      label: 'Retail',
      url: arts.retail.url,
      on: selectedKey === 'retail',
      title: `${card.name} · Retail`,
    });
  }
  if (card.has_iconic && (arts.betaIconic?.url || arts.iconic?.url)) {
    const iconic = arts.betaIconic || arts.iconic;
    tiles.push({
      kind: 'art',
      art: 'beta_iconic',
      label: 'Aβ',
      url: iconic.url,
      on: selectedKey === 'beta_iconic',
      title: `${card.name} · Beta Iconic Aβ`,
    });
  }
  if (arts.champ?.url) {
    tiles.push({
      kind: 'art',
      art: 'champ',
      label: 'CHAMP',
      url: arts.champ.url,
      on: selectedKey === 'champ',
      title: `${card.name} · Brawl Champ`,
    });
  }
  if (card.has_iconic && arts.retailIconic?.url) {
    tiles.push({
      kind: 'art',
      art: 'retail_iconic',
      label: 'AR',
      url: arts.retailIconic.url,
      on: selectedKey === 'retail_iconic',
      title: `${card.name} · Retail Iconic AR`,
    });
  }
  for (const x of related) {
    const xa = imagesForCard(x.id, { iconicSource });
    if (xa.base?.url) {
      tiles.push({
        kind: 'card',
        id: x.id,
        iconic: false,
        label: x.number,
        url: xa.base.url,
        on: false,
        title: x.name,
      });
    }
    if (x.has_iconic && xa.iconic?.url) {
      tiles.push({
        kind: 'card',
        id: x.id,
        iconic: true,
        label: `${x.number} A`,
        url: xa.iconic.url,
        on: false,
        title: `${x.name} · Iconic A`,
      });
    }
  }
  if (tiles.length < 2) return '';
  return `
    <div class="modal-variants" role="group" aria-label="Card variants">
      <p class="eyebrow">Variants</p>
      <div class="modal-variants-grid">
        ${tiles
          .map((t) => {
            const attrs =
              t.kind === 'art'
                ? `data-modal-art="${t.art}"`
                : `data-open-variant="${t.id}" data-prefer-iconic="${t.iconic ? '1' : '0'}"`;
            return `<button type="button" class="modal-variant-tile ${t.on ? 'on' : ''}" ${attrs} title="${escapeHtml(t.title)}">
              <img src="${t.url}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
              <span>${escapeHtml(t.label)}</span>
            </button>`;
          })
          .join('')}
      </div>
    </div>`;
}

function renderModal() {
  const root = document.querySelector('#modal-root');
  if (!root) return;
  modalKeyAbort?.abort();
  modalKeyAbort = null;
  if (!state.modalCardId) {
    state.artLightboxOpen = false;
    root.innerHTML = '';
    return;
  }
  const c = state.cards.find((x) => x.id === state.modalCardId);
  if (!c) {
    state.artLightboxOpen = false;
    root.innerHTML = '';
    return;
  }
  const o = getOwn(state.ownership, c.id);
  const p = state.prices[c.id] || {};
  const iconicSource = state.modalIconicSource || 'beta';
  const arts = imagesForCard(c.id, { iconicSource });
  const selected = selectedModalArt(arts);
  const art = selected.art;
  const artUrl = art?.urlHi || art?.url || '';
  const charLabel = c.name.split(':')[0].trim() || c.name;
  const tcgUrl = art?.productId
    ? `https://www.tcgplayer.com/product/${art.productId}`
    : `https://www.tcgplayer.com/search/cyberpunk-tcg/product?productLineName=cyberpunk-tcg&q=${encodeURIComponent(charLabel)}`;
  const artistName = (c.artist && String(c.artist).trim()) || null;
  const sameArtist = artistName
    ? cardsByArtist(state.cards, artistName).filter((x) => x.id !== c.id)
    : [];
  const related = relatedPrintings(state.cards, c);
  const binderLocs = binderLocationsForCard(state.cards, c, state.ownership);
  const variantStrip = htmlModalVariantStrip(c, arts, {
    selectedKey: selected.key,
    related,
    iconicSource,
  });
  const gaps = editionGaps(o, c);
  const offerIndex = indexOffers(state.sellerStock.listings);
  const wantedBits = [];
  for (const ed of WANTED_EDITIONS) {
    if (!gaps[ed]) continue;
    const offers = offersFor(offerIndex, c.id, ed).filter((x) => x.available);
    const label = WANTED_EDITION_LABELS[ed];
    if (offers.length) {
      wantedBits.push(
        `<div class="modal-wanted-row"><span class="wanted-need" data-ed="${ed}">Need ${label}</span> ${offers
          .slice(0, 3)
          .map(
            (x) =>
              `<a class="btn ghost" href="${escapeHtml(x.url)}" target="_blank" rel="noopener">${escapeHtml(SELLER_META[x.seller_id]?.name || x.seller_id)} ${listingMoney(x)}</a>`,
          )
          .join(' ')}</div>`,
      );
    } else {
      wantedBits.push(
        `<div class="modal-wanted-row"><span class="wanted-need" data-ed="${ed}">Need ${label}</span> <span class="muted">No AU in-stock listing</span></div>`,
      );
    }
  }

  root.innerHTML = `
    <div class="modal-backdrop" id="modal-bg">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-card-title">
        <div class="modal-layout">
          <div class="modal-media">
            ${
              artUrl
                ? `<button type="button" class="modal-art-zoom" id="zoom-modal-art" title="View larger" aria-label="View larger ${escapeHtml(selected.label)} card art">
                    <img class="modal-art" src="${artUrl}" alt="${escapeHtml(c.name)} (${escapeHtml(selected.label)})" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
                    <span class="modal-art-zoom-hint">Tap to enlarge</span>
                  </button>`
                : ''
            }
            ${variantStrip}
          </div>
          <div class="modal-body">
            <p class="eyebrow">${escapeHtml(c.id)}${art?.tcgNumber ? ` · ${escapeHtml(art.tcgNumber)}` : ''}${art ? ` · ${escapeHtml(selected.label)}` : ''}</p>
            <h3 id="modal-card-title">${escapeHtml(c.name)}</h3>
            <p class="muted">${c.type} · ${c.rarity}${c.eurodollars != null ? ` · E$${c.eurodollars}` : ''} · ${slotLabel(c)}</p>
            ${
              binderLocs.length
                ? `<div class="modal-binder-locs">
                    ${binderLocs
                      .map(
                        (loc, i) => `
                      <button type="button" class="modal-binder-loc" data-goto-binder="${i}" title="Open ${escapeHtml(loc.label)}">
                        <span class="modal-binder-loc-label">${escapeHtml(loc.label)}</span>
                        <span class="modal-binder-loc-go">Show →</span>
                      </button>`,
                      )
                      .join('')}
                  </div>`
                : ''
            }
            ${
              artistName
                ? `<div class="modal-artist">
                    <p>Illust · <button type="button" class="linkish" data-open-artist="${escapeHtml(artistName)}">${escapeHtml(artistName)}</button></p>
                    ${htmlArtistProfileLinks(artistOutboundLinks(artistName))}
                  </div>`
                : ''
            }
            ${c.notes ? `<p class="hint">${escapeHtml(c.notes)}</p>` : ''}
            <div class="settings-row" data-id="${c.id}">
              ${htmlCopyControls(c, state.ownership, { prefix: 'mcopy' })}
            </div>
            <p class="hint">Hover β / R / B / W / Aβ / AR for what each counter means. Playset 1–${BINDER_PLAYSET} uses regular sources + B + W; Iconic Aβ/AR share the Iconic pocket. Cap ${MAX_COPIES} across β+R and separately across Aβ+AR (and for B / W). R = retail or Pre-release kit boosters · Aβ = Beta Iconic · AR = Retail Iconic · B = Beta Event stamp · W = Pre-release WTNC 2026 stamp.</p>
            <label style="display:grid;gap:0.35rem;margin-top:1rem;font-size:0.8rem;color:var(--muted)">
              Price override (USD)
              <input type="number" step="0.01" min="0" id="override-input"
                placeholder="${p.base != null ? p.base : 'market'}"
                value="${o.price_override_usd != null ? o.price_override_usd : ''}" />
            </label>
            <p class="hint">Market base ${money(p.base || 0)}${c.has_iconic ? ` · Iconic ${money(p.iconic || 0)}` : ''}${
              (() => {
                const baseN = ownedBaseCount(o);
                const aN = ownedIconicCount(o);
                if (!(state.settings.value_count_copies && (baseN > 1 || aN > 1))) {
                  return ownedBaseCount(o) + aN > 0 ? ` · owned ${formatOwnShort(o)}` : '';
                }
                const unit =
                  o.price_override_usd != null ? Number(o.price_override_usd) : Number(p.base || 0);
                const line = unit * baseN + (c.has_iconic ? Number(p.iconic || 0) * aN : 0);
                return ` · owned ${formatOwnShort(o)} · line ≈ ${money(line)}`;
              })()
            }</p>
            ${
              wantedBits.length
                ? `<div class="modal-wanted">
                    <p class="eyebrow">Wanted · AU singles</p>
                    ${wantedBits.join('')}
                  </div>`
                : ''
            }
            <div class="actions">
              <button type="button" class="btn primary" id="save-override">Save override</button>
              <a class="btn" href="${tcgUrl}" target="_blank" rel="noopener">TCGPlayer</a>
              <button type="button" class="btn ghost" id="close-modal">Close</button>
            </div>
          </div>
        </div>
        ${
          sameArtist.length
            ? `<div class="modal-related">
                <p class="eyebrow">Also by ${escapeHtml(artistName)}</p>
                <div class="modal-related-grid">
                  ${sameArtist
                    .slice(0, 12)
                    .map((x) => {
                      const xa = imageForCard(x.id, { iconic: false });
                      return `<button type="button" class="modal-related-tile" data-open-related="${x.id}" title="${escapeHtml(x.name)}">
                        ${xa?.url ? `<img src="${xa.url}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />` : ''}
                        <span>${escapeHtml(x.number)}</span>
                      </button>`;
                    })
                    .join('')}
                </div>
                ${sameArtist.length > 12 ? `<p class="hint">${sameArtist.length - 12} more in Artists on Ops</p>` : ''}
              </div>`
            : ''
        }
      </div>
    </div>
    ${
      state.artLightboxOpen && artUrl
        ? `<div class="art-lightbox ${state.artLightboxDetail ? 'is-detail' : ''}" id="art-lightbox" role="dialog" aria-modal="true" aria-label="Enlarged card art">
            <button type="button" class="art-lightbox-close" id="art-lightbox-close" aria-label="Close enlarged art">Close</button>
            <p class="art-lightbox-hint">${state.artLightboxDetail ? 'Click the card to fit the screen' : 'Click the card for a closer look'}</p>
            <img class="art-lightbox-img ${state.artLightboxDetail ? 'is-detail' : ''}" id="art-lightbox-img" src="${artUrl}" alt="${escapeHtml(c.name)} (${escapeHtml(selected.label)})" decoding="async" referrerpolicy="no-referrer" />
          </div>`
        : ''
    }
  `;

  const close = () => {
    state.modalCardId = null;
    state.modalPreferIconic = false;
    state.modalShowChamp = false;
    state.modalIconicSource = 'beta';
    state.modalPrintSource = 'beta';
    state.artLightboxOpen = false;
    state.artLightboxDetail = false;
    renderModal();
  };
  const closeLightbox = () => {
    state.artLightboxOpen = false;
    state.artLightboxDetail = false;
    renderModal();
  };
  document.querySelector('#modal-bg')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-bg') close();
  });
  document.querySelector('#close-modal')?.addEventListener('click', close);
  document.querySelector('#zoom-modal-art')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.artLightboxOpen = true;
    state.artLightboxDetail = false;
    renderModal();
  });
  document.querySelector('#art-lightbox')?.addEventListener('click', (e) => {
    if (e.target.id === 'art-lightbox-img') {
      state.artLightboxDetail = !state.artLightboxDetail;
      renderModal();
      return;
    }
    if (e.target.id === 'art-lightbox' || e.target.id === 'art-lightbox-close') {
      closeLightbox();
    }
  });
  modalKeyAbort = new AbortController();
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (state.artLightboxDetail) {
        state.artLightboxDetail = false;
        renderModal();
        return;
      }
      if (state.artLightboxOpen) closeLightbox();
      else close();
    },
    { signal: modalKeyAbort.signal },
  );
  bindCopyControls(root, { prefix: 'mcopy' });
  document.querySelectorAll('[data-modal-art]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.modalArt;
      const iconic = kind === 'beta_iconic' || kind === 'retail_iconic' || kind === 'iconic';
      state.modalPreferIconic = iconic;
      state.modalShowChamp = kind === 'champ';
      state.modalPrintSource = kind === 'retail' || kind === 'retail_iconic' ? 'retail' : 'beta';
      state.modalIconicSource = kind === 'retail_iconic' ? 'retail' : 'beta';
      state.artLightboxOpen = false;
      state.artLightboxDetail = false;
      renderModal();
    });
  });
  document.querySelectorAll('[data-open-variant]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openCardModal(btn.dataset.openVariant, {
        preferIconic: btn.dataset.preferIconic === '1',
        iconicSource,
      });
    });
  });
  document.querySelector('#save-override')?.addEventListener('click', () => {
    const v = document.querySelector('#override-input')?.value;
    setOverride(c.id, v);
  });
  document.querySelector('[data-open-artist]')?.addEventListener('click', () => {
    state.modalCardId = null;
    state.artLightboxOpen = false;
    state.view = 'dashboard';
    state.opsReveal = 'artists';
    state.opsArtist = artistName;
    renderShell();
    requestAnimationFrame(() => {
      document.querySelector('#ops-reveal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  document.querySelectorAll('[data-goto-binder]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const loc = binderLocs[Number(btn.dataset.gotoBinder)];
      if (!loc) return;
      state.modalCardId = null;
      state.modalPreferIconic = false;
      state.artLightboxOpen = false;
      state.view = 'binder';
      state.binderMode = loc.binder;
      state.binderPage = loc.page;
      renderShell();
    });
  });
  document.querySelectorAll('[data-open-related]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openCardModal(btn.dataset.openRelated, { preferIconic: false });
    });
  });
}

/* ========== Boot ========== */

async function init() {
  if (!isConfigured) {
    if (localStorage.getItem('ncb-demo') === '1') {
      state.user = { id: 'demo-local', email: 'demo@local' };
      await bootApp();
      return;
    }
    renderAuth();
    return;
  }

  // Drive boot from auth events so PASSWORD_RECOVERY is not raced by getSession().
  supabase.auth.onAuthStateChange(async (event, session) => {
    state.session = session;
    state.user = session?.user || null;

    if (event === 'PASSWORD_RECOVERY') {
      pendingPasswordRecovery = true;
      renderAuth('', false, 'reset');
      return;
    }

    if (session?.user) {
      if (pendingPasswordRecovery) return;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        if (!state.cards.length) await bootApp();
      }
      return;
    }

    if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
      pendingPasswordRecovery = false;
      renderAuth();
    }
  });
}

init();
