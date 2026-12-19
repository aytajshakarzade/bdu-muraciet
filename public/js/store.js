/**
 * BDU Müraciət Sistemi — məlumat qatı (Supabase Storage + PostgREST)
 * ------------------------------------------------------------------
 * Backend yoxdur: oxu/yazma əməliyyatları brauzerdən birbaşa Supabase-ə
 * (supabase-js müştərisi ilə) edilir.
 *
 * İstifadə olunan açar: publishable (anon) — `js/env.js` → CONFIG.supabase.
 * `service_role` açarı frontend-də SAXLANILMIR. Bucket-ə giriş üçün
 * `supabase/schema.sql` faylındakı Storage RLS siyasətləri tətbiq olunmalıdır.
 *
 * Bucket strukturu (bdu-muraciet):
 *   appeals/<CODE>.json                  — müraciətin tam JSON-u
 *   attachments/<CODE>/<ts>-<filename>   — əlavə fayllar
 *   settings/app.json                    — sayt parametrləri (AI servis ünvanı)
 *
 * Cədvəllər (RLS ilə):
 *   profiles       — istifadəçi profilləri
 *   user_appeals   — istifadəçi ↔ müraciət kodu əlaqəsi
 */
import { CONFIG } from './config.js';
import { getSupabase, supabaseUnavailableReason } from './supabase.js';
import {
  generateAppealCode, normalizeAppealCode,
  sanitizeFilename, uid, safeJsonParse, normalizeUrl
} from './utils.js';

const BUCKET = CONFIG.supabase.bucket;

export class StoreError extends Error {
  constructor(message, { status = 0, code = 'STORE_ERROR', details = null, setup = false } = {}) {
    super(message);
    this.name = 'StoreError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.setup = setup;
  }
}

/** Storage icazəsi (RLS) ilə bağlı xəta mesajı */
export const SETUP_MESSAGE =
  'Supabase Storage icazəsi yoxdur. Supabase Dashboard → SQL Editor-də supabase/schema.sql skriptini işlədin.';

function client() {
  const sb = getSupabase();
  if (!sb) {
    throw new StoreError(supabaseUnavailableReason() || 'Supabase əlçatan deyil.', { code: 'NO_CLIENT' });
  }
  return sb;
}

function isRlsError(error) {
  const msg = String(error?.message || '');
  const code = String(error?.statusCode || error?.status || '');
  return /row-level security|row level security|AccessDenied|not authorized|unauthorized/i.test(`${msg} ${code}`)
    || code === '403';
}

function isNetworkError(error) {
  const msg = String(error?.message || '');
  return /failed to fetch|networkerror|load failed|fetch failed|network/i.test(msg);
}

function wrapStorageError(error, fallback = 'Əməliyyat alınmadı.') {
  if (error instanceof StoreError) return error;
  if (isRlsError(error)) {
    return new StoreError(SETUP_MESSAGE, { status: 403, code: 'RLS', setup: true, details: error });
  }
  if (isNetworkError(error)) {
    return new StoreError('Şəbəkə xətası: serverə qoşulmaq mümkün olmadı. İnternetinizi yoxlayın.', { code: 'NETWORK' });
  }
  const msg = error?.message && error.message !== '{}' ? error.message : fallback;
  return new StoreError(String(msg), { status: Number(error?.status) || 0, code: String(error?.statusCode || 'STORE_ERROR'), details: error });
}

/* ------------------------------------------------------------------ */
/* Storage primitivləri                                                */
/* ------------------------------------------------------------------ */

async function listPrefix(prefix, { limit = 1000, offset = 0, sortColumn = 'name', order = 'asc' } = {}) {
  const sb = client();
  const { data, error } = await sb.storage.from(BUCKET).list(prefix.replace(/\/+$/, ''), {
    limit,
    offset,
    sortBy: { column: sortColumn, order }
  });
  if (error) throw wrapStorageError(error, 'Faylların siyahısı oxunmadı.');
  return Array.isArray(data) ? data : [];
}

async function uploadObject(path, body, contentType) {
  const sb = client();
  const { data, error } = await sb.storage.from(BUCKET).upload(path, body, {
    contentType: contentType || 'application/octet-stream',
    upsert: true,
    cacheControl: '0'
  });
  if (error) throw wrapStorageError(error, 'Fayl yüklənmədi.');
  return data;
}

