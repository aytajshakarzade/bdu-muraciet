/**
 * BDU Müraciət Sistemi — İdarəetmə paneli
 * ------------------------------------------------------------------
 * Giriş: istifadəçi adı "torrent", şifrə "0618" (SHA-256 heşləri yoxlanılır).
 * Sessiya sessionStorage-da saxlanılır; "Çıxış" düyməsi ilə bağlanır.
 *
 * İmkanlar: idarə lövhəsi, müraciətlər (filtr/sıralama/prioritet/son tarix/dövr),
 * detal modalı (status, yönləndirmə, son tarix, cavab, daxili qeyd, silmə),
 * cavabı e-poçtla göndərmə (mail proqramı açılır — mailto:).
 *
 * Çoxdillilik: i18n/index.js (az · en · ru · tr). Tema: theme.js.
 */
import { CONFIG } from './config.js';
import {
  CATEGORIES, STATUSES, STATUS_ORDER, DIRECTIONS, localizeUnit,
  getPriorityLabel, getStatusLabel, getHistoryTypeLabel, getLevelLabel,
  localizeFaculty, categoryUnitCanonical
} from './constants.js';
import {
  escapeHtml, sha256Hex, formatDate, timeAgo, formatBytes, getCategory,
  filterAppeals, sortAppeals, computeStats, dailyCounts, toCsv, truncate
} from './utils.js';
import {
  getAllAppeals, getAppeal, saveAppeal, updateAppealStatus, appendToAppeal,
  deleteAppeal, listAttachments, getAttachmentUrl
} from './store.js';
import { $, $$, showToast, setLoading, openModal, closeModal } from './ui.js';
import { initTheme } from './theme.js';
import { t, applyTranslations, initLangSelect, onLangChange } from './i18n/index.js';

/* ------------------------------------------------------------------ */
/* Admin giriş məlumatları (SHA-256 heşləri)                           */
/* ------------------------------------------------------------------ */

const ADMIN_CREDENTIALS = {
  usernameHash: 'cad4058f8c157d4d98682319b31129b4a48d3bd2d7a563149338370c0785c381',
  passwordHash: '3d1d6f19aaabe37e908b01aabe9314e61efc9d3e3db37c2f45926f08c11d6cbe'
};

const SESSION_KEY = 'bdu_admin_session_v1';
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_SECONDS = 60;

/* ------------------------------------------------------------------ */
/* Vəziyyət                                                            */
/* ------------------------------------------------------------------ */

const state = {
  authed: false,
  view: 'dashboard',
  appeals: [],
  loadedAt: null,
  loading: false,
  failed: [],
  filters: {
    query: '', status: 'all', category: 'all', priority: 'all',
    anonymous: 'all', from: '', to: '', due: 'all', sort: 'newest', period: 'all'
  },
  page: 1,
  perPage: 25,
  detailCode: null,
  detail: null,
  detailAttachments: [],
  storageBlocked: false
};

/** Bütün müraciətlərin keşi (sürətli açılış üçün — 5 dəqiqə) */
const CACHE_KEY = 'bdu_admin_cache_v2';
const CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 25000;

/* ------------------------------------------------------------------ */
/* Giriş                                                               */
/* ------------------------------------------------------------------ */

function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && parsed.ok && parsed.user === 'torrent');
  } catch {
    return false;
  }
}

function writeSession() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ok: true, user: 'torrent', at: Date.now() }));
  } catch { /* keç */ }
}

function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* keç */ }
}

function adminLabel() {
  return `${t('admin.role.admin')}: torrent`;
}

function showLogin() {
  state.authed = false;
  const login = $('#login-screen');
  const app = $('#admin-app');
  if (login) login.hidden = false;
  if (app) app.hidden = true;
  applyTranslations(document);
  $('#login-user')?.focus({ preventScroll: true });
}

function enterAdmin() {
  state.authed = true;
  const login = $('#login-screen');
  if (login) login.hidden = true;
  const app = $('#admin-app');
  if (app) app.hidden = false;
  const userLabel = $('#admin-user-label');
  if (userLabel) userLabel.textContent = adminLabel();
  initAdminUI();
  renderCachedIfAny();
  loadAllAppeals({ silent: true });
}

/* ---------- Giriş formalı hadisələri ---------- */

let loginAttempts = 0;
let lockedUntil = 0;

function setLoginError(msg) {
  const el = $('#login-error');
  if (el) el.textContent = msg || '';
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const userInput = $('#login-user');
  const passInput = $('#login-pass');
  const btn = $('#login-submit');
  const username = (userInput?.value || '').trim();
  const password = passInput?.value || '';

  setLoginError('');

  if (!username || !password) {
    setLoginError(t('admin.login.required'));
    return;
  }

  const now = Date.now();
  if (lockedUntil > now) {
    const left = Math.ceil((lockedUntil - now) / 1000);
    setLoginError(t('admin.login.locked', { s: left }));
    return;
  }

  setLoading(btn, true);
  try {
    const [uHash, pHash] = await Promise.all([sha256Hex(username), sha256Hex(password)]);
    // Sabit vaxtlı müqayisə (sadə)
    let ok = true;
    if (uHash.length !== ADMIN_CREDENTIALS.usernameHash.length) ok = false;
    if (pHash.length !== ADMIN_CREDENTIALS.passwordHash.length) ok = false;
    let diff = 0;
    for (let i = 0; i < uHash.length; i += 1) diff |= uHash.charCodeAt(i) ^ ADMIN_CREDENTIALS.usernameHash.charCodeAt(i);
    for (let i = 0; i < pHash.length; i += 1) diff |= pHash.charCodeAt(i) ^ ADMIN_CREDENTIALS.passwordHash.charCodeAt(i);
    if (diff !== 0) ok = false;

    if (!ok) {
      loginAttempts += 1;
      if (loginAttempts >= MAX_LOGIN_ATTEMPTS) {
        lockedUntil = Date.now() + LOCK_SECONDS * 1000;
        loginAttempts = 0;
        setLoginError(t('admin.login.locked', { s: LOCK_SECONDS }));
      } else {
        setLoginError(t('admin.login.error'));
      }
      if (passInput) passInput.value = '';
      return;
    }

    loginAttempts = 0;
    writeSession();
    if (passInput) passInput.value = '';
    if (userInput) userInput.value = '';
    enterAdmin();
  } catch {
    setLoginError(t('admin.login.error'));
  } finally {
    setLoading(btn, false);
  }
}

