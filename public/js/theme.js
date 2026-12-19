/**
 * BDU Müraciət Sistemi — gecə / gündüz rejimi
 * ------------------------------------------------------------------
 * Tema `<html data-theme="dark|light">` atributu ilə idarə olunur.
 * Seçim `localStorage`-da saxlanılır (bdu_theme); sistem seçimi yoxdursa
 * `prefers-color-scheme` nəzərə alınır.
 */
export const THEME_STORAGE_KEY = 'bdu_theme';
export const THEMES = ['light', 'dark'];

function stored() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    if (THEMES.includes(value)) return value;
  } catch {
    /* keç */
  }
  return null;
}

function systemPref() {
  try {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
  } catch {
    /* keç */
  }
  return 'light';
}

let current = stored() || systemPref();

export function getTheme() {
  return current;
}

export function isDark() {
  return current === 'dark';
}

export function applyTheme(theme = current) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d1a26' : '#1A4E73');
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    const isDarkNow = theme === 'dark';
    btn.setAttribute('aria-pressed', String(isDarkNow));
    const icon = btn.querySelector('i');
    if (icon) {
      icon.classList.toggle('fa-moon', !isDarkNow);
      icon.classList.toggle('fa-sun', isDarkNow);
    }
  });
}

export function setTheme(theme) {
  if (!THEMES.includes(theme)) return false;
  current = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* keç */
  }
  applyTheme(theme);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('bdu:theme-changed', { detail: { theme } }));
    } catch {
      /* keç */
    }
  }
  return true;
}

export function toggleTheme() {
  return setTheme(current === 'dark' ? 'light' : 'dark');
}

/** `[data-theme-toggle]` düymələrini bağlayır və temanı tətbiq edir. */
export function initTheme() {
  if (typeof document === 'undefined') return;
  applyTheme(current);
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    if (btn.dataset.themeBound === '1') return;
    btn.dataset.themeBound = '1';
    btn.addEventListener('click', () => toggleTheme());
    const icon = btn.querySelector('i');
    if (icon) {
      icon.classList.toggle('fa-moon', current !== 'dark');
      icon.classList.toggle('fa-sun', current === 'dark');
    }
    btn.setAttribute('aria-pressed', String(current === 'dark'));
  });
  // Sistem temanı izlə (istifadəçi seçimi yoxdursa)
  try {
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener?.('change', (e) => {
        if (stored()) return;
        current = e.matches ? 'dark' : 'light';
        applyTheme(current);
      });
    }
  } catch {
    /* keç */
  }
}