/** Faylı mətn kimi oxuyur. Fayl yoxdursa `null`. */
async function downloadObjectText(path) {
  const sb = client();
  const { data, error } = await sb.storage.from(BUCKET).download(path);
  if (error) {
    if (isRlsError(error)) throw wrapStorageError(error);
    if (isNetworkError(error)) throw wrapStorageError(error);
    return null; // mövcud olmayan obyekt (Supabase 400/404 qaytarır)
  }
  try {
    return await data.text();
  } catch {
    return null;
  }
}

async function deleteObjects(paths) {
  if (!paths.length) return [];
  const sb = client();
  const { data, error } = await sb.storage.from(BUCKET).remove(paths);
  if (error) throw wrapStorageError(error, 'Fayl silinmədi.');
  return data || [];
}

async function createSignedUrl(path, expiresIn = 300) {
  const sb = client();
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) throw wrapStorageError(error, 'İmzalı link yaradılmadı.');
  return data.signedUrl;
}

/* ------------------------------------------------------------------ */
/* Müraciətlər                                                         */
/* ------------------------------------------------------------------ */

const appealsPrefix = 'appeals';
const appealPath = (code) => `${appealsPrefix}/${normalizeAppealCode(code)}.json`;

/** Bütün müraciət fayllarının siyahısı (metadata). */
export async function listAppealFiles() {
  const all = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 20000; offset += pageSize) {
    const page = await listPrefix(appealsPrefix, { limit: pageSize, offset, sortColumn: 'name', order: 'asc' });
    all.push(...page);
    if (page.length < pageSize) break;
  }
  return all
    .filter((f) => f && typeof f.name === 'string' && f.name.toLowerCase().endsWith('.json'))
    .map((f) => ({
      code: normalizeAppealCode(f.name.replace(/\.json$/i, '')),
      name: f.name,
      created_at: f.created_at,
      updated_at: f.updated_at,
      size: f.metadata?.size ?? null
    }));
}

/** Bir müraciəti koduna görə oxuyur. Tapılmasa null. */
export async function getAppeal(code) {
  const normalized = normalizeAppealCode(code);
  if (!normalized) return null;
  const text = await downloadObjectText(appealPath(normalized));
  if (!text) return null;
  const appeal = safeJsonParse(text, null);
  if (!appeal || typeof appeal !== 'object') return null;
  return normalizeAppeal(appeal);
}

function normalizeAppeal(a) {
  const history = Array.isArray(a.history) ? a.history : [];
  const attachments = Array.isArray(a.attachments) ? a.attachments : [];
  return {
    ...a,
    code: normalizeAppealCode(a.code || a.id || ''),
    status: a.status || 'new',
    priority: a.priority || 'normal',
    anonymous: Boolean(a.anonymous),
    history,
    attachments
  };
}

/** Müraciəti yazır (upsert). */
export async function saveAppeal(appeal) {
  const normalized = normalizeAppeal(appeal);
  normalized.updated_at = new Date().toISOString();
  if (!normalized.created_at) normalized.created_at = normalized.updated_at;
  await uploadObject(appealPath(normalized.code), JSON.stringify(normalized), 'application/json');
  return normalized;
}

/**
 * Storage-a yazma icazəsinin olub-olmadığını yoxlayır (kiçik probe faylı).
 * Nəticə: { ok, error }
 */
export async function probeStorageAccess() {
  try {
    const sb = client();
    const path = `_access/probe-${Date.now()}.json`;
    const up = await sb.storage.from(BUCKET).upload(path, '{"probe":true}', {
      contentType: 'application/json',
      upsert: true
    });
    if (up.error) return { ok: false, error: up.error, setup: isRlsError(up.error) };
    await sb.storage.from(BUCKET).remove([path]);
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err, setup: isRlsError(err) || err?.setup === true };
  }
}

/** Bütün müraciətləri oxuyur (yüksək paralelliklə — sürətli yüklənmə). */
export async function getAllAppeals({ onProgress } = {}) {
  const files = await listAppealFiles();
  const results = [];
  const failed = [];
  const concurrency = 16;
  let cursor = 0;
  let done = 0;

  async function worker() {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= files.length) return;
      const file = files[index];
      try {
        const text = await downloadObjectText(appealPath(file.code));
        const parsed = text ? safeJsonParse(text, null) : null;
        if (parsed) results.push(normalizeAppeal(parsed));
        else failed.push(file.code);
      } catch (err) {
        if (err?.code === 'RLS' || err?.setup) throw err;
        failed.push(file.code);
      }
      done += 1;
      if (typeof onProgress === 'function') onProgress(done, files.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(files.length, 1)) }, () => worker()));
  results.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  // Bucket boşdursa: ya həqiqətən müraciət yoxdur, ya da RLS icazəsi yoxdur.
  let storageBlocked = false;
  if (files.length === 0) {
    const probe = await probeStorageAccess();
    storageBlocked = !probe.ok && Boolean(probe.setup);
  }

  return { appeals: results, failed, listed: files.length, storageBlocked };
}