function doLogout() {
  clearSession();
  state.authed = false;
  state.appeals = [];
  state.detail = null;
  closeModal('detail-modal');
  showLogin();
}

function initLoginUi() {
  $('#admin-login-form')?.addEventListener('submit', handleLoginSubmit);

  // Şifrəni göstər/gizlət
  const toggle = $('#login-pass-toggle');
  const pass = $('#login-pass');
  if (toggle && pass) {
    toggle.addEventListener('click', () => {
      const show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? t('account.hidePw') : t('account.showPw'));
      const icon = toggle.querySelector('i');
      if (icon) {
        icon.classList.toggle('fa-eye', !show);
        icon.classList.toggle('fa-eye-slash', show);
      }
    });
  }
  $('#admin-logout')?.addEventListener('click', () => {
    if (window.confirm(t('admin.logout.confirm'))) doLogout();
  });
}

/* ------------------------------------------------------------------ */
/* Məlumat yükləmə                                                     */
/* ------------------------------------------------------------------ */

/** Keşdən müraciətləri oxuyur (varsa) */
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.appeals) || !parsed.savedAt) return null;
    if (Date.now() - Number(parsed.savedAt) > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(appeals) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), appeals }));
  } catch {
    /* brauzer yaddaşı yetmirsə keç */
  }
}

function clearCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch { /* keç */ }
}

/** Keş varsa dərhal göstərir (gecikməsiz açılış) */
function renderCachedIfAny() {
  const cached = readCache();
  if (!cached || !cached.appeals.length) return;
  state.appeals = cached.appeals;
  state.loadedAt = new Date(Number(cached.savedAt));
  renderCurrentView();
}

/** getAllAppeals üçün timeout (şəbəkə ilişibsə panel donmasın) */
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(t('admin.load.timeout'))), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

