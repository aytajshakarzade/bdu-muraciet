import { boot, enrich, celebrate, draftCard, tracking, speak, avatar, notifyChange, draftFields } from './bilik.js'
import { analyse } from './intelligence.js'
import { quickReply } from './dialogue.js';
/**
 * BDU Müraciət Sistemi — ictimai tətbiq
 * Router: / (ana səhifə), /apply (sorğu göndər), /track (izləmə), /account (hesab)
 * (History API — URL-də # işarəsi istifadə olunmur)
 *
 * Dəstəklənən dillər: az · en · ru · tr  (i18n/index.js)
 * Tema: gecə / gündüz rejimi (theme.js)
 * Çatbot pəncərəsi: sürükləmə, ölçü dəyişmə, tam ekran (chat_position.js)
 */
import { CONFIG } from './config.js';
import {
  CATEGORIES, CATEGORY_GROUPS, STATUSES, FACULTY_OPTIONS, STUDY_LEVELS,
  PROCESS_STAGES, localizeUnit, localizeFaculty, getLevelLabel,
  getPriorityLabel, getStatusLabel, getHistoryTypeLabel, categoryUnitCanonical,
  isAnonRecommended, isAnonAllowed, PRIORITY_ORDER
} from './constants.js';
import {
  escapeHtml, formatDate, formatBytes, validateStep, validateAppeal,
  getCategory, truncate, isValidEmail
} from './utils.js';
import {
  createAppeal, verifyAppealAccess, appendToAppeal,
  downloadAttachment, pingAi,
  listSavedAppeals, saveLocalAppeal, removeLocalAppeal, rememberAccess, forgetAccess, clearPrivateSession,
  searchAppealsByEmail
} from './store.js';
import { getSuggestedQuestions, answerQuestion } from './chatbot.js';
import { initAccount, openAccount, handleAuthRedirect, updateAccountIndicator } from './account.js';
import { initAuth, getAuthState, subscribeAuth } from './auth.js';
import { $, $$, showToast, copyText, setLoading, clearErrors, showFieldErrors } from './ui.js';
import { initTheme } from './theme.js';
import {
  t, applyTranslations, initLangSelect, onLangChange, getLang
} from './i18n/index.js';
import { initChatWindow } from './chat_position.js';

const state = {
  route: 'home',
  apply: { step: 1, files: [], submitting: false, lastResult: null },
  track: {
    tab: 'code', code: '', appeal: null, attachments: [],
    open: false, busy: false, epoch: 0, emailQuery: '', emailResults: []
  },
  chat: { open: false, busy: false, messages: [], aiUrl: '', aiOnline: null, escHandled: false }
};

/** Çatbot pəncərəsi idarəçisi (chat_position.js) */
let chatWin = null;
let chatReturnFocus=null;

/** Sürətli suallardan çıxarılmışlar (cari sessiya) */
const removedSuggestions = new Set();