/** Yeni müraciət yaradır: unikal müraciət kodu generasiya edir. */
export async function createAppeal(payload) {
  const now = new Date().toISOString();
  let code = '';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateAppealCode(new Date().getFullYear());
    try {
      const text = await downloadObjectText(appealPath(candidate));
      if (text === null) {
        code = candidate;
        break;
      }
    } catch (err) {
      if (err?.code === 'RLS' || err?.setup) throw err;
      code = candidate;
      break;
    }
  }
  if (!code) code = generateAppealCode(new Date().getFullYear());

  const appeal = normalizeAppeal({
    id: code,
    code,
    created_at: now,
    updated_at: now,
    ...payload,
    status: 'new',
    history: [
      {
        id: uid('h'),
        at: now,
        type: 'created',
        text: 'Müraciət qeydə alındı və baxılması üçün qeydiyyata götürüldü.',
        by: 'system'
      }
    ]
  });

  await saveAppeal(appeal);
  return { appeal };
}

/** İzləmə: müraciət koduna görə müraciəti qaytarır. */
export async function verifyAppealAccess(code) {
  const normalized = normalizeAppealCode(code);
  if (!normalized) return { ok: false, reason: 'Müraciət kodunu daxil edin.' };
  const appeal = await getAppeal(normalized);
  if (!appeal) return { ok: false, reason: 'Müraciət tapılmadı. Kodu yoxlayın.' };
  return { ok: true, appeal };
}

/** Müraciətə əlavə məlumat / cavab yazmaq (hazır obyekt verilərsə əlavə oxuma olmur). */
export async function appendToAppeal(code, entry, existing = null) {
  const appeal = existing || await getAppeal(code);
  if (!appeal) throw new StoreError('Müraciət tapılmadı.', { code: 'NOT_FOUND' });
  appeal.history = Array.isArray(appeal.history) ? appeal.history : [];
  appeal.history.push({ id: uid('h'), at: new Date().toISOString(), ...entry });
  return saveAppeal(appeal);
}

/** Status dəyişmək (tarixçəyə yazılır). */
export async function updateAppealStatus(code, status, { note = '', by = 'admin', direction = null, appeal: existing = null } = {}) {
  const appeal = existing || await getAppeal(code);
  if (!appeal) throw new StoreError('Müraciət tapılmadı.', { code: 'NOT_FOUND' });
  appeal.history = Array.isArray(appeal.history) ? appeal.history : [];
  appeal.status = status;
  if (direction) appeal.direction = direction;
  appeal.history.push({
    id: uid('h'),
    at: new Date().toISOString(),
    type: 'status',
    status,
    text: note || '',
    by
  });
  return saveAppeal(appeal);
}

/** Müraciəti silir (obyekt + əlavələr) */
export async function deleteAppeal(code) {
  const normalized = normalizeAppealCode(code);
  const paths = [appealPath(normalized)];
  try {
    const attachments = await listPrefix(`attachments/${normalized}`, { limit: 1000 });
    for (const file of attachments) {
      if (file?.name) paths.push(`attachments/${normalized}/${file.name}`);
    }
  } catch {
    /* əlavələr siyahıya alınmadısa, əsas faylı yenə silirik */
  }
  await deleteObjects(paths);
  return true;
}

/* ------------------------------------------------------------------ */
/* Əlavə fayllar                                                       */
/* ------------------------------------------------------------------ */

export async function uploadAttachment(code, file) {
  const normalized = normalizeAppealCode(code);
  const safeName = sanitizeFilename(file.name);
  const path = `attachments/${normalized}/${Date.now()}-${safeName}`;
  await uploadObject(path, file, file.type || 'application/octet-stream');
  return {
    name: file.name,
    path,
    size: file.size,
    type: file.type || 'application/octet-stream',
    uploaded_at: new Date().toISOString()
  };
}