async function loadAllAppeals(opts = {}) {
  const silent = typeof opts === 'boolean' ? opts : Boolean(opts && opts.silent);
  if (state.loading) return;
  state.loading = true;
  const refreshBtn = $('#refresh-btn');
  if (refreshBtn) refreshBtn.disabled = true;
  if (!silent) {
    const tb = $('#appeals-tbody');
    if (tb) tb.innerHTML = `<tr><td colspan="7" class="muted">${escapeHtml(t('admin.load.loading'))}</td></tr>`;
  }

  try {
    const { appeals, failed, listed, storageBlocked } = await withTimeout(getAllAppeals(), FETCH_TIMEOUT_MS);
    state.appeals = appeals;
    state.failed = failed || [];
    state.storageBlocked = Boolean(storageBlocked);
    state.loadedAt = new Date();
    if (!storageBlocked) writeCache(appeals);
    renderSetupBanner();
    if (storageBlocked) {
      showToast(t('admin.storageBlocked'), 'error', 8000);
    } else if (failed && failed.length) {
      showToast(t('admin.load.failed', { n: failed.length, listed }), 'info', 5000);
    } else if (!silent) {
      showToast(t('admin.load.loaded', { n: appeals.length }), 'success', 2200);
    }
    renderCurrentView();
  } catch (err) {
    showToast(err?.message || t('admin.load.error'), 'error', 6000);
    const tb = $('#appeals-tbody');
    if (tb) tb.innerHTML = `<tr><td colspan="7" class="muted">${escapeHtml(t('admin.load.errorRow', { msg: err?.message || '' }))}</td></tr>`;
  } finally {
    state.loading = false;
    if (refreshBtn) refreshBtn.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Naviqasiya                                                          */
/* ------------------------------------------------------------------ */

function viewTitle(view) {
  return {
    dashboard: t('admin.dashboard.title'),
    appeals: t('admin.appeals.title')
  }[view] || t('admin.dashboard.title');
}

function setView(view) {
  state.view = view;
  $$('.admin-nav button').forEach((btn) => {
    const active = btn.dataset.adminNav === view;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  $$('[data-admin-view]').forEach((sec) => {
    sec.hidden = sec.dataset.adminView !== view;
  });
  const title = $('#admin-view-title');
  if (title) title.textContent = viewTitle(view);
  renderCurrentView();
}

function renderCurrentView() {
  if (state.view === 'dashboard') renderDashboard();
  if (state.view === 'appeals') renderAppeals();
}

/* ------------------------------------------------------------------ */
/* İdarə lövhəsi                                                       */
/* ------------------------------------------------------------------ */

function renderDashboard() {
  dashboardInsights()
  const stats = computeStats(state.appeals);
  const grid = $('#kpi-grid');
  if (grid) {
    const kpis = [
      { label: t('admin.kpi.total'), value: stats.total, icon: 'fa-inbox', sub: t('admin.kpi.last7', { n: stats.last7 }) },
      { label: t('admin.kpi.new'), value: stats.byStatus.new, icon: 'fa-sparkles', sub: t('admin.kpi.newSub') },
      { label: t('admin.kpi.inProgress'), value: stats.byStatus.in_review + stats.byStatus.forwarded, icon: 'fa-person-walking-arrow-right', sub: t('admin.kpi.inProgressSub') },
      { label: t('admin.kpi.resolved'), value: stats.byStatus.resolved, icon: 'fa-circle-check', sub: t('admin.kpi.resolvedSub', { p: stats.resolvedRate }) },
      { label: t('admin.kpi.rejected'), value: stats.byStatus.rejected, icon: 'fa-circle-xmark', sub: t('admin.kpi.rejectedSub') },
      { label: t('admin.kpi.anonymous'), value: stats.anonymous, icon: 'fa-user-secret', sub: t('admin.kpi.anonymousSub', { n: stats.named }) },
      { label: t('admin.kpi.last30'), value: stats.last30, icon: 'fa-calendar-days', sub: t('admin.kpi.last30Sub') },
      { label: t('admin.kpi.avg'), value: stats.avgResponseHours === null ? '—' : `${stats.avgResponseHours}`, icon: 'fa-clock', sub: t('admin.kpi.avgSub') }
    ];
    grid.innerHTML = kpis.map((k) => `
      <div class="kpi">
        <span><i class="fa-solid ${k.icon}" aria-hidden="true"></i> ${escapeHtml(k.label)}</span>
        <strong>${escapeHtml(String(k.value))}</strong>
        <small>${escapeHtml(k.sub)}</small>
      </div>
    `).join('');
  }

  const dailyWrap = $('#chart-daily');
  if (dailyWrap) {
    const days = dailyCounts(state.appeals, 14);
    const max = Math.max(1, ...days.map((d) => d.count));
    dailyWrap.innerHTML = days.map((d) => {
      const date = new Date(d.start);
      const label = `${date.getDate()}.${String(date.getMonth() + 1).padStart(2, '0')}`;
      const h = Math.max(3, Math.round((d.count / max) * 100));
      return `
        <div class="chart-bar" title="${escapeHtml(formatDate(new Date(d.start).toISOString(), { withTime: false }))}: ${d.count}">
          <b>${d.count || ''}</b>
          <div class="bar" style="height:${h}%"></div>
          <span>${label}</span>
        </div>
      `;
    }).join('');
  }

  const statusWrap = $('#chart-status');
  if (statusWrap) {
    const total = Math.max(1, stats.total);
    statusWrap.innerHTML = STATUS_ORDER.map((s) => {
      const count = stats.byStatus[s] || 0;
      const pct = Math.round((count / total) * 100);
      return `
        <div class="hbar">
          <div class="hbar-top"><strong>${escapeHtml(getStatusLabel(s))}</strong><span>${count} (${pct}%)</span></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%;background:${statusColor(s)}"></div></div>
        </div>
      `;
    }).join('');
  }

  const catWrap = $('#chart-category');
  if (catWrap) {
    const entries = Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const max = Math.max(1, ...entries.map((e) => e[1]));
    catWrap.innerHTML = entries.length
      ? entries.map(([id, count]) => {
          const label = CATEGORIES.find((c) => c.id === id)?.label || id;
          const pct = Math.round((count / max) * 100);
          return `
            <div class="hbar">
              <div class="hbar-top"><strong>${escapeHtml(label)}</strong><span>${count}</span></div>
              <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')
      : `<p class="muted">${escapeHtml(t('admin.chart.empty'))}</p>`;
  }

  const prioWrap = $('#chart-priority');
  if (prioWrap) {
    const total = Math.max(1, stats.total);
    const items = [
      ['critical', getPriorityLabel('critical'), '#c22f2f'],
      ['high', getPriorityLabel('high'), '#a86a00'],
      ['normal', getPriorityLabel('normal'), '#1A4E73']
    ];
    prioWrap.innerHTML = items.map(([key, label, color]) => {
      const count = stats.byPriority[key] || 0;
      const pct = Math.round((count / total) * 100);
      return `
        <div class="hbar">
          <div class="hbar-top"><strong>${escapeHtml(label)}</strong><span>${count} (${pct}%)</span></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%;background:${color}"></div></div>
        </div>
      `;
    }).join('');
  }

  const recent = $('#recent-list');
  if (recent) {
    const list = sortAppeals(state.appeals, 'newest').slice(0, 5);
    recent.innerHTML = list.length
      ? list.map((a) => `
          <button type="button" class="quick-card" data-open-appeal="${escapeHtml(a.code)}">
            <span class="quick-icon"><i class="fa-solid fa-file-lines" aria-hidden="true"></i></span>
            <span>
              <strong>${escapeHtml(truncate(a.subject, 44))}</strong>
              <small>${escapeHtml(a.code)} · ${escapeHtml(timeAgo(a.created_at))}</small>
            </span>
            <i class="fa-solid fa-chevron-right quick-arrow" aria-hidden="true"></i>
          </button>
        `).join('')
      : `<p class="muted">${escapeHtml(t('admin.chart.noAppeals'))}</p>`;
  }
}

function renderSetupBanner() {
  const banner = $('#admin-setup-banner');
  if (!banner) return;
  if (!state.storageBlocked) {
    banner.hidden = true;
    banner.innerHTML = '';
    return;
  }
  banner.hidden = false;
  banner.innerHTML = `
    <div class="notice notice-error" role="alert">
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
      <div>
        <p><strong>${escapeHtml(t('admin.setup.title'))}</strong> ${escapeHtml(t('admin.setup.text'))}</p>
        <p>${t('admin.setup.how')}
          <a href="${escapeHtml(CONFIG.supabase.sqlEditorUrl)}" target="_blank" rel="noopener noreferrer">SQL Editor</a></p>
      </div>
    </div>`;
}

function statusColor(status) {
  return {
    new: '#1A4E73',
    in_review: '#e0a100',
    forwarded: '#5b4bd6',
    resolved: '#1a7f4b',
    rejected: '#c22f2f'
  }[status] || '#6a7385';
}

/* ------------------------------------------------------------------ */
/* Müraciətlər cədvəli                                                 */
/* ------------------------------------------------------------------ */

function fillFilterSelects() {
  const allLabel = escapeHtml(t('common.all'));

  const statusSel = $('#a-status');
  if (statusSel) {
    const cur = statusSel.value || 'all';
    statusSel.innerHTML = `<option value="all">${allLabel}</option>` +
      STATUS_ORDER.map((s) => `<option value="${s}">${escapeHtml(getStatusLabel(s))}</option>`).join('');
    statusSel.value = cur;
    if (statusSel.selectedIndex === -1) statusSel.value = 'all';
  }

  const catSel = $('#a-category');
  if (catSel) {
    const cur = catSel.value || 'all';
    catSel.innerHTML = `<option value="all">${allLabel}</option>` +
      CATEGORIES.map((c) => `<option value="${c.id}">${escapeHtml(c.label)}</option>`).join('');
    catSel.value = cur;
    if (catSel.selectedIndex === -1) catSel.value = 'all';
  }
}

/* ---------- Dövr / tarix filtri (2 ilə qədər) ---------- */

/** Tarixi YYYY-MM-DD formatında yerli vaxtla qaytarır */
function toDateInputValue(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Dövr açarına görə {from, to} aralığını hesablayır (YYYY-MM-DD) */
function periodRange(period) {
  const now = new Date();
  const to = toDateInputValue(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (period) {
    case '7d': start.setDate(start.getDate() - 6); break;
    case '30d': start.setDate(start.getDate() - 29); break;
    case '3m': start.setMonth(start.getMonth() - 3); break;
    case '6m': start.setMonth(start.getMonth() - 6); break;
    case '1y': start.setFullYear(start.getFullYear() - 1); break;
    case '2y': start.setFullYear(start.getFullYear() - 2); break;
    default: return { from: '', to: '' };
  }
  return { from: toDateInputValue(start), to };
}

/** Verilmiş tarix 2 ildən daha köhnədirmi? */
function isOlderThanTwoYears(dateStr) {
  if (!dateStr) return false;
  const ts = Date.parse(`${dateStr}T00:00:00`);
  if (Number.isNaN(ts)) return false;
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 2);
  limit.setHours(0, 0, 0, 0);
  return ts < limit.getTime();
}

/** Tarix filtrlərini yoxlayır və xətanı göstərir. Düzgündürsə true. */
function validateDateFilters() {
  const errEl = $('#a-date-error');
  const from = state.filters.from;
  const to = state.filters.to;
  let msg = '';
  if (from && to && from > to) msg = t('admin.filter.dateInvalid');
  if (errEl) errEl.textContent = msg;
  return !msg;
}

/** Dövr seçiminə uyğun olaraq «tarixdən/tarixə qədər» sahələrini doldurur */
function applyPeriod(period) {
  state.filters.period = period;
  const fromEl = $('#a-from');
  const toEl = $('#a-to');
  if (period === 'custom') {
    if (fromEl) fromEl.min = toDateInputValue(new Date(new Date().getFullYear() - 2, new Date().getMonth(), new Date().getDate()));
    if (toEl) toEl.max = toDateInputValue(new Date());
    return;
  }
  const { from, to } = periodRange(period);
  state.filters.from = from;
  state.filters.to = to;
  if (fromEl) fromEl.value = from;
  if (toEl) toEl.value = to;
  if (fromEl) fromEl.max = toDateInputValue(new Date());
  if (toEl) toEl.max = toDateInputValue(new Date());
}

function setDateLimits() {
  const today = toDateInputValue(new Date());
  const twoYearsAgo = toDateInputValue(new Date(new Date().getFullYear() - 2, new Date().getMonth(), new Date().getDate()));
  const fromEl = $('#a-from');
  const toEl = $('#a-to');
  if (fromEl) { fromEl.min = twoYearsAgo; fromEl.max = today; }
  if (toEl) { toEl.min = twoYearsAgo; toEl.max = today; }
}

function getFiltered() {
  const filtered = filterAppeals(state.appeals, state.filters);
  return sortAppeals(filtered, state.filters.sort);
}

/** Son tarix cədvəl hücrəsi */
function dueCellHtml(a) {
  if (!a.due_date) return '<span class="muted small">—</span>';
  const dueTs = Date.parse(`${a.due_date}T23:59:59`);
  if (Number.isNaN(dueTs)) return escapeHtml(String(a.due_date));
  const closed = a.status === 'resolved' || a.status === 'rejected';
  const days = Math.ceil((dueTs - Date.now()) / 86400000);
  let cls = 'is-ok';
  if (days < 0) cls = closed ? 'is-ok' : 'is-overdue';
  else if (days <= 3) cls = 'is-soon';
  const text = days < 0 ? t('track.due.overdue') : days === 0 ? t('track.due.today') : t('track.due.soon', { n: days });
  return `<span class="due-chip ${cls}">${escapeHtml(formatDate(`${a.due_date}T12:00:00`, { withTime: false }))}</span><small>${escapeHtml(text)}</small>`;
}

function renderAppeals() {
  fillFilterSelects();
  const list = getFiltered();
  const total = list.length;
  const perPage = state.perPage;
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (state.page > pages) state.page = pages;

  const start = (state.page - 1) * perPage;
  const pageItems = list.slice(start, start + perPage);

  const countEl = $('#appeals-count');
  if (countEl) {
    countEl.textContent = total
      ? t('admin.pagination.info', { total, from: start + 1, to: Math.min(start + perPage, total) })
      : t('admin.pagination.none');
  }

  const tbody = $('#appeals-tbody');
  const empty = $('#appeals-empty');
  if (tbody) {
    tbody.innerHTML = pageItems.map((a) => {
      const status = STATUSES[a.status] || STATUSES.new;
      const cat = getCategory(a.category);
      return `
        <tr tabindex="0" data-appeal-row="${escapeHtml(a.code)}">
          <td class="td-code">${escapeHtml(a.code)}${a.anonymous ? ` <span class="pill pill-anon">${escapeHtml(t('admin.pill.anon'))}</span>` : ''}</td>
          <td class="td-subject">
            <strong>${escapeHtml(truncate(a.subject, 70))}</strong>
            <small>${escapeHtml(cat.label)}</small>
          </td>
          <td><span class="badge ${status.cls}">${escapeHtml(status.label)}</span></td>
          <td><span class="pill pill-priority-${escapeHtml(a.priority || 'normal')}">${escapeHtml(getPriorityLabel(a.priority))}</span></td>
          <td>${escapeHtml(cat.label)}</td>
          <td>${escapeHtml(formatDate(a.created_at))}</td>
          <td class="td-due">${dueCellHtml(a)}</td>
        </tr>
      `;
    }).join('');
  }
  if (empty) empty.hidden = pageItems.length > 0;
  const table = $('#appeals-table');
  if (table) table.hidden = pageItems.length === 0;

  renderPagination(pages, total);
}

function renderPagination(pages, total) {
  const wrap = $('#appeals-pagination');
  if (!wrap) return;
  if (!total) { wrap.innerHTML = ''; return; }

  const cur = state.page;
  const numbers = [];
  const add = (n) => { if (n >= 1 && n <= pages && !numbers.includes(n)) numbers.push(n); };
  add(1);
  for (let i = cur - 1; i <= cur + 1; i += 1) add(i);
  add(pages);
  numbers.sort((a, b) => a - b);

  let html = `<span>${escapeHtml(t('admin.pagination.results', { n: total }))}</span><div class="pages">`;
  html += `<button type="button" data-page="${cur - 1}" ${cur <= 1 ? 'disabled' : ''} aria-label="${escapeHtml(t('admin.pagination.prev'))}"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>`;
  let prev = 0;
  for (const n of numbers) {
    if (prev && n - prev > 1) html += '<span>…</span>';
    html += `<button type="button" data-page="${n}" class="${n === cur ? 'active' : ''}">${n}</button>`;
    prev = n;
  }
  html += `<button type="button" data-page="${cur + 1}" ${cur >= pages ? 'disabled' : ''} aria-label="${escapeHtml(t('admin.pagination.next'))}"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>`;
  html += '</div>';
  wrap.innerHTML = html;
}

function initAppealsControls() {
  const bind = (id, key, eventName = 'change') => {
    const el = $(`#${id}`);
    if (!el) return;
    el.addEventListener(eventName, () => {
      state.filters[key] = el.value;
      state.page = 1;
      renderAppeals();
    });
  };
  bind('a-search', 'query', 'input');
  bind('a-status', 'status');
  bind('a-category', 'category');
  bind('a-priority', 'priority');
  bind('a-anon', 'anonymous');
  bind('a-due', 'due');
  bind('a-sort', 'sort');

  // Tarix aralığı: dövr seçimi + əl ilə tarix (2 ilə qədər)
  setDateLimits();
  const periodSel = $('#a-period');
  if (periodSel) {
    periodSel.value = state.filters.period || 'all';
    periodSel.addEventListener('change', () => {
      applyPeriod(periodSel.value);
      state.page = 1;
      validateDateFilters();
      renderAppeals();
    });
  }

  const bindDate = (id, key) => {
    const el = $(`#${id}`);
    if (!el) return;
    el.addEventListener('change', () => {
      let value = el.value || '';
      if (value && isOlderThanTwoYears(value)) {
        // 2 ildən köhnə tarix seçilə bilməz — minimuma düzəldilir
        const min = el.min || '';
        value = min;
        el.value = min;
      }
      state.filters[key] = value;
      // Əl ilə tarix dəyişdikdə dövr «Fərdi aralıq» olur
      if (state.filters.from || state.filters.to) {
        state.filters.period = 'custom';
        if (periodSel) periodSel.value = 'custom';
      } else {
        state.filters.period = 'all';
        if (periodSel) periodSel.value = 'all';
      }
      state.page = 1;
      validateDateFilters();
      renderAppeals();
    });
  };
  bindDate('a-from', 'from');
  bindDate('a-to', 'to');

  $('#a-perpage')?.addEventListener('change', (e) => {
    state.perPage = Number(e.target.value) || 25;
    state.page = 1;
    renderAppeals();
  });

  $('#a-reset')?.addEventListener('click', () => {
    state.filters = { query: '', status: 'all', category: 'all', priority: 'all', anonymous: 'all', from: '', to: '', due: 'all', sort: 'newest', period: 'all' };
    state.page = 1;
    const setVal = (id, val) => { const el = $(`#${id}`); if (el) el.value = val; };
    setVal('a-search', '');
    setVal('a-status', 'all');
    setVal('a-category', 'all');
    setVal('a-priority', 'all');
    setVal('a-anon', 'all');
    setVal('a-from', '');
    setVal('a-to', '');
    setVal('a-due', 'all');
    setVal('a-sort', 'newest');
    setVal('a-period', 'all');
    setVal('a-perpage', String(state.perPage));
    const errEl = $('#a-date-error'); if (errEl) errEl.textContent = '';
    renderAppeals();
  });

  $('#a-export-csv')?.addEventListener('click', () => {
    exportCsv(getFiltered(), 'bdu-muracietler');
  });

  $('#appeals-pagination')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]');
    if (!btn || btn.disabled) return;
    state.page = Number(btn.dataset.page);
    renderAppeals();
    $('#appeals-toolbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('#appeals-tbody')?.addEventListener('click', (e) => {
    const row = e.target.closest('[data-appeal-row]');
    if (row) openAppealDetail(row.dataset.appealRow);
  });
  $('#appeals-tbody')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('[data-appeal-row]');
    if (row) { e.preventDefault(); openAppealDetail(row.dataset.appealRow); }
  });

  $('#recent-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-appeal]');
    if (btn) openAppealDetail(btn.dataset.openAppeal);
  });
}

