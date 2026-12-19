/**
 * BDU Müraciət Sistemi — Supabase müştərisi (supabase-js)
 * ------------------------------------------------------------------
 * `vendor/supabase.js` (UMD) səhifədə `window.supabase` qlobalını yaradır.
 * Bu modul tək (singleton) müştəri qaytarır:
 *
 *   • Auth          — qeydiyyat, giriş, çıxış, şifrə bərpası, sessiya
 *   • PostgREST     — profiles / user_appeals cədvəlləri (RLS ilə)
 *   • Storage       — bdu-muraciet bucket-i (müraciət JSON-ları, əlavələr)
 *
 * Yalnız publishable (ictimai) açar istifadə olunur; service_role
 * açarı frontend-də saxlanılmır.
 */
import { CONFIG } from './config.js';

let client = null;
let unavailableReason = '';

/**
 * Supabase müştərisini qaytarır. Kitabxana yüklənməyibsə `null`.
 */
export function getSupabase() {
  if (client) return client;
  const lib = typeof globalThis !== 'undefined' ? globalThis.supabase : null;
  if (!lib || typeof lib.createClient !== 'function') {
    unavailableReason = 'Supabase kitabxanası yüklənmədi (vendor/supabase.js).';
    return null;
  }
  const url = CONFIG.supabase.url;
  const key = CONFIG.supabase.publishableKey;
  if (!url || !key) {
    unavailableReason = 'Supabase URL və ya publishable açarı təyin olunmayıb (js/env.js).';
    return null;
  }
  try {
    client = lib.createClient(url, key, {
      auth: {
        storageKey: CONFIG.auth.storageKey,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit'
      },
      global: {
        headers: { 'x-application-name': 'bdu-muraciet' }
      }
    });
  } catch (err) {
    unavailableReason = err?.message || 'Supabase müştərisi yaradıla bilmədi.';
    return null;
  }
  return client;
}

export function supabaseUnavailableReason() {
  if (client) return '';
  getSupabase();
  return unavailableReason;
}

export function isSupabaseReady() {
  return Boolean(getSupabase());
}
