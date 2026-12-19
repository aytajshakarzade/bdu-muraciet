/**
 * BDU Müraciət Sistemi — mühit dəyişənləri (runtime konfiqurasiya)
 * ------------------------------------------------------------------
 * AVTOMATİK YARADILIB: scripts/build-env.mjs (2026-12-19T18:13:22.738Z)
 * Mənbə: Render → Environment → Environment Variables
 *   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY
 *
 * DİQQƏT: burada yalnız publishable (ictimai) açar saxlanılır.
 * service_role / sb_secret_... açarı frontend-ə HEÇ VAXT yazılmamalıdır.
 */
(function () {
  var env = {
    SUPABASE_URL: "https://oiarsdlsfcrlanjfuwkh.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_nHj5g1qGo6YEL9OJeE_mkw_do-ZqctV"
  };
  var g = typeof globalThis !== 'undefined' ? globalThis : window;
  g.__BDU_ENV__ = Object.assign({}, g.__BDU_ENV__ || {}, env);
})();
