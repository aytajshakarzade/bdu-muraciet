/**
 * BDU Müraciət Sistemi — i18n nüvəsi (çoxdillilik)
 * ------------------------------------------------------------------
 * Dəstəklənən dillər: az (Azərbaycanca), en (English), ru (Русский), tr (Türkçe)
 *
 * İstifadə:
 *   import { t, setLang, getLang, applyTranslations } from './i18n/index.js';
 *   t('nav.home')            → cari dildə mətn
 *   t('track.emailFound', { n: 3 }) → şablon dəyişənləri ilə
 *
 * HTML-də avtomatik tərcümə:
 *   data-i18n="key"             → textContent
 *   data-i18n-html="key"        → innerHTML (dic sətri özümüzündür, təhlükəsizdir)
 *   data-i18n-placeholder="key" → placeholder atributu
 *   data-i18n-title="key"       → title atributu
 *   data-i18n-aria-label="key"  → aria-label atributu
 *   data-i18n-alt="key"         → alt atributu
 *
 * Modul DOM-dan asılı deyil — Node testlərində birbaşa import olunur.
 */
import { az } from './az.js';
import { en } from './en.js';
import { ru } from './ru.js';
import { tr } from './tr.js';

export const LANGS = [
  { code: 'az', label: 'Azərbaycanca', short: 'AZ' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'tr', label: 'Türkçe', short: 'TR' }
];

export const DICTS = { az, en, ru, tr };

export const LANG_STORAGE_KEY = 'bdu_lang';

const MONTHS = {
  az: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
};

const HTML_LANG = { az: 'az', en: 'en', ru: 'ru', tr: 'tr' };

function readStoredLang() {
  try {
    const stored = localStorage.getItem(LANG_STORAGE_KEY);
    if (stored && DICTS[stored]) return stored;
  } catch {
    /* brauzer yaddaşı əlçatan deyilsə keç */
  }
  return null;
}

let currentLang = readStoredLang() || 'az';
const listeners = new Set();

/* ------------------------------------------------------------------ */
/* Dil vəziyyəti                                                       */
/* ------------------------------------------------------------------ */

export function getLang() {
  return currentLang;
}

export function isSupportedLang(code) {
  return Boolean(code && DICTS[code]);
}

export function getMonthNames(lang = currentLang) {
  return MONTHS[lang] || MONTHS.az;
}

export function getMonthName(index, lang = currentLang) {
  const list = getMonthNames(lang);
  return list[index] || '';
}

export function getLocale(lang = currentLang) {
  return { az: 'az-AZ', en: 'en-GB', ru: 'ru-RU', tr: 'tr-TR' }[lang] || 'az-AZ';
}

export function getHtmlLang(lang = currentLang) {
  return HTML_LANG[lang] || 'az';
}

/* ------------------------------------------------------------------ */
/* Tərcümə                                                             */
/* ------------------------------------------------------------------ */

export function t(key, vars) {
  const dict = DICTS[currentLang] || DICTS.az;
  let value = dict[key];
  if (value === undefined) value = DICTS.az[key];
  if (value === undefined) value = key;
  if (vars && typeof value === 'string' && value.indexOf('{') !== -1) {
    value = value.replace(/\{(\w+)\}/g, (match, name) => (
      vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match
    ));
  }
  return value;
}

export function hasKey(key) {
  return Boolean(DICTS[currentLang]?.[key] !== undefined || DICTS.az[key] !== undefined);
}

/* ------------------------------------------------------------------ */
/* DOM-a tətbiq                                                        */
/* ------------------------------------------------------------------ */

export function applyTranslations(root) {
  if (typeof document === 'undefined') return;
  const scope = root || document;
  const html = getHtmlLang();
  if (!root && document.documentElement) document.documentElement.setAttribute('lang', html);

  scope.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  scope.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.getAttribute('data-i18n-html'));
  });
  scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
  });
  scope.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label')));
  });
  scope.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    el.setAttribute('alt', t(el.getAttribute('data-i18n-alt')));
  });

  // Dil seçim elementlərini sinxronlaşdır
  scope.querySelectorAll('select[data-lang-select]').forEach((sel) => {
    if (sel.value !== currentLang) sel.value = currentLang;
  });
  scope.querySelectorAll('[data-lang-select] button[data-lang-option]').forEach((btn) => {
    const active = btn.dataset.langOption === currentLang;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
    if (active) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  });
}

export function setLang(lang) {
  if (!DICTS[lang] || lang === currentLang) return false;
  currentLang = lang;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* keç */
  }
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('lang', getHtmlLang());
    applyTranslations(document);
  }
  for (const fn of listeners) {
    try {
      fn(lang);
    } catch (err) {
      console.error('i18n listener xətası:', err);
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('bdu:lang-changed', { detail: { lang } }));
    } catch {
      /* CustomEvent olmaya bilər */
    }
  }
  return true;
}

export function onLangChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Dil seçicisini qurur. İki formu dəstəkləyir:
 *   • `<select data-lang-select>` — klassik açılan siyahı
 *   • `<div data-lang-select>` (və ya `<nav>`) — kompakt seqmentli seçici
 * Şətir/düymə: `<div class="lang-switch" data-lang-select></div>`
 */
export function initLangSelect(el) {
  if (!el) return;
  el.setAttribute('aria-label', t('lang.label'));

  if (el.tagName === 'SELECT') {
    el.innerHTML = LANGS.map((l) => (
      `<option value="${l.code}" title="${l.label}">${l.short}</option>`
    )).join('');
    el.value = currentLang;
    if (el.dataset.langBound === '1') return;
    el.dataset.langBound = '1';
    el.addEventListener('change', () => {
      setLang(el.value);
    });
    return;
  }

  // Seqmentli (pill) seçici
  el.classList.add('lang-switch');
  el.innerHTML = LANGS.map((l) => (
    `<button type="button" class="lang-option${l.code === currentLang ? ' active' : ''}"` +
    ` data-lang-option="${l.code}" aria-pressed="${l.code === currentLang}"` +
    ` title="${l.label}" lang="${HTML_LANG[l.code] || l.code}">${l.short}</button>`
  )).join('');
  el.setAttribute('role', 'group');
  if (el.dataset.langBound === '1') return;
  el.dataset.langBound = '1';
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-lang-option]');
    if (!btn) return;
    setLang(btn.dataset.langOption);
  });
}

/* İlkin olaraq `<html lang>` atributunu qur */
if (typeof document !== 'undefined' && document.documentElement) {
  document.documentElement.setAttribute('lang', getHtmlLang());
}

export default { t, setLang, getLang, applyTranslations, initLangSelect, onLangChange };