export async function listAttachments(code) {
  const normalized = normalizeAppealCode(code);
  const files = await listPrefix(`attachments/${normalized}`, { limit: 1000 });
  return files
    .filter((f) => f && f.name && f.id)
    .map((f) => ({
      name: f.name,
      path: `attachments/${normalized}/${f.name}`,
      size: f.metadata?.size ?? null,
      type: f.metadata?.mimetype || 'application/octet-stream',
      updated_at: f.updated_at
    }));
}

export async function removeAttachment(path) {
  await deleteObjects([path]);
  return true;
}

export async function getAttachmentUrl(path, expiresIn = 300) {
  return createSignedUrl(path, expiresIn);
}

/* ------------------------------------------------------------------ */
/* Sayt parametrləri (settings/app.json)                               */
/* ------------------------------------------------------------------ */

const DEFAULT_SETTINGS = { ai_backend_url: '' };

function readCachedSettings() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKeys.settingsCache);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedSettings(settings) {
  try {
    localStorage.setItem(CONFIG.storageKeys.settingsCache, JSON.stringify(settings));
  } catch {
    /* brauzer yaddaşı əlçatan deyilsə keç */
  }
}

/** Parametrləri qaytarır: əvvəl keş, sonra Supabase, sonda standart. */
export async function getSettings({ force = false } = {}) {
  if (!force) {
    const cached = readCachedSettings();
    if (cached && cached.ai_backend_url !== undefined) return { ...DEFAULT_SETTINGS, ...cached };
  }
  try {
    const text = await downloadObjectText(CONFIG.supabase.settingsPath);
    const parsed = text ? safeJsonParse(text, null) : null;
    if (parsed && typeof parsed === 'object') {
      const settings = { ...DEFAULT_SETTINGS, ...parsed };
      writeCachedSettings(settings);
      return settings;
    }
  } catch {
    /* parametrlər oxunmadısa standartlarla davam edilir */
  }
  const cached = readCachedSettings();
  return { ...DEFAULT_SETTINGS, ...(cached || {}) };
}

/** Parametrləri Supabase-ə yazır. */
export async function saveSettings(patch) {
  const current = await getSettings({ force: true });
  const next = { ...current, ...patch, updated_at: new Date().toISOString() };
  await uploadObject(CONFIG.supabase.settingsPath, JSON.stringify(next), 'application/json');
  writeCachedSettings(next);
  return next;
}

/** AI servisinin işlək ünvanı (yerli üstünlük: localStorage → settings → config). */
export function resolveAiBaseUrl(settings) {
  let local = '';
  try {
    local = localStorage.getItem(CONFIG.storageKeys.aiUrl) || '';
  } catch {
    local = '';
  }
  const fromServer = settings?.ai_backend_url || '';
  return normalizeUrl(local || fromServer || CONFIG.ai.baseUrl);
}

/* ------------------------------------------------------------------ */
/* İstifadəçi ↔ müraciət əlaqəsi (user_appeals cədvəli)                 */
/* ------------------------------------------------------------------ */

const userAppealsTable = () => CONFIG.supabase.tables.userAppeals;

function isMissingRelation(error) {
  const code = String(error?.code || '');
  return code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(String(error?.message || ''));
}

/** Müraciəti cari istifadəçinin hesabına bağlayır (giriş edilibsə). */
export async function linkAppealToUser(userId, code) {
  if (!userId || !code) return { ok: false };
  const sb = getSupabase();
  if (!sb) return { ok: false };
  const { error } = await sb
    .from(userAppealsTable())
    .upsert({ user_id: userId, appeal_code: normalizeAppealCode(code) }, { onConflict: 'user_id,appeal_code', ignoreDuplicates: true });
  if (error) return { ok: false, error };
  return { ok: true };
}

/** İstifadəçinin hesabına bağlı müraciət kodları. */
export async function listUserAppealCodes(userId) {
  if (!userId) return [];
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from(userAppealsTable())
    .select('appeal_code, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) {
    if (isMissingRelation(error)) return { missing: true, codes: [] };
    return [];
  }
  return (data || []).map((row) => normalizeAppealCode(row.appeal_code)).filter(Boolean);
}

/** İstifadəçinin müraciətlərini tam oxuyur (əvvəl kodlar, sonra JSON-lar). */
export async function listUserAppeals(userId) {
  const codes = await listUserAppealCodes(userId);
  if (codes && !Array.isArray(codes)) return { appeals: [], missing: Boolean(codes.missing) };
  if (!codes.length) return { appeals: [], missing: false };
  const appeals = [];
  for (const code of codes) {
    try {
      const appeal = await getAppeal(code);
      if (appeal) appeals.push(appeal);
    } catch {
      /* bir müraciət oxunmadısa davam et */
    }
  }
  appeals.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return { appeals, missing: false };
}

