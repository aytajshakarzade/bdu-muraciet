#!/usr/bin/env node
/**
 * scripts/build-env.mjs
 * ------------------------------------------------------------------
 * Render Static Site build addımı: mühit dəyişənlərindən `public/js/env.js`
 * faylını yaradır.
 *
 * İstifadə (Render → Settings → Build Command):
 *     node scripts/build-env.mjs
 *
 * Dəstəklənən dəyişənlər:
 *     SUPABASE_URL               (məs. https://oiarsdlsfcrlanjfuwkh.supabase.co)
 *     SUPABASE_PUBLISHABLE_KEY   (publishable / anon açar) — alternativ: SUPABASE_ANON_KEY
 *
 * Qeyd: `service_role` açarı QƏSDƏN oxunmur və frontend-ə yazılmır.
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = resolve(__dirname, '..', 'public', 'js', 'env.js');

const FALLBACK_URL = 'https://oiarsdlsfcrlanjfuwkh.supabase.co';
const FALLBACK_KEY = 'sb_publishable_nHj5g1qGo6YEL9OJeE_mkw_do-ZqctV';

function clean(value) {
  return String(value ?? '').trim().replace(/^['"]|['"]$/g, '');
}

const url = clean(process.env.SUPABASE_URL) || FALLBACK_URL;
const api = clean(process.env.API_BASE_URL) || 'https://bdu-muraciet-desk.onrender.com';
if(!/^https:\/\//.test(api)&&!(process.env.NODE_ENV==='test'&&/^http:\/\/127\.0\.0\.1:/.test(api)))throw Error('Invalid API_BASE_URL');
const ai = clean(process.env.AI_BASE_URL);
if(ai&&!/^https:\/\//.test(ai))throw Error('Invalid AI_BASE_URL');
const key = clean(process.env.SUPABASE_PUBLISHABLE_KEY) || clean(process.env.SUPABASE_ANON_KEY) || FALLBACK_KEY;

if (/sb_secret_/i.test(key) || (()=>{try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='service_role'}catch{return false}})()) {
  console.error('[build-env] XƏTA: SUPABASE_PUBLISHABLE_KEY kimi secret/service_role açarı verilib. Frontend-də yalnız publishable/anon açarı istifadə olunmalıdır.');
  process.exit(1);
}

if (!/^https?:\/\//i.test(url)) {
  console.error('[build-env] XƏTA: SUPABASE_URL https:// ilə başlamalıdır.');
  process.exit(1);
}

if (!key) {
  console.error('[build-env] XƏTA: SUPABASE_PUBLISHABLE_KEY boşdur.');
  process.exit(1);
}

const content = `/**
 * BDU Müraciət Sistemi — mühit dəyişənləri (runtime konfiqurasiya)
 * ------------------------------------------------------------------
 * AVTOMATİK YARADILIB: scripts/build-env.mjs (${new Date().toISOString()})
 * Mənbə: Render → Environment → Environment Variables
 *   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY
 *
 * DİQQƏT: burada yalnız publishable (ictimai) açar saxlanılır.
 * service_role / sb_secret_... açarı frontend-ə HEÇ VAXT yazılmamalıdır.
 */
(function () {
  var env = {
    API_BASE_URL: ${JSON.stringify(api)},
    AI_BASE_URL: ${JSON.stringify(ai)},
    SUPABASE_URL: ${JSON.stringify(url)},
    SUPABASE_PUBLISHABLE_KEY: ${JSON.stringify(key)}
  };
  var g = typeof globalThis !== 'undefined' ? globalThis : window;
  g.__BDU_ENV__ = Object.assign({}, g.__BDU_ENV__ || {}, env);
})();
`;

writeFileSync(OUT_FILE, content, 'utf8');
console.log(`[build-env] public/js/env.js yazıldı → ${url}`);

import { copyFileSync, mkdirSync } from 'node:fs';
const root = resolve(__dirname, '../public');
for (const route of ['apply', 'track', 'account']) {
  mkdirSync(resolve(root, route), {recursive: true});
  copyFileSync(resolve(root, 'index.html'), resolve(root, route, 'index.html'));
}
