/**
 * BDU Müraciət Sistemi — İstifadəçi hesabı (/account)
 * ------------------------------------------------------------------
 *   • Qeydiyyat (e-poçt + şifrə)
 *   • Giriş / çıxış / sessiya
 *   • Şifrə bərpası (e-poçt linki → yeni şifrə)
 *   • Profil (ad, e-poçt, telefon, fakültə, təhsil səviyyəsi, tələbə ID, bio)
 *   • «Müraciətlərim» siyahısı (user_appeals cədvəli + Storage JSON-lar)
 *
 * Çoxdillilik: i18n/index.js (az · en · ru · tr)
 */
import { CONFIG } from './config.js';
import { FACULTY_OPTIONS, STUDY_LEVELS, STATUSES, localizeFaculty } from './constants.js';
import {
  initAuth, getAuthState, subscribeAuth, signIn, signUp, signOut,
  requestPasswordReset, updatePassword, updateProfile, clearRecovery
} from './auth.js';
import { listUserAppeals,clearPrivateSession } from './store.js';
import { escapeHtml, formatDate, truncate } from './utils.js';
import { $, showToast, setLoading } from './ui.js';
import { t, onLangChange } from './i18n/index.js';

const MIN_PW = CONFIG.auth.minPasswordLength || 8;

const ui = {
  tab: 'login',
  busy: false,
  recoveryMsg: '',
  myAppeals: [],
  myAppealsLoading: false,
  loadedFor: null,
  /** Son çəkilmiş ekranın açarı — eyni ekranı təkrar-təkrar yenidən çəkməmək üçün */
  renderedKey: ''
};

/* ------------------------------------------------------------------ */
/* Köməkçilər                                                          */
/* ------------------------------------------------------------------ */

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

export function passwordProblem(password, { confirm = null, email = '' } = {}) {
  const pw = String(password || '');
  if (pw.length < MIN_PW) return t('account.err.pwShort', { n: MIN_PW });
  if (!/[A-Za-zƏə]/.test(pw) || !/\d/.test(pw)) return t('account.err.pwChars');
  if (email && pw.toLowerCase().includes(String(email).trim().toLowerCase())) return t('account.err.pwSameEmail');
  if (confirm !== null && pw !== confirm) return t('account.err.pwMismatch');
  return '';
}

function pwField(id, name, label, autoComplete, placeholder = '') {
  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <div class="password-field">
        <input type="password" id="${id}" name="${name}" autocomplete="${autoComplete}" placeholder="${escapeHtml(placeholder)}" autocapitalize="none" autocorrect="off" spellcheck="false" required>
        <button type="button" class="password-toggle" data-toggle-password="${id}" aria-label="${escapeHtml(t('account.showPw'))}" aria-pressed="false" title="${escapeHtml(t('account.showPw'))}" tabindex="-1">
          <i class="fa-regular fa-eye" aria-hidden="true"></i>
        </button>
      </div>
    </div>`;
}

function emailField(id, name, label, autoComplete, placeholder = 'ad@example.com', value = '') {
  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <input type="email" id="${id}" name="${name}" autocomplete="${autoComplete}" inputmode="email" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}" required>
    </div>`;
}

function alertBox(id) {
  return `<div class="form-alert" id="${id}" role="alert" hidden></div>`;
}

function showAlert(id, message, type = 'error') {
  const el = document.getElementById(id);
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.hidden = false;
  el.className = `form-alert form-alert-${type}`;
  el.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-circle-exclamation' : type === 'success' ? 'fa-circle-check' : 'fa-circle-info'}" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
}

/* ------------------------------------------------------------------ */
/* Şablonlar                                                           */
/* ------------------------------------------------------------------ */

function renderTabs(active) {
  const tab = (id, label, icon) => `
    <button type="button" class="account-tab ${id === active ? 'active' : ''}" data-account-tab="${id}" role="tab" aria-selected="${id === active}">
      <i class="fa-solid ${icon}" aria-hidden="true"></i> ${label}
    </button>`;
  return `
    <div class="account-tabs" role="tablist" aria-label="${escapeHtml(t('account.tabsLabel'))}">
      ${tab('login', escapeHtml(t('account.tab.login')), 'fa-right-to-bracket')}
      ${tab('signup', escapeHtml(t('account.tab.signup')), 'fa-user-plus')}
      ${tab('forgot', escapeHtml(t('account.tab.forgot')), 'fa-key')}
    </div>`;
}