/* ------------------------------------------------------------------ */
/* Bu cihazda yadda saxlanan müraciətlər (sürətli izləmə)              */
/* ------------------------------------------------------------------ */

export function listSavedAppeals() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKeys.myAppeals);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list.filter((x) => x && typeof x.code === 'string' && x.code).map((x) => ({
          code: normalizeAppealCode(x.code),
          subject: x.subject || '',
          created_at: x.created_at || ''
        }))
      : [];
  } catch {
    return [];
  }
}

export function saveLocalAppeal({ code, subject = '', created_at = '' }) {
  if (!code) return;
  const list = listSavedAppeals().filter((x) => normalizeAppealCode(x.code) !== normalizeAppealCode(code));
  list.unshift({
    code: normalizeAppealCode(code),
    subject,
    created_at: created_at || new Date().toISOString()
  });
  try {
    localStorage.setItem(CONFIG.storageKeys.myAppeals, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* keç */
  }
}

export function removeLocalAppeal(code) {
  const target = normalizeAppealCode(code);
  const list = listSavedAppeals().filter((x) => normalizeAppealCode(x.code) !== target);
  try {
    localStorage.setItem(CONFIG.storageKeys.myAppeals, JSON.stringify(list));
  } catch {
    /* keç */
  }
}

/* ------------------------------------------------------------------ */
/* Sağlamlıq yoxlaması                                                 */
/* ------------------------------------------------------------------ */

/** Storage-a giriş yoxlaması (bucket + RLS). */
export async function pingStorage() {
  try {
    const sb = getSupabase();
    if (!sb) return false;
    const { error } = await sb.storage.from(BUCKET).list('appeals', { limit: 1 });
    if (error) return false;
    const probe = await probeStorageAccess();
    return probe.ok;
  } catch {
    return false;
  }
}

/** AI servisinin sağlamlıq yoxlaması: GET / */
export async function pingAi(baseUrl) {
  const url = normalizeUrl(baseUrl);
  if (!url) return { ok: false, error: 'Ünvan göstərilməyib.' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.ai.healthTimeoutMs);
  try {
    const res = await fetch(`${url}/`, { method: 'GET', signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'Vaxt bitdi' : 'Qoşulmaq mümkün olmadı' };
  } finally {
    clearTimeout(timer);
  }
}

/** E-poçt ünvanına görə açıq (adlı) müraciətləri tapır — izləməni asanlaşdırır. */
export async function searchAppealsByEmail(email) {
  const target = String(email || '').trim().toLowerCase();
  if (!target) return [];
  const { appeals } = await getAllAppeals();
  return appeals
    .filter((a) => !a.anonymous && String(a.email || '').trim().toLowerCase() === target)
    .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
}

/**
 * Müraciətçiyə cavabı e-poçtla göndərir (AI servisindəki POST /send-reply endpoint-i).
 * @returns {Promise<{ok: boolean, error?: string, data?: object}>}
 */
export async function sendReplyEmail({ baseUrl, to, code, subject, text, fromLabel = '' }) {
  const url = normalizeUrl(baseUrl);
  if (!url) return { ok: false, error: 'NO_URL' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.ai.timeoutMs || 25000);
  try {
    const res = await fetch(`${url}/send-reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, code, subject, text, from_label: fromLabel }),
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.ok === false) {
      const msg = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
      return { ok: false, error: String(msg), notConfigured: res.status === 503 || data?.not_configured === true };
    }
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'TIMEOUT' : String(err?.message || 'NETWORK') };
  } finally {
    clearTimeout(timer);
  }
}

/** E-poçt xidmətinin vəziyyəti (GET /email-status). */
export async function getEmailStatus(baseUrl) {
  const url = normalizeUrl(baseUrl);
  if (!url) return { ok: false, configured: false, error: 'NO_URL' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.ai.healthTimeoutMs || 4000);
  try {
    const res = await fetch(`${url}/email-status`, { method: 'GET', signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return { ok: false, configured: false, error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return { ok: true, configured: Boolean(data?.configured), data };
  } catch (err) {
    return { ok: false, configured: false, error: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK' };
  } finally {
    clearTimeout(timer);
  }
}

export const __storeInternals = {
  appealPath,
  appealsPrefix,
  uploadObject,
  deleteObjects,
  createSignedUrl,
  listPrefix,
  client
};