function vibrate(ms = 10) {
  if (navigator.vibrate) {
    try { navigator.vibrate(ms); } catch { /* dəstəklənmir */ }
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

const ROUTE_PATHS = { home: '/', apply: '/apply', track: '/track', account: '/account' };

/** Cari URL-dən marşrut və parametrləri oxuyur (History API). */
function parseLocation() {
  const path = (location.pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(location.search || '');
  if (path === '/apply' || path.startsWith('/apply/')) return { route: 'apply', params };
  if (path === '/track' || path.startsWith('/track/')) return { route: 'track', params };
  if (path === '/account' || path.startsWith('/account/')) return { route: 'account', params };
  return { route: 'home', params };
}

/** Kohne #/... linklerini temiz URL-e cevirir (geri uygunluq). */
function migrateLegacyHash() {
  const raw = location.hash || '';
  if (!raw || raw === '#') return;
  if (!raw.startsWith('#/')) return;
  const inner = raw.slice(1);
  const [pathPart, query = ''] = inner.split('?');
  const path = ROUTE_PATHS[{ '/': 'home', '/apply': 'apply', '/track': 'track', '/account': 'account' }[pathPart]] || '/';
  history.replaceState(null, '', query ? `${path}?${query}` : path);
}

function navigate(route, params) {
  const path = ROUTE_PATHS[route] || '/';
  const url = params ? `${path}?${params}` : path;
  const current = `${location.pathname}${location.search}`;
  if (current !== url) {
    history.pushState({ route }, '', url);
  }
  renderRoute();
}

/** Daxili linklər üçün SPA naviqasiyası (səhifə yenidən yüklənmir). */
function handleInternalLinkClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest ? e.target.closest('a[href]') : null;
  if (!a) return;
  if (a.target && a.target !== '_self') return;
  if (a.hasAttribute('download')) return;
  const href = a.getAttribute('href') || '';
  if (!href.startsWith('/') || href.startsWith('//')) return;
  const url = new URL(href, location.origin);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const known = ['/', '/apply', '/track', '/account'];
  if (!known.includes(path)) return;
  e.preventDefault();
  const target = `${path}${url.search}`;
  if (target !== `${location.pathname}${location.search}`) {
    history.pushState(null, '', target);
    renderRoute();
  } else if (state.route === 'home') {
    renderRoute();
  }
}

function renderRoute() {
  const { route, params } = parseLocation();
  state.route = route;
  document.title = routeTitle(route);

  $$('.view').forEach((view) => {
    view.hidden = view.dataset.view !== route;
  });
  $$('.main-nav a[data-nav]').forEach((link) => {
    const active = link.dataset.nav === route;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  closeMobileNav();
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (route === 'track') {
    if (params && params.get('code')) {
      const codeInput = $('#track-code');
      if (codeInput) codeInput.value = params.get('code');
    }
    renderSavedAppeals();
    $('#track-code')?.focus({ preventScroll: true });
  }
  if (route === 'apply') {
    if (state.apply.step === 1) $('#f-category')?.focus({ preventScroll: true });
  }
  if (route === 'account') {
    openAccount();
  }
}

/* ------------------------------------------------------------------ */
/* Mobil menyu                                                         */
/* ------------------------------------------------------------------ */

/** Səhifə başlığı (marşrut üzrə) */
function routeTitle(route) {
  const base = t('app.name');
  const map = {
    apply: t('nav.apply'),
    track: t('nav.track'),
    account: t('nav.account')
  };
  return map[route] ? `${map[route]} — ${base}` : base;
}

function closeMobileNav() {
  const nav = $('#main-nav');
  const toggle = $('#nav-toggle');
  if (!nav || !toggle) return;
  nav.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', t('nav.menuOpen'));
}

function initNav() {
  const toggle = $('#nav-toggle');
  const nav = $('#main-nav');
  if (!toggle || !nav) return;
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? t('nav.menuClose') : t('nav.menuOpen'));
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeMobileNav();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.header-inner')) closeMobileNav();
  });
}

/* ------------------------------------------------------------------ */
/* DİL VƏ TEMA                                                         */
/* ------------------------------------------------------------------ */

function initLang() {
  $$('[data-lang-select]').forEach((sel) => initLangSelect(sel));
  applyTranslations(document);
  updateFooterCopy();
}

/** Footer müəllif hüququ sətrini cari dildə yazır */
function updateFooterCopy() {
  const el = $('#footer-copy');
  if (!el) return;
  const year = String(new Date().getFullYear());
  el.textContent = t('footer.copyright', { year });
}

/** Dil dəyişdikdə dinamik məzmunu yeniləyir */
function handleLangChange() {
  applyTranslations(document);
  updateFooterCopy();
  refreshFormSelects();
  syncAnonAvailability();
  updateAnonRecommend();
  renderReview();
  renderRoutePreview();
  renderSavedAppeals();
  renderEmailResults();
  if(state.track.open)renderTrackResult();
  document.title = routeTitle(state.route);
  renderChatSuggestions();
  updateChatModeBadge(state.chat.aiOnline);
  // Hesab bölməsi öz abunəsi vasitəsilə yenidən çəkilir (account.js)
}

/* ------------------------------------------------------------------ */
/* SORĞU FORMASI (3 addım)                                             */
/* ------------------------------------------------------------------ */

const DRAFT_KEY = CONFIG.storageKeys.draft;
const MAX_FILES = 3;
const ALLOWED_TYPES = CONFIG.limits.attachmentTypes;

function fillSelect(select, options, placeholder) {
  if (!select) return;
  const current = select.value;
  const opts = [];
  if (placeholder !== undefined) opts.push(`<option value="">${escapeHtml(placeholder)}</option>`);
  opts.push(...options.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`));
  select.innerHTML = opts.join('');
  if (current && options.some((o) => o.value === current)) select.value = current;
}

/** Kateqoriya seçimini qruplar üzrə doldurur (<optgroup>) */
function fillCategorySelect() {
  const select = $('#f-category');
  if (!select) return;
  const current = select.value;
  const groups = CATEGORY_GROUPS.map((group) => {
    const items = CATEGORIES.filter((c) => c.group === group.id);
    if (!items.length) return '';
    return `<optgroup label="${escapeHtml(group.label)}">${
      items.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join('')
    }</optgroup>`;
  }).join('');
  select.innerHTML = `<option value="">${escapeHtml(t('apply.categoryPh'))}</option>${groups}`;
  if (current && CATEGORIES.some((c) => c.id === current)) select.value = current;
}

/** Fakültə və təhsil səviyyəsi seçimlərini cari dildə doldurur */
function refreshFormSelects() {
  fillCategorySelect();
  fillSelect(
    $('#f-faculty'),
    FACULTY_OPTIONS.map((f) => ({ value: f, label: localizeFaculty(f) })),
    t('apply.facultyPh')
  );
  fillSelect(
    $('#f-level'),
    STUDY_LEVELS.map((s) => ({ value: s.id, label: s.label })),
    t('apply.facultyPh')
  );
}

/** Kateqoriya seçiləndə göstərilən ilkin yönləndirmə önizləməsi */
function renderRoutePreview() {
  const select = $('#f-category');
  const preview = $('#route-preview');
  if (!select || !preview) return;
  const cat = CATEGORIES.find((c) => c.id === select.value);
  if (cat) {
    preview.hidden = false;
    preview.innerHTML = t('apply.routePreview', { unit: escapeHtml(cat.unit) });
  } else {
    preview.hidden = true;
    preview.innerHTML = '';
  }
}

function initApplyForm() {
  try{localStorage.removeItem(CONFIG.storageKeys.draft);localStorage.removeItem(CONFIG.storageKeys.myAppeals)}catch{}
  fillCategorySelect();
  fillSelect(
    $('#f-faculty'),
    FACULTY_OPTIONS.map((f) => ({ value: f, label: localizeFaculty(f) })),
    t('apply.facultyPh')
  );
  fillSelect(
    $('#f-level'),
    STUDY_LEVELS.map((s) => ({ value: s.id, label: s.label })),
    t('apply.facultyPh')
  );

  const form = $('#apply-form');
  if (!form) return;

  const categorySelect = $('#f-category');
  categorySelect.addEventListener('change', () => {
    renderRoutePreview();
    syncAnonAvailability();
    updateAnonRecommend();
    saveDraft();
  });

  const bindCounter = (inputId, counterId, max) => {
    const input = $(`#${inputId}`);
    const counter = $(`#${counterId}`);
    if (!input || !counter) return;
    const update = () => { counter.textContent = `${input.value.length} / ${max}`; };
    input.addEventListener('input', update);
    update();
  };
  bindCounter('f-subject', 'subject-counter', CONFIG.limits.subjectMax);
  bindCounter('f-description', 'description-counter', CONFIG.limits.descriptionMax);

  // Müraciət növü (adlı / anonim) — radio kartları
  $$('input[name="appeal_type"]').forEach((radio) => {
    radio.addEventListener('change', () => { syncAppealType(); saveDraft(); });
  });
  syncAppealType();

  // Tövsiyə blokundakı «Anonim seç» düyməsi
  $('#anon-use-btn')?.addEventListener('click', () => {
    const anonRadio = $('#f-type-anon');
    if (anonRadio) {
      anonRadio.checked = true;
      syncAppealType();
      saveDraft();
    }
  });

  const fileInput = $('#f-attachments');
  fileInput.addEventListener('change', () => {
    const errEl = $('#f-attachments-error');
    errEl.textContent = '';
    const chosen = [...fileInput.files];
    for (const file of chosen) {
      if (state.apply.files.length >= MAX_FILES) {
        errEl.textContent = t('apply.errors.fileCount', { n: MAX_FILES });
        break;
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        errEl.textContent = t('apply.errors.fileType', { name: file.name });
        continue;
      }
      if (file.size > CONFIG.limits.attachmentMaxBytes) {
        errEl.textContent = t('apply.errors.fileSize', { name: file.name });
        continue;
      }
      if (file.size === 0) {
        errEl.textContent = t('apply.errors.fileEmpty', { name: file.name });
        continue;
      }
      const dupe = state.apply.files.some((f) => f.name === file.name && f.size === file.size);
      if (dupe) continue;
      state.apply.files.push(file);
    }
    fileInput.value = '';
    renderAttachmentList();
  });

  $('#attachment-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-file]');
    if (!btn) return;
    const idx = Number(btn.dataset.removeFile);
    state.apply.files.splice(idx, 1);
    renderAttachmentList();
  });

  form.addEventListener('click', (e) => {
    const next = e.target.closest('[data-next]');
    const prev = e.target.closest('[data-prev]');
    if (next) goToStep(Number(next.dataset.next));
    if (prev) goToStep(Number(prev.dataset.prev));
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitAppeal();
  });

  form.addEventListener('input', (e) => {
    if (e.target.id === 'f-attachments') return;
    saveDraft();
  });
  form.addEventListener('change', saveDraft);

  restoreDraft();
  updateStepper();

  const catParam = new URLSearchParams(location.search || '').get('cat');
  if (catParam && CATEGORIES.some((c) => c.id === catParam)) {
    $('#f-category').value = catParam;
    $('#f-category').dispatchEvent(new Event('change'));
  }

  $('#success-track-btn')?.addEventListener('click', () => {
    const res = state.apply.lastResult;
    if (!res) return;
    state.track.code = res.code;
    navigate('track');
    setTrackTab('code');
    const codeInput = $('#track-code');
    if (codeInput) codeInput.value = res.code;
    $('#track-access-key').value=res.accessKey||'';
    $('#track-form')?.requestSubmit();
  });
  $('#success-new-btn')?.addEventListener('click', () => resetApply());
}

/** Kateqoriya anonim müraciətə imkan verirmi? — radio kartını uyğunlaşdırır */
function syncAnonAvailability() {
  const cat = $('#f-category')?.value || '';
  const allowed = isAnonAllowed(cat);
  const anonRadio = $('#f-type-anon');
  const anonOpt = $('#type-option-anon');
  const blockedNote = $('#anon-blocked');

  if (anonOpt) {
    anonOpt.classList.toggle('is-disabled', !allowed);
    anonOpt.setAttribute('aria-disabled', String(!allowed));
  }
  if (anonRadio) {
    anonRadio.disabled = !allowed;
    if (!allowed && anonRadio.checked) {
      const namedRadio = $('#f-type-named');
      if (namedRadio) namedRadio.checked = true;
    }
  }
  if (blockedNote) blockedNote.hidden = allowed || !cat;
  if (!allowed) {
    const errEl = document.getElementById('f-type-error');
    if (errEl) errEl.textContent = '';
  }
  return allowed;
}