function downloadFile(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportCsv(list, baseName) {
  if (!list.length) {
    showToast(t('admin.settings.exportEmpty'), 'info');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(`${baseName}-${stamp}.csv`, toCsv(list, ';'), 'text/csv;charset=utf-8');
  showToast(t('admin.settings.exportCsvDone', { n: list.length }), 'success');
}

/* ------------------------------------------------------------------ */
/* Müraciət detalları modalı                                           */
/* ------------------------------------------------------------------ */

function openAppealDetail(code) {
  state.detailCode = code;
  state.detail = null;
  state.detailAttachments = [];
  const modal = $('#detail-modal');
  if (!modal) return;
  $('#detail-loading').hidden = false;
  $('#detail-content').hidden = true;
  $('#detail-title').textContent = t('admin.detail.title');
  $('#detail-code').textContent = code || '';
  const badge = $('#detail-status-badge');
  if (badge) { badge.textContent = '—'; badge.className = 'badge status-neutral'; }
  openModal('detail-modal');
  loadAppealDetail(code);
}

async function loadAppealDetail(code) {
  try {
    const appeal = await getAppeal(code);
    if (!appeal) {
      showToast(t('admin.detail.notFound'), 'error');
      closeModal('detail-modal');
      return;
    }
    state.detail = appeal;
    try {
      state.detailAttachments = await listAttachments(code);
    } catch {
      state.detailAttachments = [];
    }
    renderDetail();
    $('#detail-loading').hidden = true;
    $('#detail-content').hidden = false;
  } catch (err) {
    showToast(err?.message || t('admin.detail.loadError'), 'error');
    closeModal('detail-modal');
  }
}

function renderDetail() {
  if(state.detail) workflowPanel(state.detail)
  const a = state.detail;
  if (!a) return;

  const status = STATUSES[a.status] || STATUSES.new;
  const cat = getCategory(a.category);

  $('#detail-title').textContent = a.subject || t('admin.detail.title');
  $('#detail-code').textContent = `${a.code} · ${formatDate(a.created_at)}`;
  const badge = $('#detail-status-badge');
  badge.textContent = status.label;
  badge.className = `badge ${status.cls}`;

  const fieldRows = [
    [t('admin.detail.field.category'), cat.label],
    [t('admin.detail.field.direction'), localizeUnit(a.direction || cat.unitCanonical)],
    [t('admin.detail.field.subject'), a.subject],
    [t('admin.detail.field.description'), a.description],
    [t('admin.detail.field.priority'), getPriorityLabel(a.priority)],
    [t('admin.detail.field.faculty'), a.faculty ? localizeFaculty(a.faculty) : '—'],
    [t('admin.detail.field.level'), a.study_level ? getLevelLabel(a.study_level) : '—'],
    [t('admin.detail.field.type'), a.anonymous ? t('type.anonymous') : t('type.named')],
    [t('admin.detail.field.name'), a.anonymous ? t('review.anonHiddenAdmin') : (a.full_name || '—')],
    [t('admin.detail.field.email'), a.anonymous ? t('review.anonHiddenAdmin') : (a.email || '—')],
    [t('admin.detail.field.phone'), a.anonymous ? t('review.anonHiddenAdmin') : (a.phone || '—')],
    [t('admin.detail.field.created'), formatDate(a.created_at)],
    [t('admin.detail.field.updated'), formatDate(a.updated_at || a.created_at)],
    [t('admin.detail.field.due'), a.due_date ? formatDate(`${a.due_date}T12:00:00`, { withTime: false }) : '—'],
    [t('admin.detail.field.replies'), String((a.history || []).filter((h) => h.type === 'reply').length)]
  ];
  $('#detail-fields').innerHTML = fieldRows.map(([label, value]) => `
    <div class="detail-row">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(String(value))}</dd>
    </div>
  `).join('');

  const attWrap = $('#detail-attachments');
  const atts = state.detailAttachments.length
    ? state.detailAttachments
    : (a.attachments || []).map((x) => ({ name: x.name, path: x.path, size: x.size }));
  attWrap.innerHTML = atts.length
    ? atts.map((f) => `
        <button type="button" class="file-chip" data-admin-attachment="${escapeHtml(f.path)}">
          <i class="fa-solid fa-paperclip" aria-hidden="true"></i>
          ${escapeHtml(String(f.name).replace(/^\d+-/, ''))}${f.size ? ` <small>(${escapeHtml(formatBytes(f.size))})</small>` : ''}
        </button>
      `).join('')
    : `<span class="muted small">${escapeHtml(t('admin.detail.noFiles'))}</span>`;

  const timeline = $('#detail-timeline');
  const history = [...(a.history || [])].sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  timeline.innerHTML = history.map((h) => {
    const label = getHistoryTypeLabel(h.type);
    const cls = h.type === 'reply' ? 'tl-reply' : h.type === 'status' ? 'tl-status' : h.type === 'user_message' ? 'tl-user' : 'tl-default';
    let body;
    if (h.type === 'status' && h.status) {
      body = `${escapeHtml(label)}: <strong>${escapeHtml(getStatusLabel(h.status))}</strong>${h.text ? ` — ${escapeHtml(h.text)}` : ''}`;
    } else if (h.text) {
      body = escapeHtml(h.text);
    } else {
      body = escapeHtml(label);
    }
    const who = h.by === 'admin' ? t('admin.role.admin') : h.by === 'user' ? t('admin.role.applicant') : h.by === 'system' ? t('admin.role.system') : '';
    return `
      <li class="tl-item ${cls}">
        <span class="tl-dot" aria-hidden="true"></span>
        <div class="tl-body">
          <div class="tl-top">
            <span class="tl-type">${escapeHtml(label)}</span>
            <time datetime="${escapeHtml(h.at)}">${escapeHtml(formatDate(h.at))}</time>
          </div>
          <p>${body}</p>
          ${who ? `<span class="tl-by">${escapeHtml(who)}</span>` : ''}
        </div>
      </li>
    `;
  }).join('') || `<li class="tl-empty">${escapeHtml(t('admin.detail.emptyHistory'))}</li>`;

  const statusSel = $('#d-status');
  statusSel.innerHTML = STATUS_ORDER.map((s) => `<option value="${s}" ${s === a.status ? 'selected' : ''}>${escapeHtml(getStatusLabel(s))}</option>`).join('');

  const dirSel = $('#d-direction');
  const currentDirCanonical = a.direction || cat.unitCanonical || '';
  const canonicalDirs = Array.from(new Set([currentDirCanonical, ...DIRECTIONS].filter(Boolean)));
  dirSel.innerHTML = canonicalDirs.map((d) => {
    const label = localizeUnit(d);
    return `<option value="${escapeHtml(d)}" ${d === currentDirCanonical ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  }).join('');
  $('#d-status-note').value = '';
  const dueInput = $('#d-due');
  if (dueInput) dueInput.value = a.due_date || '';

  // E-poçt qutusu
  const emailRow = $('#d-reply-email-row');
  const emailCheck = $('#d-reply-email');
  const emailHint = $('#d-reply-email-hint');
  const hasEmail = !a.anonymous && Boolean(a.email);
  if (emailRow) emailRow.hidden = !hasEmail;
  if (emailCheck) {
    if (!hasEmail) emailCheck.checked = false;
    emailCheck.disabled = !hasEmail;
  }
  if (emailHint) {
    emailHint.textContent = hasEmail ? '' : t('admin.detail.emailNoAddress');
  }

  const replyType = $('#d-reply-type');
  if (replyType) {
    const isNote = replyType.value === 'note';
    if (emailRow) emailRow.hidden = isNote || !hasEmail;
  }
}

function initDetailModal() {
  const modal = $('#detail-modal');
  if (!modal) return;

  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-detail]')) closeModal('detail-modal');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal('detail-modal');
  });

  // Cavab növü «Qeyd» olsa e-poçt seçimi gizlənir
  $('#d-reply-type')?.addEventListener('change', () => {
    const a = state.detail;
    const row = $('#d-reply-email-row');
    if (!row || !a) return;
    const hasEmail = !a.anonymous && Boolean(a.email);
    row.hidden = $('#d-reply-type').value === 'note' || !hasEmail;
  });

  $('#detail-attachments')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-admin-attachment]');
    if (!btn) return;
    try {
      const url = await getAttachmentUrl(btn.dataset.adminAttachment, 120);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast(err?.message || t('admin.detail.loadError'), 'error');
    }
  });

  $('#d-status-save')?.addEventListener('click', async () => {
    const a = state.detail;
    if (!a) return;
    const status = $('#d-status').value;
    const direction = $('#d-direction').value;
    const note = ($('#d-status-note').value || '').trim();
    const btn = $('#d-status-save');
    setLoading(btn, true);
    try {
      await updateAppealStatus(a.code, status, { note, by: 'admin', direction });
      const updated = await getAppeal(a.code);
      if (updated) {
        state.detail = updated;
        replaceInList(updated);
        renderDetail();
      }
      showToast(t('admin.detail.saved'), 'success');
    } catch (err) {
      showToast(err?.message || t('admin.detail.saveFailed'), 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  // Son tarix
  $('#d-due-save')?.addEventListener('click', async () => {
    const a = state.detail;
    if (!a) return;
    const value = ($('#d-due')?.value || '').trim();
    const btn = $('#d-due-save');
    setLoading(btn, true);
    try {
      const fresh = await getAppeal(a.code);
      if (!fresh) throw new Error(t('admin.detail.notFound'));
      fresh.due_date = value || '';
      fresh.history = fresh.history || [];
      fresh.history.push({
        id: `h-${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        type: value ? 'deadline' : 'note',
        text: value ? `${t('history.deadline')}: ${value}` : t('admin.detail.deadlineHint'),
        by: 'admin'
      });
      const saved = await saveAppeal(fresh);
      state.detail = saved;
      replaceInList(saved);
      renderDetail();
      showToast(t('admin.detail.deadlineSaved'), 'success');
    } catch (err) {
      showToast(err?.message || t('admin.detail.saveFailed'), 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  $('#d-reply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = state.detail;
    if (!a) return;
    const type = $('#d-reply-type').value;
    const text = ($('#d-reply-text').value || '').trim();
    if (text.length < 2) {
      showToast(t('admin.detail.replyTextRequired'), 'error');
      return;
    }
    const resolve = $('#d-reply-resolve').checked;
    const sendEmail = type === 'reply' && Boolean($('#d-reply-email')?.checked) && !a.anonymous && Boolean(a.email);
    const btn = $('#d-reply-submit');
    setLoading(btn, true);
    try {
      await appendToAppeal(a.code, { type, text, by: 'admin' });
      if (resolve && type === 'reply' && a.status !== 'resolved') {
        await updateAppealStatus(a.code, 'resolved', { note: 'Cavab göndərildi.', by: 'admin' });
      }
      let updated = await getAppeal(a.code);
      if (updated) {
        state.detail = updated;
        replaceInList(updated);
        renderDetail();
      }
      $('#d-reply-text').value = '';
      $('#d-reply-resolve').checked = false;
      showToast(type === 'reply' ? t('admin.detail.replySent') : t('admin.detail.noteAdded'), 'success');

      // E-poçtla göndərmə — mail proqramı (mailto:) avtomatik açılır
      if (sendEmail) {
        openMailCompose({ to: a.email, code: a.code, subject: a.subject, text });
        showToast(t('admin.detail.mailOpened', { to: a.email }), 'success', 5000);
        const check = $('#d-reply-email');
        if (check) check.checked = false;
      }
    } catch (err) {
      showToast(err?.message || t('admin.detail.replyFailed'), 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  $('#d-delete')?.addEventListener('click', async () => {
    const a = state.detail;
    if (!a) return;
    const confirmed = window.confirm(t('admin.detail.deleteConfirm', { code: a.code }));
    if (!confirmed) return;
    const btn = $('#d-delete');
    setLoading(btn, true);
    try {
      await deleteAppeal(a.code);
      state.appeals = state.appeals.filter((x) => x.code !== a.code);
      writeCache(state.appeals);
      state.detail = null;
      closeModal('detail-modal');
      renderCurrentView();
      showToast(t('admin.detail.deleted'), 'success');
    } catch (err) {
      showToast(err?.message || t('admin.detail.deleteFailed'), 'error');
    } finally {
      setLoading(btn, false);
    }
  });
}

function replaceInList(updated) {
  const idx = state.appeals.findIndex((x) => x.code === updated.code);
  if (idx >= 0) state.appeals[idx] = updated;
  else state.appeals.unshift(updated);
  renderCurrentView();
}

/* ------------------------------------------------------------------ */
/* E-poçtla göndərmə (mail proqramı — mailto:)                         */
/* ------------------------------------------------------------------ */

/** Cavabı mail proqramının yazma pəncərəsində açır (mailto: linki). */
function openMailCompose({ to, code, subject, text }) {
  if (!to) return false;
  const mailSubject = subject
    ? `BDU Müraciət ${code}: ${subject}`
    : `BDU Müraciət ${code}`;
  const body = (
    `Salam,\n\n` +
    `«${code}» kodlu müraciətiniz üzrə cavab:\n\n` +
    `${text}\n\n` +
    `Müraciətin mövzusu: ${subject || '—'}\n` +
    `Statusu izləmək üçün saytda müraciət kodunu daxil edin.\n\n` +
    `${CONFIG.site.organization}\n` +
    `${CONFIG.site.name}\n`
  );
  const href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(body)}`;
  try {
    const a = document.createElement('a');
    a.href = href;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    try { window.location.href = href; return true; } catch { return false; }
  }
}

/* ------------------------------------------------------------------ */
/* Başlanğıc                                                           */
/* ------------------------------------------------------------------ */

let adminUiReady = false;

function initAdminUI() {
  if (adminUiReady) return;
  adminUiReady = true;

  $$('.admin-nav button').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.adminNav));
  });
  $('#refresh-btn')?.addEventListener('click', () => { clearCache(); loadAllAppeals(); });

  initAppealsControls();
  initDetailModal();

  setView('dashboard');
}

/** Dil dəyişdikdə bütün interfeysi yeniləyir */
function handleLangChange() {
  applyTranslations(document);
  const title = $('#admin-view-title');
  if (title) title.textContent = viewTitle(state.view);
  const userLabel = $('#admin-user-label');
  if (userLabel) userLabel.textContent = adminLabel();
  renderSetupBanner();
  renderCurrentView();
  if (state.detail) renderDetail();
}

function init() {
  initTheme();
  $$('[data-lang-select]').forEach((sel) => initLangSelect(sel));
  applyTranslations(document);
  initLoginUi();
  onLangChange(() => handleLangChange());

  if (readSession()) {
    enterAdmin();
  } else {
    showLogin();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

void categoryUnitCanonical;

import {matches,metrics} from './workflow.js'
function dashboardInsights(){
  let el=$('#insights')
  if(!el){
    el=document.createElement('div')
    el.id='insights'
    $('#kpi-grid').after(el)
  }
  const m=metrics(state.appeals,a=>localizeUnit(a.direction||getCategory(a.category).unitCanonical))
  function panel(title,rows){
    return `<section class="flow-card"><strong>${title}</strong>${rows.map(([label,n])=>
      `<div class="flow-row"><span>${escapeHtml(label)}</span><b>${n}</b></div>`).join('')||'<p>—</p>'}</section>`
  }
  el.innerHTML=panel('İcra göstəriciləri',[['Müraciət sayı',state.appeals.length],['Orta həll müddəti (saat)',m.average],['Birləşdirilmiş qruplar',new Set(state.appeals.map(a=>a.cluster).filter(Boolean)).size]])+
    panel('Ən çox rast gəlinən problemlər',m.issues)+panel('Şöbələr üzrə açıq müraciətlər',m.loads)
}
function workflowPanel(a){
  let el=$('#workflow-panel')
  if(!el){
    el=document.createElement('section')
    el.id='workflow-panel'
    el.className='flow-card'
    $('#detail-fields').after(el)
  }
  const linked=state.appeals.filter(b=>a.cluster&&a.cluster===b.cluster&&a.code!==b.code)
  const candidates=matches(a,state.appeals)
  el.innerHTML=`<label>İcra müddəti <input type="date" value="${escapeHtml(a.due_date||'')}"></label>
    <button type="button" class="btn btn-outline btn-sm">Tarixi saxla</button>
    <p><strong>Əlaqəli müraciətlər · ${linked.length}</strong></p><div class="links"></div>
    <p><strong>Oxşar problemlər · ${candidates.length}</strong></p>
    <small>Mətn oxşarlığına görə təkliflər. Birləşdirmə hər iki müraciətin tarixçəsini və ayrıca cavab imkanını saxlayır.</small>
    <div class="suggestions"></div><div class="flow-row"><input placeholder="Digər müraciətin kodu" aria-label="Digər müraciətin kodu"><button type="button" class="btn btn-primary btn-sm">Birləşdir</button></div>
    <span role="status"></span>`
  const buttons=el.querySelectorAll('button')
  const inputs=el.querySelectorAll('input')
  function row(b,score){
    const line=document.createElement('div')
    line.className='flow-row'
    const link=document.createElement('button')
    link.type='button'
    link.className='btn btn-outline btn-sm'
    link.textContent=b.code
    link.onclick=()=>openAppealDetail(b.code)
    line.append(link,document.createTextNode(b.subject))
    if(score){
      const button=document.createElement('button')
      button.type='button'
      button.className='btn btn-primary btn-sm'
      button.textContent=score+'% · Birləşdir'
      button.onclick=()=>merge(b.code)
      line.append(button)
    }
    el.querySelector(score?'.suggestions':'.links').append(line)
  }
  linked.forEach(b=>row(b))
  candidates.slice(0,5).forEach(({b,score})=>row(b,score))
  async function change(action){
    const status=el.querySelector('[role=status]')
    const controls=el.querySelectorAll('button')
    controls.forEach(b=>b.disabled=true)
    try{
      const fresh=await getAppeal(a.code)
      if(!fresh||fresh.updated_at!==a.updated_at) throw Error('Məlumat dəyişib. Müraciəti yenidən açın.')
      await action(fresh)
      if(state.detail===a){
        state.detail=state.appeals.find(b=>b.code===a.code)
        renderDetail()
      }
      showToast('Yadda saxlanıldı','success')
    }catch(e){status.textContent=e.message}
    finally{controls.forEach(b=>b.disabled=false)}
  }
  buttons[0].onclick=()=>change(async fresh=>{
    fresh.due_date=inputs[0].value
    replaceInList(await saveAppeal(fresh))
  })
  function merge(code){
    const b=state.appeals.find(x=>x.code===code)
    if(!b||code===a.code||linked.some(x=>x.code===code)){
      el.querySelector('[role=status]').textContent='Başqa, əlaqəsiz müraciətin kodunu daxil edin.'
      return
    }
    if(!confirm(a.code+' və '+code+' eyni problem kimi birləşdirilsin?')) return
    change(async fresh=>{
      const other=await getAppeal(code)
      if(!other||other.updated_at!==b.updated_at) throw Error('Siyahını yeniləyin.')
      if(fresh.cluster&&other.cluster) throw Error('İki mövcud qrupu birləşdirmək mümkün deyil.')
      const cluster=fresh.cluster||other.cluster||crypto.randomUUID()
      for(const item of [fresh,other]){
        if(!item.cluster){
          const saved=await saveAppeal({...item,cluster})
          replaceInList(saved)
          if(item===fresh) Object.assign(a,saved)
        }
      }
    })
  }
  buttons[1].onclick=()=>merge(inputs[1].value.trim().toUpperCase())
}