function templateLogin() {
  return `
    <form class="form-card account-card" id="login-form-acc" novalidate autocomplete="on">
      <h2 class="step-title">${escapeHtml(t('account.login.title'))}</h2>
      <p class="muted small">${escapeHtml(t('account.login.sub'))}</p>
      ${emailField('login-email', 'email', escapeHtml(t('account.email')), 'username')}
      ${pwField('login-password', 'password', escapeHtml(t('account.password')), 'current-password')}
      ${alertBox('login-alert')}
      <div class="form-actions">
        <button type="button" class="btn btn-link" data-account-tab="forgot">${escapeHtml(t('account.login.forgotLink'))}</button>
        <button type="submit" class="btn btn-primary" id="login-acc-submit">
          <span class="btn-label"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> ${escapeHtml(t('account.login.btn'))}</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> ${escapeHtml(t('account.login.checking'))}</span>
        </button>
      </div>
      <p class="account-alt">${escapeHtml(t('account.login.noAccount'))} <button type="button" class="btn-link" data-account-tab="signup">${escapeHtml(t('account.login.goSignup'))}</button></p>
    </form>`;
}

function templateSignup() {
  return `
    <form class="form-card account-card" id="signup-form-acc" novalidate autocomplete="on">
      <h2 class="step-title">${escapeHtml(t('account.signup.title'))}</h2>
      <p class="muted small">${escapeHtml(t('account.signup.sub'))}</p>
      <div class="field">
        <label for="signup-name">${escapeHtml(t('account.name'))}</label>
        <input type="text" id="signup-name" name="display_name" autocomplete="name" maxlength="120" placeholder="${escapeHtml(t('account.namePh'))}" required>
      </div>
      ${emailField('signup-email', 'email', escapeHtml(t('account.email')), 'email')}
      ${pwField('signup-password', 'password', escapeHtml(t('account.password')), 'new-password', t('account.pwPh', { n: MIN_PW }))}
      ${pwField('signup-password2', 'password2', escapeHtml(t('account.pw2')), 'new-password')}
      ${alertBox('signup-alert')}
      <div class="form-actions">
        <button type="submit" class="btn btn-primary" id="signup-acc-submit">
          <span class="btn-label"><i class="fa-solid fa-user-plus" aria-hidden="true"></i> ${escapeHtml(t('account.signup.btn'))}</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> ${escapeHtml(t('account.signup.sending'))}</span>
        </button>
      </div>
      <p class="account-alt">${escapeHtml(t('account.signup.hasAccount'))} <button type="button" class="btn-link" data-account-tab="login">${escapeHtml(t('account.signup.goLogin'))}</button></p>
    </form>`;
}

function templateForgot() {
  return `
    <form class="form-card account-card" id="forgot-form-acc" novalidate autocomplete="on">
      <h2 class="step-title">${escapeHtml(t('account.forgot.title'))}</h2>
      <p class="muted small">${escapeHtml(t('account.forgot.sub'))}</p>
      ${emailField('forgot-email', 'email', escapeHtml(t('account.email')), 'email')}
      ${alertBox('forgot-alert')}
      <div class="form-actions">
        <button type="button" class="btn btn-outline" data-account-tab="login"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> ${escapeHtml(t('common.back'))}</button>
        <button type="submit" class="btn btn-primary" id="forgot-acc-submit">
          <span class="btn-label"><i class="fa-solid fa-paper-plane" aria-hidden="true"></i> ${escapeHtml(t('account.forgot.btn'))}</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> ${escapeHtml(t('account.forgot.sending'))}</span>
        </button>
      </div>
    </form>`;
}