/** Adlı / anonim seçimini UI ilə sinxronlaşdırır */
function syncAppealType() {
  const isAnon = Boolean($('#f-type-anon')?.checked);
  $$('.type-option').forEach((opt) => {
    opt.classList.toggle('is-active', Boolean(opt.querySelector('input')?.checked));
  });
  const named = $('#named-fields');
  if (named) {
    named.hidden = isAnon;
    named.querySelectorAll('input').forEach((input) => {
      input.disabled = isAnon;
      if (isAnon) input.value = '';
    });
  }
  const note = $('#anon-note');
  if (note) note.hidden = !isAnon;
  ['f-name-error', 'f-email-error', 'f-phone-error', 'f-contact-error'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  });
  updateAnonRecommend();
}

/** Həssas kateqoriyalarda anonim tövsiyə blokunu göstərir / gizlədir */
function updateAnonRecommend() {
  const box = $('#anon-recommend');
  if (!box) return;
  const cat = $('#f-category')?.value || '';
  const isAnon = Boolean($('#f-type-anon')?.checked);
  box.hidden = !(cat && isAnonRecommended(cat) && !isAnon && isAnonAllowed(cat));
}

function renderAttachmentList() {
  const list = $('#attachment-list');
  if (!list) return;
  list.innerHTML = state.apply.files.map((file, i) => `
    <li class="attachment-item">
      <span class="attachment-icon"><i class="fa-solid fa-paperclip" aria-hidden="true"></i></span>
      <span class="attachment-name">${escapeHtml(file.name)}<small>${formatBytes(file.size)}</small></span>
      <button type="button" class="icon-btn" data-remove-file="${i}" aria-label="${escapeHtml(t('apply.removeFile', { name: file.name }))}">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </li>
  `).join('');
}

function collectApplyData() {
  const v = (id) => (document.getElementById(id)?.value || '').trim();
  const anonymous = Boolean($('#f-type-anon')?.checked);
  return {
    category: v('f-category'),
    subject: v('f-subject'),
    description: v('f-description'),
    faculty: v('f-faculty'),
    study_level: v('f-level'),
    block: v('f-block'), floor: v('f-floor'),
    priority: v('f-priority') || 'normal',
    due_date: v('f-due-date'),
    anonymous,
    full_name: anonymous ? '' : v('f-name'),
    email: anonymous ? '' : v('f-email'),
    phone: anonymous ? '' : v('f-phone'),
    consent: Boolean($('#f-consent')?.checked)
  };
}

function updateStepper() {
  const step = state.apply.step;
  $$('#apply-stepper li').forEach((li) => {
    const n = Number(li.dataset.step);
    li.classList.toggle('active', n === step);
    li.classList.toggle('done', n < step);
    li.setAttribute('aria-current', n === step ? 'step' : 'false');
  });
  $$('#apply-form .form-step').forEach((fs) => {
    fs.hidden = Number(fs.dataset.step) !== step;
  });
  const success = $('#apply-success');
  const form = $('#apply-form');
  const stepper = $('#apply-stepper');
  if (success && form && stepper) {
    const done = !success.hidden;
    form.hidden = done;
    stepper.hidden = done;
  }
}

function goToStep(step) {
  const current = state.apply.step;
  const form = $('#apply-form');
  if (!form) return;

  if (step > current) {
    clearErrors(form);
    const data = collectApplyData();
    const { valid, errors } = validateStep(current, data, CONFIG.limits);
    if (!valid) {
      showFieldErrors(form, errors);
      return;
    }
  }

  state.apply.step = Math.min(3, Math.max(1, step));
  if (state.apply.step === 3) renderReview();
  updateStepper();
  const scrollTarget = $('#apply-stepper');
  if (scrollTarget) scrollTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
  saveDraft();
}

function renderReview() {
  const box = $('#review-box');
  if (!box) return;
  const d = collectApplyData();
  const cat = getCategory(d.category);
  const level = d.study_level ? getLevelLabel(d.study_level) : '—';
  const rows = [
    [t('review.category'), cat.label],
    ['Korpus / mərtəbə', (d.block||'—')+' / '+(d.floor||'—')],
    [t('review.subject'), d.subject || '—'],
    [t('review.desc'), d.description || '—'],
    [t('review.unit'), cat.unit],
    [t('review.faculty'), d.faculty ? localizeFaculty(d.faculty) : '—'],
    [t('review.level'), level],
    [t('review.priority'), getPriorityLabel(d.priority)],
    [t('review.due'), d.due_date ? formatDate(`${d.due_date}T12:00:00`, { withTime: false }) : '—'],
    [t('review.type'), d.anonymous ? t('type.anonymous') : t('type.named')],
    [t('review.name'), d.anonymous ? t('review.anonHidden') : (d.full_name || '—')],
    [t('review.email'), d.anonymous ? t('review.anonHidden') : (d.email || '—')],
    [t('review.phone'), d.anonymous ? t('review.anonHidden') : (d.phone || '—')],
    [t('review.files'), state.apply.files.length ? state.apply.files.map((f) => f.name).join(', ') : '—']
  ];
  box.innerHTML = rows.map(([label, value]) => `
    <div class="review-row">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(truncate(String(value), 300))}</dd>
    </div>
  `).join('');
}

function showDraft(visible) {
  $('#draft-bar').hidden = !visible;
  const label = $('#service-apply');
  label.dataset.i18n = visible ? 'draft.resume' : 'home.apply';
  label.textContent = t(label.dataset.i18n);
}

function saveDraft() {
  try {
    const d = collectApplyData();
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ category:d.category,faculty:d.faculty,study_level:d.study_level,priority:d.priority,anonymous:d.anonymous, saved_at: Date.now() }));
    showDraft(true);
  } catch {
    /* brauzer yaddaşı əlçatan deyilsə keç */
  }
}

function restoreDraft() {
  let draft = null;
  try {
    draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
  } catch {
    draft = null;
  }
  if (!draft || typeof draft !== 'object') return;
  showDraft(true);

  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null) el.value = value;
  };
  set('f-block', draft.block); set('f-floor', draft.floor);
  set('f-category', draft.category);
  set('f-subject', draft.subject);
  set('f-description', draft.description);
  set('f-faculty', draft.faculty);
  set('f-level', draft.study_level);
  set('f-priority', draft.priority);
  set('f-due-date', draft.due_date);

  const target = draft.anonymous ? $('#f-type-anon') : $('#f-type-named');
  if (target) target.checked = true;
  syncAppealType();
  if (!draft.anonymous) {
    set('f-name', draft.full_name);
    set('f-email', draft.email);
    set('f-phone', draft.phone);
  }
  if (draft.category) $('#f-category').dispatchEvent(new Event('change'));
  $('#f-subject')?.dispatchEvent(new Event('input'));
  $('#f-description')?.dispatchEvent(new Event('input'));
}

function clearDraft() {
  showDraft(false);
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* */ }
}

