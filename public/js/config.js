/**
 * BDU Müraciət Sistemi — konfiqurasiya
 * ------------------------------------------------------------------
 * Sayt statikdir (Render Static Site). Bütün əməliyyatlar brauzerdən
 * birbaşa Supabase REST API vasitəsilə aparılır:
 *   • Supabase Auth  — qeydiyyat, giriş, çıxış, şifrə bərpası, sessiya
 *   • Supabase PostgreSQL (PostgREST) — istifadəçi profilləri (RLS ilə)
 *   • Supabase Storage — müraciət JSON-ları, əlavə fayllar, parametrlər
 *
 * AÇARLAR (environment variables):
 *   SUPABASE_URL               — layihə ünvanı
 *   SUPABASE_PUBLISHABLE_KEY   — publishable / anon açarı (brauzer üçün təhlükəsizdir)
 *
 * Bu faylda `service_role` / `secret` açarı SAXLANILMIR və brauzerə
 * göndərilmir. Açarlar `scripts/build-env.mjs` tərəfindən build zamanı
 * `public/js/env.js` faylına yazılır (Render → Environment → Environment
 * Variables). `env.js` yoxdursa aşağıdakı ehtiyat dəyərlər işlədilir —
 * publishable açar paylaşıla bilən açardır (RLS qaydaları onu məhdudlaşdırır).
 *
 * Supabase layihəsi: oiarsdlsfcrlanjfuwkh
 * Bucket: bdu-muraciet (private + RLS siyasətləri — supabase/schema.sql)
 */
const ENV = (typeof globalThis !== 'undefined' && globalThis.__BDU_ENV__) || {};

const DEFAULT_SUPABASE_URL = 'https://oiarsdlsfcrlanjfuwkh.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_nHj5g1qGo6YEL9OJeE_mkw_do-ZqctV';

export const CONFIG = {
  site: {
    name: 'BDU Müraciət Sistemi',
    organization: 'Bakı Dövlət Universiteti',
    shortName: 'BDU Müraciət',
    version: '4.0.0'
  },

  supabase: {
    url: String(ENV.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''),
    publishableKey: String(
      ENV.SUPABASE_PUBLISHABLE_KEY || ENV.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY
    ),
    bucket: 'bdu-muraciet',
    settingsPath: 'settings/app.json',
    tables: {
      profiles: 'profiles',
      userAppeals: 'user_appeals'
    },
    /** Supabase Dashboard → SQL Editor üçün birbaşa keçid */
    sqlEditorUrl: 'https://supabase.com/dashboard/project/oiarsdlsfcrlanjfuwkh/sql/new'
  },

  api: { baseUrl: String(ENV.API_BASE_URL || 'https://bdu-muraciet-desk.onrender.com') },

  auth: {
    /** Sessiya localStorage-da bu açarla saxlanılır (səhifə yenilənəndə qalır) */
    storageKey: 'bdu-auth-token',
    /** Şifrə bərpası / e-poçt təsdiqi linklərinin qayıtdığı ünvan */
    redirectPath: '/',
    minPasswordLength: 8
  },

  /**
   * AI köməkçi servisi (ai_backend/app.py).
   * Render-də deploy etdikdən sonra servisin ünvanını Admin → Ayarlar
   * bölməsində yazın (Supabase-də settings/app.json faylında saxlanılır).
   * Boş olduqda sayt heç bir xarici sorğu göndərmir və çatbot cavabı
   * yerli bilik bazasından verir.
   */
  ai: {
    baseUrl: String(ENV.AI_BASE_URL || ''),
    timeoutMs: 25000,
    healthTimeoutMs: 4000
  },

  limits: {
    descriptionMin: 20,
    descriptionMax: 5000,
    subjectMax: 120,
    attachmentMaxBytes: 5 * 1024 * 1024,
    attachmentTypes: [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain'
    ]
  },

  storageKeys: {
    draft: 'bdu_apply_draft',
    myAppeals: 'bdu_my_appeals',
    aiUrl: 'bdu_ai_url',
    settingsCache: 'bdu_settings_cache'
  }
};

export default CONFIG;