function templateRecovery() {
  return `
    <form class="form-card account-card" id="recovery-form" novalidate>
      <h2 class="step-title">${escapeHtml(t('account.rec.title'))}</h2>
      <p class="muted small">${escapeHtml(t('account.rec.sub'))}</p>
      ${pwField('recovery-password', 'password', escapeHtml(t('account.rec.new')), 'new-password', t('account.pwPh', { n: MIN_PW }))}
      ${pwField('recovery-password2', 'password2', escapeHtml(t('account.rec.new2')), 'new-password')}
      ${alertBox('recovery-alert')}
      <div class="form-actions">
        <button type="submit" class="btn btn-primary" id="recovery-submit">
          <span class="btn-label"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> ${escapeHtml(t('account.rec.btn'))}</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> ${escapeHtml(t('account.rec.updating'))}</span>
        </button>
      </div>
    </form>`;
}

function templateProfile(auth) {
  const p = auth.profile || {};
  const user = auth.user || {};
  const optLabel = escapeHtml(t('apply.facultyPh'));
  const facultyOptions = [`<option value="">${optLabel}</option>`]
    .concat(FACULTY_OPTIONS.map((f) => `<option value="${escapeHtml(f)}" ${p.faculty === f ? 'selected' : ''}>${escapeHtml(localizeFaculty(f))}</option>`))
    .join('');
  const levelOptions = [`<option value="">${optLabel}</option>`]
    .concat(STUDY_LEVELS.map((s) => `<option value="${escapeHtml(s.id)}" ${p.study_level === s.id ? 'selected' : ''}>${escapeHtml(s.label)}</option>`))
    .join('');

  const setupNote = auth.profileTableMissing
    ? `<div class="form-alert form-alert-info" role="status"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>${t('account.profile.missing', { url: escapeHtml(CONFIG.supabase.sqlEditorUrl) })}</span></div>`
    : '';

  return `
    <div class="account-grid">
      <section class="form-card account-card">
        <h2 class="step-title"><i class="fa-solid fa-id-card" aria-hidden="true"></i> ${escapeHtml(t('account.profile.title'))}</h2>
        <p class="muted small">${escapeHtml(t('account.profile.account'))} <strong>${escapeHtml(user.email || p.email || '')}</strong></p>
        ${setupNote}
        <form id="profile-form" novalidate>
          <div class="field">
            <label for="profile-email">${escapeHtml(t('account.email'))}</label>
            <input type="email" id="profile-email" value="${escapeHtml(user.email || p.email || '')}" readonly disabled>
            <p class="hint">${escapeHtml(t('account.profile.emailReadonly'))}</p>
          </div>
          <div class="field">
            <label for="profile-name">${escapeHtml(t('account.name'))}</label>
            <input type="text" id="profile-name" name="full_name" maxlength="120" value="${escapeHtml(p.full_name || '')}" placeholder="${escapeHtml(t('account.namePh'))}">
          </div>
          <div class="field-row">
            <div class="field">
              <label for="profile-phone">${escapeHtml(t('account.profile.phone'))}</label>
              <input type="tel" id="profile-phone" name="phone" maxlength="30" value="${escapeHtml(p.phone || '')}" placeholder="+994 50 000 00 00">
            </div>
            <div class="field">
              <label for="profile-student-id">${escapeHtml(t('account.profile.studentId'))}</label>
              <input type="text" id="profile-student-id" name="student_id" maxlength="30" value="${escapeHtml(p.student_id || '')}">
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="profile-faculty">${escapeHtml(t('account.profile.faculty'))}</label>
              <select id="profile-faculty" name="faculty">${facultyOptions}</select>
            </div>
            <div class="field">
              <label for="profile-level">${escapeHtml(t('account.profile.level'))}</label>
              <select id="profile-level" name="study_level">${levelOptions}</select>
            </div>
          </div>
          <div class="field">
            <label for="profile-bio">${escapeHtml(t('account.profile.bio'))}</label>
            <textarea id="profile-bio" name="bio" rows="3" maxlength="1000" placeholder="${escapeHtml(t('account.profile.bioPh'))}">${escapeHtml(p.bio || '')}</textarea>
          </div>
          ${alertBox('profile-alert')}
          <div class="form-actions">
            <button type="submit" class="btn btn-primary" id="profile-save">
              <span class="btn-label"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> ${escapeHtml(t('account.profile.save'))}</span>
              <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> ${escapeHtml(t('account.profile.saving'))}</span>
            </button>
          </div>
        </form>
      </section>

      <div class="account-side">
        <section class="form-card account-card">
          <h2 class="step-title"><i class="fa-solid fa-lock" aria-hidden="true"></i> ${escapeHtml(t('account.pw.title'))}</h2>
          <form id="change-password-form" novalidate>
            ${pwField('chg-password', 'password', escapeHtml(t('account.pw.new')), 'new-password', t('account.pwPh', { n: MIN_PW }))}
            ${pwField('chg-password2', 'password2', escapeHtml(t('account.pw.new2')), 'new-password')}
            ${alertBox('chg-alert')}
            <div class="form-actions">
              <button type="submit" class="btn btn-outline" id="chg-submit">
                <span class="btn-label">${escapeHtml(t('account.pw.btn'))}</span>
                <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> ${escapeHtml(t('account.rec.updating'))}</span>
              </button>
            </div>
          </form>
        </section>

        <section class="form-card account-card">
          <h2 class="step-title"><i class="fa-solid fa-file-lines" aria-hidden="true"></i> ${escapeHtml(t('account.my.title'))}</h2>
          <p class="muted small">${escapeHtml(t('account.my.sub'))}</p>
          <div id="my-appeals-list" class="my-appeals"><p class="muted small">${escapeHtml(t('common.loading'))}</p></div>
          <div class="form-actions">
            <button type="button" class="btn btn-outline btn-sm" id="my-appeals-refresh"><i class="fa-solid fa-rotate" aria-hidden="true"></i> ${escapeHtml(t('account.my.refresh'))}</button>
            <button type="button" class="btn btn-danger btn-sm" id="account-logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> ${escapeHtml(t('account.my.logout'))}</button>
          </div>
        </section>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */

function renderAccount(force = false) {
  const root = $('#account-content');
  if (!root) return;
  const auth = getAuthState();
  const stateEl = $('#account-status');
  if (stateEl) {
    stateEl.innerHTML = auth.user
      ? `<span class="account-chip is-in"><i class="fa-solid fa-circle-user" aria-hidden="true"></i> ${escapeHtml((auth.profile && auth.profile.full_name) || auth.user.email || 'Hesab')}</span>`
      : `<span class="account-chip"><i class="fa-solid fa-circle-user" aria-hidden="true"></i> ${escapeHtml(t('account.guest'))}</span>`;
  }

  /* Vacib: auth vəziyyəti hər dəyişəndə (token yenilənməsi, INITIAL_SESSION və s.)
     formu yenidən çəkmək istifadəçinin yazdığı şifrəni silir və fokusu itirir.
     Ona görə ekran açarı dəyişmədikcə DOM-a toxunmuruq. */
  const key = auth.recovery ? 'recovery' : auth.user ? `user:${auth.user.id}` : `guest:${ui.tab}`;
  if (!force && key === ui.renderedKey && root.querySelector('form, .account-grid, #idle-card')) {
    if (auth.user) bindProfileForm();
    return;
  }
  ui.renderedKey = key;

  if (auth.recovery) {
    root.innerHTML = templateRecovery();
    return;
  }

  if (auth.user) {
    root.innerHTML = templateProfile(auth);
    loadMyAppeals();
    return;
  }

  root.innerHTML = renderTabs(ui.tab) + (
    ui.tab === 'signup' ? templateSignup()
      : ui.tab === 'forgot' ? templateForgot()
        : templateLogin()
  );
}

function bindProfileForm() { /* profil formu hadisələri delegasiya ilə işləyir */ }

async function loadMyAppeals() {
  const auth = getAuthState();
  const box = $('#my-appeals-list');
  if (!box || !auth.user) return;
  if (ui.loadedFor === auth.user.id && !ui.myAppealsLoading && ui.myAppeals.length) {
    renderMyAppeals();
    return;
  }
  ui.myAppealsLoading = true;
  box.innerHTML = `<p class="muted small">${escapeHtml(t('common.loading'))}</p>`;
  try {
    const res = await listUserAppeals(auth.user.id);
    ui.myAppeals = res.appeals || [];
    ui.loadedFor = auth.user.id;
    ui.myAppealsMissing = Boolean(res.missing);
  } catch (err) {
    ui.myAppeals = [];
    ui.myAppealsError = err?.message || '';
  } finally {
    ui.myAppealsLoading = false;
  }
  renderMyAppeals();
}

function renderMyAppeals() {
  const box = $('#my-appeals-list');
  if (!box) return;
  if (ui.myAppealsMissing) {
    box.innerHTML = `<p class="muted small">${escapeHtml(t('account.my.missing'))}</p>`;
    return;
  }
  if (!ui.myAppeals.length) {
    box.innerHTML = `<p class="muted small">${escapeHtml(t('account.my.empty'))}</p>`;
    return;
  }
  const solved=ui.myAppeals.filter(a=>a.status==='resolved').length
  const active=ui.myAppeals.filter(a=>!['resolved','rejected'].includes(a.status)).length
  box.innerHTML = `<div class="my-summary"><span>Aktiv · ${active}</span><span>Həll olundu · ${solved}</span><span>Ümumi · ${ui.myAppeals.length}</span></div>`+ui.myAppeals.map((a) => {
    const st = STATUSES[a.status] || STATUSES.new;
    return `
      <article role="button" tabindex="0" class="my-appeal" data-my-appeal="${escapeHtml(a.code)}">
        <div class="my-appeal-top">
          <strong>${escapeHtml(truncate(a.subject || t('admin.detail.title'), 60))}</strong>
          <span class="badge ${st.cls}">${escapeHtml(st.label)}</span>
        </div>
        <small>${escapeHtml(a.code)} · ${escapeHtml(formatDate(a.created_at))}</small>
      </article>`;
  }).join('');
}

/* ------------------------------------------------------------------ */
/* Hadisələr                                                           */
/* ------------------------------------------------------------------ */

function setTab(tab) {
  ui.tab = tab;
  renderAccount();
}

function bindDelegated(root) {
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  root.addEventListener('keydown', e=>{if(e.target.matches('[data-my-appeal]') && ['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}});
  // Tab keçidləri
  root.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-account-tab]');
    if (tabBtn) {
      setTab(tabBtn.dataset.accountTab);
      return;
    }
  });

  /* Göz düyməsi: pointerdown-da preventDefault edirik ki, input fokusu və
     kursor mövqeyi itməsin; düymə klikləndikdə şifrə yazmaq davam edir. */
  const applyToggle = (toggle) => {
    const input = document.getElementById(toggle.dataset.togglePassword);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? t('account.hidePw') : t('account.showPw'));
    toggle.title = show ? t('account.hidePw') : t('account.showPw');
    toggle.classList.toggle('is-active', show);
    const icon = toggle.querySelector('i');
    if (icon) {
      icon.classList.toggle('fa-eye', !show);
      icon.classList.toggle('fa-eye-slash', show);
    }
    try {
      input.focus({ preventScroll: true });
      const end = input.value.length;
      input.setSelectionRange(end, end);
    } catch { /* bəzi brauzerlərdə setSelectionRange olmaya bilər */ }
  };

  let lastPointerToggleAt = 0;

  root.addEventListener('pointerdown', (e) => {
    const toggle = e.target.closest('[data-toggle-password]');
    if (!toggle) return;
    e.preventDefault();
    lastPointerToggleAt = Date.now();
    applyToggle(toggle);
  });

  root.addEventListener('mousedown', (e) => {
    if (e.target.closest('[data-toggle-password]')) e.preventDefault();
  });

  root.addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-toggle-password]');
    if (!toggle) return;
    // pointerdown artıq işləyib — təkrar toggle olmasın (klaviatura kliki üçün isə işləyir)
    if (Date.now() - lastPointerToggleAt < 600) return;
    applyToggle(toggle);
  });

  // Formalar (submit — delegasiya ilə)
  root.addEventListener('submit', async (e) => {
    const form = e.target;
    const id = form?.id;
    if (!id) return;
    if (['login-form-acc', 'signup-form-acc', 'forgot-form-acc', 'recovery-form', 'profile-form', 'change-password-form'].includes(id)) {
      e.preventDefault();
      await handleFormSubmit(id, form);
    }
  });

  root.addEventListener('click', (e) => {
    if (e.target.closest('#account-logout')) doLogout();
    if (e.target.closest('#my-appeals-refresh')) {
      ui.loadedFor = null;
      ui.myAppeals = [];
      loadMyAppeals();
    }
  });
}

async function handleFormSubmit(id, form) {
  if (id === 'login-form-acc') {
    const email = $('#login-email')?.value || '';
    const password = $('#login-password')?.value || '';
    showAlert('login-alert', '');
    if (!isValidEmail(email)) return showAlert('login-alert', t('account.err.emailInvalid'));
    if (!password) return showAlert('login-alert', t('account.err.pwReq'));
    const btn = $('#login-acc-submit');
    setLoading(btn, true);
    try {
      const res = await signIn({ email, password });
      if (!res.ok) return showAlert('login-alert', res.message);
      showToast(t('account.toast.loggedIn'), 'success');
      ui.tab = 'login';
      renderAccount();
      // Səhifədəki digər hissələr (başlıq, müraciət forması) yenilənsin
      window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'signup-form-acc') {
    const displayName = ($('#signup-name')?.value || '').trim();
    const email = ($('#signup-email')?.value || '').trim();
    const password = $('#signup-password')?.value || '';
    const password2 = $('#signup-password2')?.value || '';
    showAlert('signup-alert', '');
    if (displayName.length < 2) return showAlert('signup-alert', t('account.err.nameShort'));
    if (!isValidEmail(email)) return showAlert('signup-alert', t('account.err.emailInvalid'));
    const problem = passwordProblem(password, { confirm: password2, email });
    if (problem) return showAlert('signup-alert', problem);
    const btn = $('#signup-acc-submit');
    setLoading(btn, true);
    try {
      const res = await signUp({ email, password, displayName });
      if (!res.ok) return showAlert('signup-alert', res.message);
      if (res.needsConfirmation) {
        showAlert('signup-alert', res.message, 'success');
        showToast(t('account.toast.signupConfirm'), 'success', 5000);
      } else {
        showToast(t('account.toast.signupDone'), 'success');
        renderAccount();
        window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
      }
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'forgot-form-acc') {
    const email = ($('#forgot-email')?.value || '').trim();
    showAlert('forgot-alert', '');
    if (!isValidEmail(email)) return showAlert('forgot-alert', t('account.err.emailInvalid'));
    const btn = $('#forgot-acc-submit');
    setLoading(btn, true);
    try {
      const res = await requestPasswordReset(email);
      if (!res.ok) return showAlert('forgot-alert', res.message);
      showAlert('forgot-alert', res.message, 'success');
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'recovery-form') {
    const password = $('#recovery-password')?.value || '';
    const password2 = $('#recovery-password2')?.value || '';
    showAlert('recovery-alert', '');
    const problem = passwordProblem(password, { confirm: password2 });
    if (problem) return showAlert('recovery-alert', problem);
    const btn = $('#recovery-submit');
    setLoading(btn, true);
    try {
      const res = await updatePassword(password);
      if (!res.ok) return showAlert('recovery-alert', res.message);
      showToast(t('account.toast.pwUpdated'), 'success');
      clearRecovery();
      renderAccount();
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'profile-form') {
    showAlert('profile-alert', '');
    const btn = $('#profile-save');
    setLoading(btn, true);
    try {
      const res = await updateProfile({
        full_name: $('#profile-name')?.value,
        phone: $('#profile-phone')?.value,
        faculty: $('#profile-faculty')?.value,
        study_level: $('#profile-level')?.value,
        student_id: $('#profile-student-id')?.value,
        bio: $('#profile-bio')?.value
      });
      if (!res.ok) {
        showAlert('profile-alert', res.message);
        return;
      }
      showAlert('profile-alert', t('account.profile.saved'), 'success');
      showToast(t('account.toast.profileUpdated'), 'success');
      window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'change-password-form') {
    const password = $('#chg-password')?.value || '';
    const password2 = $('#chg-password2')?.value || '';
    showAlert('chg-alert', '');
    const problem = passwordProblem(password, { confirm: password2 });
    if (problem) return showAlert('chg-alert', problem);
    const btn = $('#chg-submit');
    setLoading(btn, true);
    try {
      const res = await updatePassword(password);
      if (!res.ok) return showAlert('chg-alert', res.message);
      $('#chg-password').value = '';
      $('#chg-password2').value = '';
      showAlert('chg-alert', t('account.toast.pwUpdated'), 'success');
      showToast(t('account.toast.pwUpdated'), 'success');
    } finally {
      setLoading(btn, false);
    }
    return;
  }
}

async function doLogout() {
  const res = await signOut();
  if(res.ok)clearPrivateSession();
  if (!res.ok) {
    showToast(res.message, 'error');
    return;
  }
  ui.loadedFor = null;
  ui.myAppeals = [];
  ui.tab = 'login';
  showToast(t('account.toast.loggedOut'), 'success');
  renderAccount();
  window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
}

/* ------------------------------------------------------------------ */
/* Başlanğıc                                                           */
/* ------------------------------------------------------------------ */

let started = false;

export async function initAccount() {
  if (started) return;
  started = true;
  const root = $('#account-content');
  if (!root) return;
  bindDelegated(root);
  root.innerHTML = `<p class="muted">${escapeHtml(t('common.loading'))}</p>`;
  await initAuth();
  subscribeAuth(() => {
    const section = $('#view-account');
    if (section && !section.hidden) renderAccount();
  });
  // Dil dəyişdikdə hesab ekranı yenidən çəkilir
  onLangChange(() => {
    const section = $('#view-account');
    if (section && !section.hidden) renderAccount(true);
    else ui.renderedKey = '';
  });
  renderAccount();
}

/** /account marşrutuna daxil olarkən çağırılır. */
export function openAccount() {
  const root = $('#account-content');
  if (!root) return;
  if (!started) {
    initAccount();
    return;
  }
  renderAccount();
}

/** URL-də şifrə bərpası/email təsdiqi parametrləri olubsa hesab bölməsinə keçir. */
export function handleAuthRedirect() {
  const search = new URLSearchParams(location.search);
  const hashRaw = (location.hash || '').replace(/^#/, '');
  const hashParams = new URLSearchParams(hashRaw.includes('=') ? hashRaw : '');
  const hasAuthParams = ['access_token', 'error_description', 'error_code', 'type'].some(
    (k) => search.has(k) || hashParams.has(k)
  );
  if (!hasAuthParams) return false;
  // Supabase-js URL-i özü təmizləyir; biz hesab səhifəsinə keçirik (History API).
  const path = (location.pathname || '/').replace(/\/+$/, '') || '/';
  if (path !== '/account') history.replaceState(null, '', '/account');
  return true;
}

/** Başlıqda hesab düyməsinin mətnini yeniləyir. */
export function updateAccountIndicator() {
  const link = $('#account-nav-link');
  if (!link) return;
  const auth = getAuthState();
  const label = link.querySelector('.account-nav-label');
  if (!label) return;
  if (auth.user) {
    const name = (auth.profile && auth.profile.full_name) || auth.user.email || 'Hesab';
    label.textContent = String(name).split(' ')[0] || t('nav.account');
    link.classList.add('is-authed');
    link.setAttribute('title', `Hesab: ${auth.user.email || ''}`);
  } else {
    label.textContent = t('nav.account');
    link.classList.remove('is-authed');
    link.setAttribute('title', t('nav.accountTitle'));
  }
}

export const __accountInternals = { ui, renderAccount, templateLogin, templateSignup, templateForgot };