async function submitAppeal() {
  if (state.apply.submitting) return;
  const form = $('#apply-form');
  const btn = $('#submit-appeal');
  const errBox = $('#submit-error');
  if (!form) return;

  clearErrors(form);
  if (errBox) errBox.hidden = true;

  const data = collectApplyData();
  const { valid, errors } = validateAppeal(data, CONFIG.limits);
  if (!valid) {
    const firstStep = (errors.category || errors.subject || errors.description || errors.due_date) ? 1 : 2;
    state.apply.step = firstStep;
    updateStepper();
    renderReview();
    showFieldErrors(form, errors);
    if (errors.anonymous) {
      const errEl = document.getElementById('f-type-error');
      if (errEl) errEl.textContent = errors.anonymous;
    }
    form.querySelector('[aria-invalid=true],.is-invalid')?.focus();
    showToast(t('apply.checkFields'), 'error');
    return;
  }

  state.apply.submitting = true;
  setLoading(btn, true);

  try {
    const payload = {
      category: data.category,
      subject: data.subject,
      description: data.description,
      faculty: data.faculty,
      study_level: data.study_level,
      block:data.block, floor:data.floor,
      priority: data.priority,
      due_date: data.due_date || '',
      anonymous: data.anonymous,
      direction: categoryUnitCanonical(data.category) || getCategory(data.category).unitCanonical,
      full_name: data.full_name,
      email: data.email,
      phone: data.phone,
      attachments: []
    };

    const { appeal,accessKey } = await createAppeal({...payload,consent:data.consent}, state.apply.files);

    saveLocalAppeal({ code: appeal.code, subject: appeal.subject, created_at: appeal.created_at });
    rememberAccess(appeal.code,accessKey);
    state.apply.lastResult = { code: appeal.code,accessKey };
    state.apply.files = [];
    renderAttachmentList();
    clearDraft();

    const success = $('#apply-success');
    if (success) {
      $('#success-code').textContent = appeal.code;
      $('#success-access-key').textContent=accessKey||'—';
      success.hidden = false;
      form.hidden = true;
      $('#apply-stepper').hidden = true;
      success.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    celebrate();
    vibrate(30);
    showToast(t('apply.saved'), 'success');
  } catch (err) {
    if (errBox) {
      errBox.hidden = false;
      errBox.innerHTML = `<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i><p>${escapeHtml(err?.message || t('apply.failed'))}</p>`;
    }
    showToast(err?.message || t('apply.failed'), 'error');
  } finally {
    state.apply.submitting = false;
    setLoading(btn, false);
  }
}

function resetApply() {
  const form = $('#apply-form');
  if (!form) return;
  form.reset();
  clearErrors(form);
  state.apply.step = 1;
  state.apply.files = [];
  state.apply.lastResult = null;
  renderAttachmentList();
  $('#route-preview').hidden = true;
  const namedRadio = $('#f-type-named');
  if (namedRadio) namedRadio.checked = true;
  syncAppealType();
  const success = $('#apply-success');
  if (success) success.hidden = true;
  form.hidden = false;
  $('#apply-stepper').hidden = false;
  $('#f-subject').dispatchEvent(new Event('input'));
  $('#f-description').dispatchEvent(new Event('input'));
  updateStepper();
  clearDraft();
  $('#f-category')?.focus({ preventScroll: true });
  $('#apply-stepper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------------ */
/* İZLƏMƏ                                                              */
/* ------------------------------------------------------------------ */

function hideTrackedResult({forget=false}={}) {
  state.track.epoch++;
  if($('#track-message'))$('#track-message').value='';
  if(forget&&state.track.code)forgetAccess(state.track.code);
  state.track.appeal=null;state.track.open=false;state.track.code='';state.track.attachments=[];
  $('#track-result').hidden=true;
  for(const id of ['track-code-display','track-subject','track-meta','track-details','track-timeline','track-key-code','tracking-tools']) {const el=document.getElementById(id);if(el)el.textContent='';}
}

function setTrackTab(tab) {
  const isEmail = tab === 'email';
  state.track.tab = isEmail ? 'email' : 'code';
  $$('.track-tab').forEach((btn) => {
    const active = btn.dataset.trackTab === state.track.tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex=active?0:-1;
  });
  const pCode = $('#track-panel-code');
  const pEmail = $('#track-panel-email');
  if (pCode) pCode.hidden = isEmail;
  if (pEmail) pEmail.hidden = !isEmail;
}

function initTrack() {
  const form = $('#track-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runTrackLookup();
    });
  }

  // İzləmə üsulu tabları
  $$('.track-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTrackTab(btn.dataset.trackTab);
      if (btn.dataset.trackTab === 'email') $('#track-email')?.focus({ preventScroll: true });
      else $('#track-code')?.focus({ preventScroll: true });
    });
  });

  $('#track-tabs')?.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const tab=e.key==='Home'?'code':e.key==='End'?'email':state.track.tab==='code'?'email':'code';
    setTrackTab(tab); $('#track-tab-'+tab)?.focus();
  });
  $('#quick-lookup-form')?.addEventListener('submit',e=>{
    e.preventDefault();
    const input=$('#quick-lookup-code');
    const code=input.value.trim().toUpperCase();
    input.value='';
    hideTrackedResult();
    navigate('track');setTrackTab('code');
    $('#track-code').value=code;$('#track-access-key').value='';
    if(code)$('#track-access-key').focus({preventScroll:true});else $('#track-code').focus({preventScroll:true});
  });

  // E-poçt ilə axtarış forması
  $('#track-email-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    runEmailLookup();
  });

  // E-poçt nəticələrindən müraciəti açmaq
  $('#track-email-results')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-email-appeal]');
    if (!btn) return;
    const code = btn.dataset.emailAppeal;
    const found = (state.track.emailResults || []).find((a) => a.code === code);
    if (found) {hideTrackedResult();openTrackedAppeal(found, { save: false });}
  });

  const list = $('#saved-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-saved]');
      if (removeBtn) {
        e.preventDefault();
        removeLocalAppeal(removeBtn.dataset.removeSaved);
        renderSavedAppeals();
        return;
      }
      const item = e.target.closest('[data-saved-code]');
      if (!item) return;
      const codeInput = $('#track-code');
      if (codeInput) codeInput.value = item.dataset.savedCode;
      state.track.code = item.dataset.savedCode;
      $('#track-access-key').value='';
      setTrackTab('code');
      runTrackLookup();
    });
  }

  $('#track-message-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const textarea = $('#track-message');
    const errEl = $('#track-message-error');
    const text = (textarea?.value || '').trim();
    if (text.length < 5) {
      if (errEl) errEl.textContent = t('track.errors.msgMin');
      return;
    }
    if (errEl) errEl.textContent = '';
    const btn = $('#track-message-submit');
    setLoading(btn, true);
    try {
      const epoch=state.track.epoch;
      const updated = await appendToAppeal(state.track.code, {
        type: 'user_message',
        text,
        by: 'user'
      });
      if(epoch!==state.track.epoch)return;
      if (updated && typeof updated === 'object' && updated.history) state.track.appeal = updated;
      textarea.value = '';
      renderTrackResult();
      showToast(t('track.msg.added'), 'success');
    } catch (err) {
      showToast(err?.message || t('track.msg.failed'), 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  $('#track-exit-btn')?.addEventListener('click', () => {
    hideTrackedResult({forget:true});
    $('#track-access-key').value='';
    renderSavedAppeals();
    $('#track-code')?.focus();
  });
}

function renderSavedAppeals() {
  const wrap = $('#saved-appeals');
  const list = $('#saved-list');
  if (!wrap || !list) return;
  const saved = listSavedAppeals();
  wrap.hidden = saved.length === 0;
  list.innerHTML = saved.map((s) => `
    <div class="saved-item">
      <button type="button" class="saved-open" data-saved-code="${escapeHtml(s.code)}">
        <span class="saved-icon"><i class="fa-solid fa-file-lines" aria-hidden="true"></i></span>
        <span class="saved-body">
          <strong>${escapeHtml(s.code)}</strong>
          <small>${escapeHtml(truncate(s.subject || t('admin.table.subject'), 60))}${s.created_at ? ` · ${escapeHtml(formatDate(s.created_at, { withTime: false }))}` : ''}</small>
        </span>
        <i class="fa-solid fa-chevron-right saved-arrow" aria-hidden="true"></i>
      </button>
      <button type="button" class="icon-btn saved-remove" data-remove-saved="${escapeHtml(s.code)}" aria-label="${escapeHtml(t('track.savedRemove'))}">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  `).join('');
}

function renderEmailResults() {
  const wrap = $('#track-email-results');
  if (!wrap) return;
  const list = state.track.emailResults || [];
  const queried = Boolean(state.track.emailQuery);
  if (!queried) { wrap.innerHTML = ''; return; }
  if (!list.length) {
    wrap.innerHTML = `<div class="notice notice-warning"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><p>${escapeHtml(t('track.email.notFound'))}</p></div>`;
    return;
  }
  wrap.innerHTML = `<p class="muted small">${escapeHtml(t('track.email.found', { n: list.length }))}</p>` + list.map((a) => {
    const st = STATUSES[a.status] || STATUSES.new;
    return `
      <button type="button" class="email-result" data-email-appeal="${escapeHtml(a.code)}">
        <span class="saved-icon"><i class="fa-solid fa-file-lines" aria-hidden="true"></i></span>
        <span class="email-result-main">
          <strong>${escapeHtml(truncate(a.subject || '—', 70))}</strong>
          <small>${escapeHtml(a.code)} · ${escapeHtml(formatDate(a.created_at))}</small>
        </span>
        <span class="badge ${st.cls}">${escapeHtml(st.label)}</span>
      </button>`;
  }).join('');
}

async function runEmailLookup() {
  const input = $('#track-email');
  const errEl = $('#track-email-error');
  const btn = $('#track-email-submit');
  const email = (input?.value || '').trim();
  hideTrackedResult(); const epoch=state.track.epoch;state.track.emailQuery='';state.track.emailResults=[];renderEmailResults();
  if (errEl) errEl.textContent = '';

  if (!isValidEmail(email)) {
    if (errEl) errEl.textContent = t('track.errors.emailReq');
    input?.focus();
    return;
  }

  setLoading(btn, true);
  try {
    const list = await searchAppealsByEmail(email);
    if(epoch!==state.track.epoch)return;
    state.track.emailQuery = email;
    state.track.emailResults = list || [];
    renderEmailResults();
  } catch (err) {
    if (epoch===state.track.epoch&&errEl) errEl.textContent = err?.message || t('track.email.error');
  } finally {
    setLoading(btn, false);
  }
}

/** Tapılmış müraciəti izləmə nəticəsində göstərir */
async function openTrackedAppeal(appeal, { save = false } = {}) {
  state.track.code = appeal.code;
  state.track.appeal = appeal;
  state.track.open = true;
  if (save) {
    saveLocalAppeal({
      code: appeal.code,
      subject: appeal.subject,
      created_at: appeal.created_at
    });
  }
  state.track.attachments = appeal.attachments || [];
  renderSavedAppeals();
  renderTrackResult();
  $('#track-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function runTrackLookup() {
  const codeInput = $('#track-code');
  const errEl = $('#track-error');
  const btn = $('#track-submit');
  const code = (codeInput?.value || '').trim().toUpperCase();
  if(state.track.busy)return;
  hideTrackedResult();
  const epoch=state.track.epoch;

  if (errEl) errEl.textContent = '';
  if (!code) {
    if (errEl) errEl.textContent = t('track.errors.codeReq');
    codeInput?.focus();
    return;
  }
  if (!/^BDU-\d{4}-[A-F0-9]{20}$/.test(code)) {
    if (errEl) errEl.textContent = t('track.errors.codeFormat');
    codeInput?.focus();
    return;
  }

  state.track.busy=true;
  setLoading(btn, true);
  try {
    const res = await verifyAppealAccess(code,$('#track-access-key')?.value.trim());
    if(epoch!==state.track.epoch)return;
    if (!res.ok) {
      if (errEl) errEl.textContent = res.reason || t('track.failed');
      $('#track-result').hidden = true;
      return;
    }
    $('#track-access-key').value='';
    await openTrackedAppeal(res.appeal, { save: true });
  } catch (err) {
    if (epoch===state.track.epoch&&errEl) errEl.textContent = err?.message || t('track.failed');
  } finally {
    state.track.busy=false;
    setLoading(btn, false);
  }
}

/** Proses mərhələlərinin siyahısı üçün vəziyyət müəyyən edir */
function stageState(index, status) {
  if (status === 'rejected') return 'rejected';
  const order = PROCESS_STAGES.map((s) => s.status);
  const curIdx = Math.max(0, order.indexOf(status));
  if (index < curIdx) return 'done';
  if (index === curIdx) return 'current';
  return 'pending';
}

/** Son tarix çipinin mətni və sinfi */
function dueChipInfo(dueDate, status) {
  if (!dueDate) return null;
  const due = Date.parse(`${dueDate}T23:59:59`);
  if (Number.isNaN(due)) return null;
  const closed = status === 'resolved' || status === 'rejected';
  const diffDays = Math.ceil((due - Date.now()) / 86400000);
  if (diffDays < 0) {
    return { cls: closed ? 'is-ok' : 'is-overdue', text: t('track.due.overdue'), date: dueDate };
  }
  if (diffDays === 0) return { cls: 'is-soon', text: t('track.due.today'), date: dueDate };
  return { cls: diffDays <= 3 ? 'is-soon' : 'is-ok', text: t('track.due.soon', { n: diffDays }), date: dueDate };
}

function renderTrackResult() {
  const appeal = state.track.appeal;
  const wrap = $('#track-result');
  if (!appeal || !wrap) return;
  wrap.hidden = false;

  tracking(appeal);
  const status = STATUSES[appeal.status] || STATUSES.new;
  const category = getCategory(appeal.category);

  $('#track-code-display').textContent = appeal.code;
  $('#track-subject').textContent = appeal.subject;

  const badge = $('#track-status-badge');
  badge.textContent = status.label;
  badge.className = `badge ${status.cls}`;

  const dueInfo = dueChipInfo(appeal.due_date, appeal.status);
  $('#track-meta').innerHTML = `
    <div class="meta-item"><span class="muted small" id="live-check" role="status">Avtomatik yoxlama · 10 saniyə</span>${appeal.cluster ? "<strong>Əlaqəli problem qrupunda</strong>" : ""}${!appeal.due_date ? "<strong>İcra müddəti təyin edilməyib</strong>" : ""}</div>
    <div class="meta-item"><span class="muted small">${escapeHtml(t('track.meta.sent'))}</span><strong>${escapeHtml(formatDate(appeal.created_at))}</strong></div>
    <div class="meta-item"><span class="muted small">${escapeHtml(t('track.meta.category'))}</span><strong>${escapeHtml(category.label)}</strong></div>
    <div class="meta-item"><span class="muted small">${escapeHtml(t('track.meta.forwarded'))}</span><strong>${escapeHtml(localizeUnit(appeal.direction || category.unitCanonical))}</strong></div>
    <div class="meta-item"><span class="muted small">${escapeHtml(t('track.meta.priority'))}</span><strong>${escapeHtml(getPriorityLabel(appeal.priority))}</strong></div>
    ${dueInfo ? `<div class="meta-item"><span class="muted small">${escapeHtml(t('track.meta.due'))}</span><strong><span class="due-chip ${dueInfo.cls}"><i class="fa-regular fa-calendar" aria-hidden="true"></i> ${escapeHtml(formatDate(`${dueInfo.date}T12:00:00`, { withTime: false }))} · ${escapeHtml(dueInfo.text)}</span></strong></div>` : ''}
    <div class="meta-item"><span class="muted small">${escapeHtml(t('track.meta.updated'))}</span><strong>${escapeHtml(formatDate(appeal.updated_at || appeal.created_at))}</strong></div>
  `;

  // Gedişat göstəricisi
  const progress = $('#track-progress');
  const steps = ['new', 'in_review', 'forwarded', 'resolved'];
  const curIdx = appeal.status === 'rejected' ? -1 : Math.max(0, steps.indexOf(appeal.status));
  progress.innerHTML = appeal.status === 'rejected'
    ? `<div class="progress-note progress-rejected"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i> ${escapeHtml(t('track.rejectedNote'))}</div>`
    : steps.map((s, i) => `
        <div class="progress-step ${i <= curIdx ? 'done' : ''} ${i === curIdx ? 'current' : ''}">
          <span class="progress-dot">${i <= curIdx ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : i + 1}</span>
          <span class="progress-label">${escapeHtml(getStatusLabel(s))}</span>
        </div>
      `).join('');

  // Prosesin təfərrüatı
  renderProcessDetails(appeal, status);

  // Müraciət kodu
  const sla=document.getElementById('track-sla');
  if(sla)sla.textContent=appeal.sla_due_at?'Hədəf baxılma müddəti: '+formatDate(appeal.sla_due_at):'';
  const keyCode = $('#track-key-code');
  if (keyCode) keyCode.textContent = appeal.code;

  // Təfərrüatlar
  const details = [
    [t('track.details.subject'), appeal.subject],
    [t('track.details.category'), category.label],
    [t('track.details.desc'), appeal.description],
    [t('track.details.faculty'), appeal.faculty ? localizeFaculty(appeal.faculty) : '—'],
    [t('track.details.level'), appeal.study_level ? getLevelLabel(appeal.study_level) : '—'],
    [t('track.details.type'), appeal.anonymous ? t('type.anonymous') : t('type.named')],
    [t('track.details.name'), appeal.anonymous ? '—' : (appeal.full_name || '—')],
    [t('track.details.email'), appeal.anonymous ? '—' : (appeal.email || '—')],
    [t('track.details.phone'), appeal.anonymous ? '—' : (appeal.phone || '—')],
    [t('track.details.due'), appeal.due_date ? formatDate(`${appeal.due_date}T12:00:00`, { withTime: false }) : '—']
  ];
  const detailsHtml = details.map(([label, value]) => `
    <div class="detail-row">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(String(value))}</dd>
    </div>
  `).join('');

  let attachHtml = '';
  if (appeal.attachments?.length || state.track.attachments?.length) {
    const atts = (state.track.attachments?.length ? state.track.attachments : appeal.attachments) || [];
    attachHtml = `<div class="detail-row"><dt>${escapeHtml(t('track.details.files'))}</dt><dd>${atts.map((a) => `
      <button type="button" class="file-chip" data-attachment="${escapeHtml(a.path)}">
        <i class="fa-solid fa-paperclip" aria-hidden="true"></i> ${escapeHtml(String(a.name).replace(/^\d+-/, ''))}
      </button>
    `).join('')}</dd></div>`;
  }
  $('#track-details').innerHTML = detailsHtml + attachHtml;

  // Tarixçə
  const timeline = $('#track-timeline');
  const history = [...(appeal.history || [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  timeline.innerHTML = history.map((h) => {
    const typeLabel = getHistoryTypeLabel(h.type);
    if (h.type === 'note') return '';
    const cls = h.type === 'reply' ? 'tl-reply' : h.type === 'status' ? 'tl-status' : h.type === 'user_message' ? 'tl-user' : 'tl-default';
    const body = h.type === 'status' && h.status
      ? `${escapeHtml(typeLabel)}: <strong>${escapeHtml(getStatusLabel(h.status))}</strong>${h.text ? ` — ${escapeHtml(h.text)}` : ''}`
      : h.text ? escapeHtml(h.text) : escapeHtml(typeLabel);
    return `
      <li class="tl-item ${cls}">
        <span class="tl-dot" aria-hidden="true"></span>
        <details open class="tl-body">
          <summary class="tl-top"><span class="tl-type">${escapeHtml(typeLabel)}</span><time datetime="${escapeHtml(h.at)}">${escapeHtml(formatDate(h.at))}</time></summary>
          <p>${body}</p>
          ${h.by && h.by !== 'system' ? `<span class="tl-by">${h.by === 'user' ? escapeHtml(t('track.byYou')) : escapeHtml(t('track.byUnit'))}</span>` : ''}
        </details>
      </li>
    `;
  }).join('') || `<li class="tl-empty">${escapeHtml(t('track.emptyHistory'))}</li>`;
}

function renderProcessDetails(appeal, status) {
  const list = $('#track-process');
  const summary = $('#process-summary');
  if (!list) return;

  const history = appeal.history || [];
  const lastStatusEvent = (statusKey) => [...history].reverse().find((h) => h.type === 'status' && h.status === statusKey);

  if (summary) {
    summary.textContent = status.desc || '';
  }

  list.innerHTML = PROCESS_STAGES.map((stage, i) => {
    const st = stageState(i, appeal.status);
    const event = lastStatusEvent(stage.status);
    const time = st === 'done' || st === 'current'
      ? (event?.at || (stage.status === 'new' ? appeal.created_at : null))
      : null;
    const cls = st === 'current' ? 'is-current' : st === 'done' ? 'is-done' : st === 'rejected' ? 'is-rejected' : 'is-pending';
    return `
      <li class="process-item ${cls}">
        <span class="process-marker">${st === 'done' ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : stage.step}</span>
        <div class="process-body">
          <div class="process-top">
            <strong>${escapeHtml(stage.title)}</strong>
            ${time ? `<time datetime="${escapeHtml(time)}">${escapeHtml(formatDate(time))}</time>` : ''}
          </div>
          <p>${escapeHtml(stage.detail)}</p>
          ${st === 'current' && event?.text ? `<p class="process-note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${escapeHtml(event.text)}</p>` : ''}
          ${st === 'pending' ? `<p class="process-pending">${escapeHtml(t('track.pendingNote'))}</p>` : ''}
        </div>
      </li>
    `;
  }).join('');

  if (appeal.status === 'rejected') {
    const event = lastStatusEvent('rejected');
    list.insertAdjacentHTML('beforeend', `
      <li class="process-item is-rejected">
        <span class="process-marker"><i class="fa-solid fa-xmark" aria-hidden="true"></i></span>
        <div class="process-body">
          <div class="process-top">
            <strong>${escapeHtml(t('track.rejectStage'))}</strong>
            ${event?.at ? `<time datetime="${escapeHtml(event.at)}">${escapeHtml(formatDate(event.at))}</time>` : ''}
          </div>
          <p>${escapeHtml(event?.text || t('track.rejectDefault'))}</p>
        </div>
      </li>
    `);
  }
}

/* ------------------------------------------------------------------ */
/* FAYL ÖNİZLƏMƏSİ                                                     */
/* ------------------------------------------------------------------ */

let attachmentClickBound = false;
function initAttachmentLinks() {
  if (attachmentClickBound) return;
  attachmentClickBound = true;
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-attachment]');
    if (!btn) return;
    const path = btn.dataset.attachment;
    if (!path) return;
    try {
      await downloadAttachment(path, btn.textContent.trim());
    } catch (err) {
      showToast(err?.message || t('track.failed'), 'error');
    }
  });
}

/* ------------------------------------------------------------------ */
/* ÇATBOT (AI servisi: POST /check-ticket)                             */
/* ------------------------------------------------------------------ */

async function loadAiConfig() {
  state.chat.aiUrl = CONFIG.ai.baseUrl;
  updateChatModeBadge(state.chat.aiOnline);
}

function updateChatModeBadge(online) {
  const badge = $('#chat-mode-badge');
  if (!badge) return;
  if (!state.chat.aiUrl) {
    badge.textContent = t('chat.badge.local');
    badge.classList.remove('is-ai');
    return;
  }
  if (online === true) {
    badge.textContent = t('chat.badge.online');
    badge.classList.add('is-ai');
  } else if (online === false) {
    badge.textContent = t('chat.badge.offline');
    badge.classList.remove('is-ai');
  } else {
    badge.textContent = t('chat.badge.ai');
    badge.classList.add('is-ai');
  }
}

async function checkAiOnline() {
  if (!state.chat.aiUrl) {
    state.chat.aiOnline = false;
    updateChatModeBadge(false);
    return;
  }
  const res = await pingAi(state.chat.aiUrl);
  state.chat.aiOnline = Boolean(res.ok);
  updateChatModeBadge(state.chat.aiOnline);
}

function initChatbot() {
  const launcher = $('#chat-launcher');
  const panel = $('#chat-panel');
  const close = $('#chat-close');
  const form = $('#chat-form');
  if (!launcher || !panel) return;

  // Sürükləmə · ölçü dəyişmə · tam ekran
  chatWin = initChatWindow({
    panel,
    launcher,
    header: panel.querySelector('.chat-header'),
    dragHandle: $('#chat-drag-handle'),
    resizeHandle: $('#chat-resize-handle'),
    fullscreenBtn: $('#chat-fullscreen'),
    onEscape: () => { state.chat.escHandled = true; }
  });

  launcher.addEventListener('click', () => toggleChat(!state.chat.open));
  close?.addEventListener('click', () => toggleChat(false));

  panel.addEventListener('click', (e) => {
    const sug = e.target.closest('[data-suggestion]');
    if (!sug || state.chat.busy) return;
    const wrap = $('#chat-suggestions');
    if (wrap && wrap.dataset.suppressClick === '1') {
      delete wrap.dataset.suppressClick;
      return;
    }
    const question = sug.dataset.suggestion || '';
    if (!question) return;
    removeSuggestion(sug); // aktiv sual siyahıdan itir
    const input = $('#chat-input');
    if (input) input.value = question;
    $('#chat-form')?.requestSubmit();
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#chat-input');
    const question = (input?.value || '').trim();
    if (!question || state.chat.busy) return;
    input.value = '';
    await sendChatMessage(question);
  });

  const steps = $('#steps');
  $('#steps-toggle').addEventListener('click', e => {
    steps.hidden = !steps.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!steps.hidden));
    if (!steps.hidden) steps.scrollIntoView({block:'nearest'});
  });
  function askFromHome(value) {
    toggleChat(true);
    const input = $('#chat-input');
    if (value && !state.chat.busy && !input.value.trim()) {
      input.value = value;
      form.requestSubmit();
      $('#ask-text').value = '';
    } else input.focus();
  }
  $('#ask').addEventListener('submit', e => {
    e.preventDefault();
    askFromHome($('#ask-text').value.trim());
  });
  for (const chip of $$('[data-topic]')) {
    chip.addEventListener('click', () => askFromHome(getSuggestedQuestions()[Number(chip.dataset.topic)]));
  }
  $('#home-chat-btn')?.addEventListener('click', () => toggleChat(true));
  $('#home-chat-btn-2')?.addEventListener('click', () => toggleChat(true));
  initSuggestionScroller();
  renderChatSuggestions();
  if (!state.chat.messages.length) {
    addChatMessage('bot', t('chat.greeting'), []);
  }

  loadAiConfig().then(checkAiOnline);
}

/** Sürətli suallar zolağını yatay sürüşdürmək (təkər və siçan sürükləməsi) */
function initSuggestionScroller() {
  const wrap = $('#chat-suggestions');
  if (!wrap) return;

  wrap.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && wrap.scrollWidth > wrap.clientWidth) {
      wrap.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });

  let drag = null;
  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { x: e.clientX, left: wrap.scrollLeft, moved: false, id: e.pointerId };
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    drag.moved = true;
    wrap.scrollLeft = drag.left - dx;
    e.preventDefault();
  });
  const finish = () => {
    if (drag?.moved) {
      wrap.dataset.suppressClick = '1';
      setTimeout(() => { delete wrap.dataset.suppressClick; }, 80);
    }
    drag = null;
  };
  wrap.addEventListener('pointerup', finish);
  wrap.addEventListener('pointercancel', finish);
  wrap.addEventListener('pointerleave', () => { drag = null; });
}

function toggleChat(open) {
  const panel = $('#chat-panel');
  const launcher = $('#chat-launcher');
  if (!panel || !launcher) return;
  if(open&&!state.chat.open)chatReturnFocus=document.activeElement;
  state.chat.open = open;
  panel.hidden = !open;
  launcher.setAttribute('aria-expanded', String(open));
  launcher.classList.toggle('is-open', open);
  if (open) {
    if (!matchMedia('(pointer: coarse)').matches) $('#chat-input')?.focus();
    panel.classList.add('open');
    scrollChatToBottom();
  } else {
    panel.classList.remove('open');
    if (chatWin && chatWin.isFullscreen()) chatWin.exitFullscreen();
    if(chatReturnFocus?.isConnected&&chatReturnFocus.offsetWidth)chatReturnFocus.focus({preventScroll:true});else launcher.focus({preventScroll:true});
    chatReturnFocus=null;
  }
}

/** Sürətli sualı animasiya ilə siyahıdan çıxarır */
function removeSuggestion(btn) {
  if (!btn || btn.dataset.removing === '1') return;
  btn.dataset.removing = '1';
  if (btn.dataset.suggestion) removedSuggestions.add(btn.dataset.suggestion);
  btn.classList.add('is-removing');
  setTimeout(() => {
    btn.remove();
    const wrap = $('#chat-suggestions');
    if (wrap && !wrap.querySelector('.chat-suggestion')) wrap.classList.add('is-empty');
  }, 180);
}

function renderChatSuggestions() {
  const wrap = $('#chat-suggestions');
  if (!wrap) return;
  const questions = getSuggestedQuestions().filter((q) => q && !removedSuggestions.has(q));
  wrap.innerHTML = questions.map((q) => `
    <button type="button" class="chat-suggestion" data-suggestion="${escapeHtml(q)}">${escapeHtml(q)}</button>
  `).join('');
  wrap.classList.toggle('is-empty', questions.length === 0);
}

function addChatMessage(role, text, sources = [], meta = {}) {
  const box = $('#chat-messages');
  if (!box) return;
  const el = document.createElement('article');
  el.className = `chat-msg chat-msg-${role}`;

  const srcHtml = sources?.length
    ? `<div class="chat-sources">
         <span class="chat-sources-title"><i class="fa-solid fa-bookmark" aria-hidden="true"></i> ${escapeHtml(t('chat.source'))}</span>
         <ul>${sources.map((s) => `<li>${/^https?:\/\//i.test(s.url)
           ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title || s.source || t('chat.source'))}</a>`
           : escapeHtml(s.title || s.source || t('chat.source'))}</li>`).join('')}</ul>
       </div>`
    : '';
  const errHtml = meta.error
    ? `<p class="chat-error"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ${escapeHtml(meta.error)}</p>`
    : '';
  const dupHtml = meta.duplicate?.isDuplicate
    ? `<p class="chat-dup"><i class="fa-solid fa-clone" aria-hidden="true"></i> ${escapeHtml(meta.duplicate.message || '')}</p>`
    : '';
  el.innerHTML = `
    <div class="chat-bubble">${formatChatText(text)}${errHtml}</div>
    ${dupHtml}
    ${srcHtml}
  `;
  if (meta.topic === 'faculties') {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'chat-more';
    more.textContent = 'Fakültələrin siyahısını göstər →';
    more.onclick = () => {
      if (state.chat.busy) return;
      more.remove();
      sendChatMessage('BDU-da hansı fakültələr var?');
    };
    el.append(more);
  }
  if(role==='bot' && meta.answer)enrich(el,text,sources);
  box.appendChild(el);
  scrollChatToBottom();
  if (el.offsetHeight > box.clientHeight) box.scrollTop -= el.offsetHeight - box.clientHeight;
  return el;
}

function formatChatText(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^- (.+)$/gm, '<span class="chat-li">• $1</span>')
    .replace(/\n/g, '<br>');
}

function scrollChatToBottom() {
  const box = $('#chat-messages');
  if (box) box.scrollTop = box.scrollHeight;
}

function showTyping() {
  const box = $('#chat-messages');
  if (!box) return null;
  const el = document.createElement('article');
  el.className = 'chat-msg chat-msg-bot chat-typing';
  el.id = 'chat-typing';
  el.innerHTML = '<div class="chat-bubble"><span></span><span></span><span></span></div>';
  box.appendChild(el);
  scrollChatToBottom();
  return el;
}

async function sendChatMessage(question) {
  state.chat.busy = true;
  $('#chat-send')?.setAttribute('disabled', 'disabled');
  addChatMessage('user', question);
  state.chat.messages.push({ role: 'user', text: question });
  const typing = showTyping();
  avatar("thinking");

  try {
    const quick = analyse(question).hazard ? {text:'Təhlükəsiz yerə keç. Dərhal təhlükə varsa, 112-yə zəng et. Portal təcili yardım xidməti deyil.',offer:true} : quickReply(question, state.chat.topic);
    const result = quick?.text ? quick : await answerQuestion({
      question: quick?.lookup || question,
      baseUrl: state.chat.aiUrl,
      timeoutMs: CONFIG.ai.timeoutMs
    });
    typing?.remove();
    if (result.usedAI) {
      state.chat.aiOnline = true;
      updateChatModeBadge(true);
    } else if (result.error) {
      state.chat.aiOnline = false;
      updateChatModeBadge(false);
    }
    addChatMessage('bot', result.text, result.sources, {
      answer:true, topic: result.topic,
      duplicate: result.duplicate,
      error: result.error ? t('chat.errorAI') : null
    });
    avatar('');
    speak(result.text);
    state.chat.topic = result.topic;
    if (result.offer && !result.blocked) offerAction(question);
    state.chat.messages.push({ role: 'assistant', text: result.text });
  } catch (err) {
    typing?.remove();
    addChatMessage('bot', t('chat.errorAnswer'), [], {
      error: err?.message || t('chat.errorGeneric')
    });
  } finally {
    if(state.chat.busy) avatar('ready');
    state.chat.busy = false;
    $('#chat-send')?.removeAttribute('disabled');
    if(state.chat.open)$('#chat-input')?.focus();
  }
}

/* ------------------------------------------------------------------ */
/* KÖMƏKÇİLƏR                                                          */
/* ------------------------------------------------------------------ */

function initCopyButtons() {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy-target]');
    if (!btn) return;
    const target = document.getElementById(btn.dataset.copyTarget);
    if (!target) return;
    const ok = await copyText(target.textContent.trim());
    if (ok) {
      showToast(t('common.copied'), 'success', 1800);
      vibrate(8);
    } else {
      showToast(t('common.copyFailed'), 'error');
    }
  });
}

function initFooterYear() {
  const el = $('#copyright-year');
  if (el) el.textContent = String(new Date().getFullYear());
  updateFooterCopy();
}

function filterFAQ() {
  const query = $('#faq-search').value.trim().toLocaleLowerCase(getLang());
  const entries = $$('#home-faq details');
  for (const entry of entries) {
    entry.hidden = !entry.textContent.toLocaleLowerCase(getLang()).includes(query);
  }
  $('#faq-empty').hidden = entries.some(entry => !entry.hidden);
}

function init() {
  initTheme();
  initLang();

  initNav();
  initAuth();
  initAccount();
  initApplyForm();
  $$('[data-quick-category]').forEach(button=>button.addEventListener('click',()=>{
    if(state.apply.submitting)return;
    const category=$('#f-category');
    if(state.apply.lastResult)resetApply();
    if(category.value&&category.value!==button.dataset.quickCategory&&!confirm(t('polish.changeCategory')))return;
    navigate('apply');state.apply.step=1;updateStepper();category.value=button.dataset.quickCategory;category.dispatchEvent(new Event('change'));category.focus();
  }));
  $('#faq-search').addEventListener('input', filterFAQ);
  $('#draft-clear').addEventListener('click', () => {
    if (window.confirm(t('draft.confirm'))) resetApply();
  });
  initTrack();
  initChatbot();
  boot({navigate, open:()=>toggleChat(true), send:question=>{if(!state.chat.busy)sendChatMessage(question)}, toast:showToast});
  document.addEventListener('click',e=>{
    const link=e.target.closest('[data-my-appeal]');
    if(!link)return;
    navigate('track');
    setTrackTab('code');
    $('#track-code').value=link.dataset.myAppeal;
    $('#track-access-key').value='';
    runTrackLookup();
  });
  initCopyButtons();
  initAttachmentLinks();
  initFooterYear();

  window.addEventListener('popstate', renderRoute);
  document.addEventListener('click', handleInternalLinkClick);

  // Dil dəyişəndə bütün dinamik mətnləri yenilə
  onLangChange(() => { handleLangChange(); filterFAQ(); });

  // Sessiya vəziyyəti dəyişdikdə başlıqdakı hesab göstəricisini yenilə
  let previousUser=getAuthState().user?.id||null;
  subscribeAuth((auth) => {
    const nextUser=auth.user?.id||null;
    if(previousUser&&previousUser!==nextUser){
      clearPrivateSession();hideTrackedResult();state.track.emailQuery='';state.track.emailResults=[];
      $('#track-code').value='';$('#track-access-key').value='';$('#track-email').value='';renderEmailResults();renderSavedAppeals();
      resetApply();$('#success-code').textContent='';$('#success-access-key').textContent='';
      $('#chat-messages').replaceChildren();state.chat.messages=[];addChatMessage('bot',t('chat.greeting'),[]);
    }
    previousUser=nextUser;
    updateAccountIndicator();
    if (state.route === 'account') openAccount();
  });
  window.addEventListener('bdu:auth-changed', () => {
    updateAccountIndicator();
    if (state.route === 'account') openAccount();
  });
  updateAccountIndicator();

  // Köhnə #/ linklərini təmiz URL-ə çevir (geri uyğunluq)
  migrateLegacyHash();

  // Şifrə bərpası / e-poçt təsdiqi linkindən qayıdış
  handleAuthRedirect();
  renderRoute();

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.chat.escHandled) { state.chat.escHandled = false; return; }
      if (state.chat.open) toggleChat(false);
      closeMobileNav();
    }
  });

  // Dil / tema dəyişikliyi üçün kiçik pəncərə hadisələri (digər modullar üçün)
  window.addEventListener('bdu:theme-changed', () => { /* CSS dəyişənləri avtomatik tətbiq olunur */ });
  void getLang;
  void PRIORITY_ORDER;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

import {getAppeal} from './store.js'
function offerAction(question) {
  const d=analyse(question)
  const card=draftCard(d,()=>{
    if(state.apply.submitting) return
    const old=collectApplyData()
    if(!state.apply.lastResult && (old.subject||old.description||state.apply.files.length) &&
       !confirm('Əvvəlki qaralama və əlavələr yeni müraciətlə əvəz edilsin?')) return
    toggleChat(false)
    navigate('apply')
    resetApply()
    draftFields(d)
    saveDraft()
    goToStep(2)
  })
  $('#chat-messages').append(card)
  scrollChatToBottom()
}
let checking=false
async function refreshTracking(){
  const a=state.track.appeal
  if(checking || document.hidden || state.route!=='track'||!state.track.open||!a) return
  checking=true
  try {
    const next=await getAppeal(a.code)
    if(state.track.appeal!==a || !state.track.open) return
    if(!next) throw Error()
    if(next.updated_at!==a.updated_at){
      notifyChange(a,next);
      state.track.appeal=next
      renderTrackResult()
    }
    $('#live-check').textContent='● Yoxlanıldı · '+new Date().toLocaleTimeString('az')
  } catch {
    if(state.track.appeal===a && $('#live-check')) $('#live-check').textContent='Yenilənmə alınmadı. Yenidən yoxlanacaq.'
  } finally { checking=false }
}
setInterval(refreshTracking,10000)
document.addEventListener('visibilitychange',refreshTracking)

