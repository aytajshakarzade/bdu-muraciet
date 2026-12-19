/**
 * BDU Müraciət Sistemi — interfeys köməkçiləri (toast, modal, kopyalama)
 */
import { escapeHtml } from './utils.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function showToast(message, type = 'info', timeout = 4000) {
  const container = $('#toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const icon = type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info';
  el.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 350);
  }, timeout);
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback aşağıda */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.hidden = false;
  document.body.classList.add('modal-open');
  const focusable = el.querySelector('input, select, button:not([data-close-modal]), textarea, a[href]');
  if (focusable) focusable.focus();
}

export function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.hidden = true;
  if (!document.querySelector('.modal:not([hidden])')) document.body.classList.remove('modal-open');
}

export function setLoading(button, loading) {
  if (!button) return;
  const label = button.querySelector('.btn-label');
  const spinner = button.querySelector('.btn-spinner');
  button.disabled = loading;
  if (label) label.hidden = loading;
  if (spinner) spinner.hidden = !loading;
  button.classList.toggle('is-loading', loading);
}

export function clearErrors(form) {
  if (!form) return;
  form.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
  form.querySelectorAll('.invalid').forEach((el) => {el.classList.remove('invalid');el.removeAttribute('aria-invalid');});
}

const FIELD_ID_MAP = { full_name: 'name', study_level: 'level' };

export function showFieldErrors(form, errors) {
  if (!form) return;
  Object.entries(errors || {}).forEach(([key, message]) => {
    const errId = FIELD_ID_MAP[key] || key;
    const err = form.querySelector(`#f-${errId}-error`);
    if (err) err.textContent = message;
    const inputName = key === 'contact' ? 'email' : key;
    const input = form.querySelector(`[name="${inputName}"]`) || document.getElementById(`f-${errId}`);
    if (input) {input.classList.add('invalid');input.setAttribute('aria-invalid','true');if(err)input.setAttribute('aria-describedby',err.id);}
  });
  const first = form.querySelector('.field-error:not(:empty)');
  if (first) {
    const field = first.closest('.field') || first;
    field.scrollIntoView({ behavior: 'auto', block: 'center' });
    const control=field.querySelector('input, select, textarea')||form.querySelector('[aria-invalid=true]');
    control?.focus({preventScroll:true});
  }
}
