/**
 * BDU Müraciət Sistemi — ümumi köməkçi funksiyalar
 * Bu modul DOM-dan asılı deyil (Node testlərində birbaşa import olunur).
 */
import { STATUSES, STATUS_ORDER, CATEGORIES, FACULTY_OPTIONS, STUDY_LEVELS, isAnonAllowed } from './constants.js';
import { t, getMonthName } from './i18n/index.js';

/** Azərbaycanca ay adları (uyğunluq üçün saxlanılıb) */
export const AZ_MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'
];

const DAY_MS = 24 * 60 * 60 * 1000;

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function truncate(text, max = 80) {
  const s = String(text ?? '');
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

export function normalizeText(value) {
  const map = { 'ə': 'e', 'ı': 'i', 'ş': 's', 'ç': 'c', 'ğ': 'g', 'ö': 'o', 'ü': 'u' };
  return String(value ?? '')
    .toLowerCase()
    .replace(/[əışçğöü]/g, (ch) => map[ch] || ch)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STOPWORDS = new Set([
  've', 'ile', 'ucun', 'bu', 'o', 'bir', 'ne', 'nece', 'hansi', 'harada', 'nedir', 'nedi',
  'kim', 'kimi', 'olan', 'var', 'yox', 'de', 'da', 'ki', 'ise', 'amma', 'ancaq', 'cox', 'az',
  'men', 'sen', 'biz', 'siz', 'onlar', 'menim', 'senin', 'onun', 'bizim', 'sizin', 'onlarin',
  'haqqinda', 'barede', 'neden', 'niye', 'mi', 'mu', 'dir', 'dur', 'ler', 'lar', 'dan', 'den',
  'nin', 'nun', 'in', 'un', 'ele', 'bele', 'burada', 'orada', 'hansilar', 'hansini', 'neler',
  'nelerdir', 'melumat', 'melumatlar', 'melumati', 'haqqin', 'bare', 'daha', 'en', 'her', 'hem'
]);

export function tokenize(value) {
  const normalized = normalizeText(value);
  const parts = normalized.split(/[^a-z0-9]+/).filter((tok) => tok.length > 1 && !STOPWORDS.has(tok));
  return [...new Set(parts)];
}

export function formatDate(iso, { withTime = true } = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const month = getMonthName(d.getMonth());
  const year = d.getFullYear();
  if (!withTime) return `${dd} ${month} ${year}`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${dd} ${month} ${year}, ${hh}:${mm}`;
}

export function timeAgo(iso, now = Date.now()) {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  const diff = Math.max(0, now - ts);
  if (diff < 60 * 1000) return t('time.now');
  if (diff < 60 * 60 * 1000) return t('time.minAgo', { n: Math.floor(diff / 60000) });
  if (diff < DAY_MS) return t('time.hourAgo', { n: Math.floor(diff / 3600000) });
  if (diff < 7 * DAY_MS) return t('time.dayAgo', { n: Math.floor(diff / DAY_MS) });
  return formatDate(iso, { withTime: false });
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

/* Qlobal crypto.subtle yalnız HTTPS/localhost mühitində mövcuddur.
   HTTP üzərindən açılan səhifələrdə (məsələn, yerli şəbəkə IP-si) girişin
   işləməsi üçün aşağıda saf JavaScript SHA-256 tətbiqi saxlanılır. */
const SHA_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

export function sha256Fallback(data) {
  const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
  const bitLength = bytes.length * 8;
  const paddedLength = (((bytes.length + 9) + 63) & ~63);
  const buf = new Uint8Array(paddedLength);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + SHA_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }

  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (subtle && typeof subtle.digest === 'function') {
    try {
      const digest = await subtle.digest('SHA-256', data);
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      /* subtle əlçatan deyilsə aşağıdakı tətbiq işlədilir */
    }
  }
  return sha256Fallback(data);
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function randomString(length, alphabet = CODE_ALPHABET) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function generateAppealCode(year = new Date().getFullYear()) {
  return `BDU-${year}-${randomString(6)}`;
}

export function generatePin() {
  const bytes = randomBytes(6);
  return [...bytes].map((b) => String(b % 10)).join('');
}

export function normalizeAppealCode(input) {
  return String(input ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

export function maskEmail(email) {
  const s = String(email || '');
  const at = s.indexOf('@');
  if (at < 1) return s;
  const name = s.slice(0, at);
  const domain = s.slice(at);
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${'*'.repeat(Math.max(1, name.length - head.length))}${domain}`;
}

export function sanitizeFilename(name) {
  const base = String(name || 'fayl').split(/[\\/]/).pop();
  const cleaned = base
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  const dot = cleaned.lastIndexOf('.');
  let stem = dot > 0 ? cleaned.slice(0, dot) : cleaned;
  let ext = dot > 0 ? cleaned.slice(dot + 1) : '';
  ext = ext.replace(/[^.a-zA-Z0-9]/g, '').slice(0, 10).toLowerCase();
  stem = stem.replace(/[.\s]+$/g, '').replace(/\.{2,}/g, '.').slice(0, 60) || 'fayl';
  return ext ? `${stem}.${ext}` : stem;
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value ?? '').trim());
}

export function isValidPhone(value) {
  const s = String(value ?? '').trim();
  if (!/^\+?[\d\s()-]+$/.test(s)) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function getCategory(categoryId) {
  return CATEGORIES.find((c) => c.id === categoryId) || CATEGORIES[CATEGORIES.length - 1];
}

export function validateAppeal(data, limits = {}) {
  const minDesc = limits.descriptionMin ?? 20;
  const maxDesc = limits.descriptionMax ?? 5000;
  const maxSubject = limits.subjectMax ?? 120;
  const errors = {};
  const d = data || {};

  if (!d.category || !CATEGORIES.some((c) => c.id === d.category)) {
    errors.category = t('apply.errors.category');
  }

  const subject = String(d.subject ?? '').trim();
  if (subject.length < 5) errors.subject = t('apply.errors.subjectMin');
  else if (subject.length > maxSubject) errors.subject = t('apply.errors.subjectMax', { max: maxSubject });

  const description = String(d.description ?? '').trim();
  if (description.length < minDesc) errors.description = t('apply.errors.descMin', { min: minDesc });
  else if (description.length > maxDesc) errors.description = t('apply.errors.descMax', { max: maxDesc });

  if (d.faculty && !FACULTY_OPTIONS.includes(d.faculty)) errors.faculty = t('apply.errors.faculty');
  if (d.study_level && !STUDY_LEVELS.some((s) => s.id === d.study_level)) errors.study_level = t('apply.errors.level');
  if (d.priority && !['normal', 'high', 'critical'].includes(d.priority)) errors.priority = t('apply.errors.priority');

  if (d.due_date) {
    const due = Date.parse(`${d.due_date}T23:59:59`);
    if (Number.isNaN(due)) errors.due_date = t('apply.errors.dueDate');
    else {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (due < today.getTime()) errors.due_date = t('apply.errors.dueDate');
    }
  }

  if (d.anonymous && !isAnonAllowed(d.category)) {
    errors.anonymous = t('apply.errors.anonNotAllowed');
  }

  if (!d.anonymous) {
    const name = String(d.full_name ?? '').trim();
    if (name.length < 3) errors.full_name = t('apply.errors.name');
    else if (name.length > 100) errors.full_name = t('apply.errors.nameMax');

    const email = String(d.email ?? '').trim();
    const phone = String(d.phone ?? '').trim();
    if (email && !isValidEmail(email)) errors.email = t('apply.errors.email');
    if (phone && !isValidPhone(phone)) errors.phone = t('apply.errors.phone');
    if (!email && !phone) errors.contact = t('apply.errors.contact');
  }

  if (!d.consent) errors.consent = t('apply.errors.consent');

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Formanın 3 addımı üzrə sahə yoxlaması:
 *   1 — məsələ (kateqoriya, mövzu, izah)
 *   2 — əlaqə və təfərrüat (ad, e-poçt/telefon, razılıq, fakültə, səviyyə, prioritet)
 *   3 — yoxlama və göndərmə (tam yoxlama)
 */
export function validateStep(step, data, limits = {}) {
  const errors = {};
  const full = validateAppeal(data || {}, limits).errors;

  if (step === 1) {
    if (full.category) errors.category = full.category;
    if (full.subject) errors.subject = full.subject;
    if (full.description) errors.description = full.description;
    if (full.due_date) errors.due_date = full.due_date;
  } else if (step === 2) {
    for (const key of ['full_name', 'email', 'phone', 'contact', 'consent', 'faculty', 'study_level', 'priority', 'due_date']) {
      if (full[key]) errors[key] = full[key];
    }
  } else if (step === 3) {
    Object.assign(errors, full);
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

const PRIORITY_RANK = { critical: 3, high: 2, normal: 1 };

export function filterAppeals(appeals, filters = {}) {
  const list = Array.isArray(appeals) ? appeals : [];
  const q = normalizeText(filters.query || '').trim();
  const fromTs = filters.from ? Date.parse(`${filters.from}T00:00:00`) : null;
  const toTs = filters.to ? Date.parse(`${filters.to}T23:59:59.999`) : null;

  return list.filter((a) => {
    if (filters.status && filters.status !== 'all' && (a.status || 'new') !== filters.status) return false;
    if (filters.category && filters.category !== 'all' && a.category !== filters.category) return false;
    if (filters.priority && filters.priority !== 'all' && (a.priority || 'normal') !== filters.priority) return false;
    if (filters.faculty && filters.faculty !== 'all' && (a.faculty || '') !== filters.faculty) return false;
    if (filters.anonymous === 'yes' && !a.anonymous) return false;
    if (filters.anonymous === 'no' && a.anonymous) return false;

    // Son tarix filtri: all | overdue | today | week | has | none
    const dueFilter = filters.due || 'all';
    if (dueFilter !== 'all') {
      const dueTs = a.due_date ? Date.parse(`${a.due_date}T23:59:59`) : NaN;
      const hasDue = !Number.isNaN(dueTs);
      if (dueFilter === 'has' && !hasDue) return false;
      if (dueFilter === 'none' && hasDue) return false;
      if (dueFilter === 'overdue') {
        const open = (a.status || 'new') !== 'resolved' && (a.status || 'new') !== 'rejected';
        if (!hasDue || !open || dueTs >= Date.now()) return false;
      }
      if (dueFilter === 'today') {
        if (!hasDue) return false;
        const d = new Date(dueTs);
        const now = new Date();
        if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth() || d.getDate() !== now.getDate()) return false;
      }
      if (dueFilter === 'week') {
        if (!hasDue) return false;
        const end = Date.now() + 7 * 24 * 60 * 60 * 1000;
        if (dueTs < Date.now() || dueTs > end) return false;
      }
    }

    const created = Date.parse(a.created_at);
    if (fromTs !== null && !Number.isNaN(created) && created < fromTs) return false;
    if (toTs !== null && !Number.isNaN(created) && created > toTs) return false;

    if (q) {
      const hay = normalizeText([
        a.code, a.subject, a.description, a.full_name, a.email, a.phone,
        a.student_id, a.direction, a.category
      ].join(' '));
      const terms = q.split(/\s+/).filter(Boolean);
      if (!terms.every((term) => hay.includes(term))) return false;
    }
    return true;
  });
}

export function sortAppeals(appeals, sort = 'newest') {
  const list = [...(appeals || [])];
  const byCreatedDesc = (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at);
  switch (sort) {
    case 'oldest':
      return list.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    case 'updated':
      return list.sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at));
    case 'priority':
      return list.sort((a, b) => {
        const diff = (PRIORITY_RANK[b.priority] || 1) - (PRIORITY_RANK[a.priority] || 1);
        return diff !== 0 ? diff : byCreatedDesc(a, b);
      });
    case 'status':
      return list.sort((a, b) => {
        const diff = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
        return diff !== 0 ? diff : byCreatedDesc(a, b);
      });
    case 'dueAsc':
      // Son tarixə görə (ən yaxın əvvəl); tarixi olmayanlar sonda
      return list.sort((a, b) => {
        const ta = a.due_date ? Date.parse(a.due_date) : Infinity;
        const tb = b.due_date ? Date.parse(b.due_date) : Infinity;
        if (ta !== tb) return ta - tb;
        return byCreatedDesc(a, b);
      });
    case 'dueDesc':
      // Son tarixə görə (ən uzaq əvvəl); tarixi olmayanlar sonda
      return list.sort((a, b) => {
        const ta = a.due_date ? Date.parse(a.due_date) : -Infinity;
        const tb = b.due_date ? Date.parse(b.due_date) : -Infinity;
        if (ta !== tb) return tb - ta;
        return byCreatedDesc(a, b);
      });
    case 'newest':
    default:
      return list.sort(byCreatedDesc);
  }
}

export function computeStats(appeals, now = Date.now()) {
  const list = Array.isArray(appeals) ? appeals : [];
  const byStatus = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]));
  const byCategory = {};
  const byPriority = { normal: 0, high: 0, critical: 0 };
  const byFaculty = {};
  let anonymous = 0;
  let last7 = 0;
  let last30 = 0;
  const responseDurations = [];

  for (const a of list) {
    const status = STATUSES[a.status] ? a.status : 'new';
    byStatus[status] += 1;

    if (a.category) byCategory[a.category] = (byCategory[a.category] || 0) + 1;
    const priority = PRIORITY_RANK[a.priority] ? a.priority : 'normal';
    byPriority[priority] += 1;
    if (a.faculty) byFaculty[a.faculty] = (byFaculty[a.faculty] || 0) + 1;
    if (a.anonymous) anonymous += 1;

    const created = Date.parse(a.created_at);
    if (!Number.isNaN(created)) {
      const age = now - created;
      if (age >= 0 && age <= 7 * DAY_MS) last7 += 1;
      if (age >= 0 && age <= 30 * DAY_MS) last30 += 1;
      if (status === 'resolved' || status === 'rejected') {
        const updated = Date.parse(a.updated_at || a.created_at);
        if (!Number.isNaN(updated) && updated >= created) responseDurations.push(updated - created);
      }
    }
  }

  const total = list.length;
  const avgResponseHours = responseDurations.length
    ? Math.round((responseDurations.reduce((x, y) => x + y, 0) / responseDurations.length / 3600000) * 10) / 10
    : null;

  return {
    total,
    byStatus,
    byCategory,
    byPriority,
    byFaculty,
    anonymous,
    named: total - anonymous,
    last7,
    last30,
    resolvedRate: total ? Math.round((byStatus.resolved / total) * 100) : 0,
    avgResponseHours
  };
}

export function dailyCounts(appeals, days = 14, now = Date.now()) {
  const out = [];
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const start = today.getTime() - i * DAY_MS;
    const end = start + DAY_MS;
    const count = (appeals || []).filter((a) => {
      const ts = Date.parse(a.created_at);
      return !Number.isNaN(ts) && ts >= start && ts < end;
    }).length;
    out.push({ start, count });
  }
  return out;
}

function csvCell(value, delimiter) {
  let s = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  if (s.includes('"') || s.includes(delimiter)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(appeals, delimiter = ';') {
  const headers = [
    t('csv.code'), t('csv.created'), t('csv.status'), t('csv.priority'), t('csv.category'), t('csv.direction'),
    t('csv.subject'), t('csv.anonymous'), t('csv.name'), t('csv.email'), t('csv.phone'), t('csv.faculty'), t('csv.level'),
    t('csv.studentId'), t('csv.description'), t('csv.replies'), t('csv.due')
  ];
  const rows = (appeals || []).map((a) => {
    const category = CATEGORIES.find((c) => c.id === a.category)?.label || a.category || '';
    const status = STATUSES[a.status]?.label || a.status || '';
    const replies = (a.history || []).filter((h) => h.type === 'reply').length;
    return [
      a.code, a.created_at, status, a.priority || 'normal', category, a.direction || '',
      a.subject, a.anonymous ? t('common.yes') : t('common.no'), a.anonymous ? '' : (a.full_name || ''),
      a.anonymous ? '' : (a.email || ''), a.anonymous ? '' : (a.phone || ''),
      a.faculty || '', a.study_level || '', a.student_id || '', a.description || '', replies, a.due_date || ''
    ];
  });
  const lines = [headers, ...rows].map((row) => row.map((c) => csvCell(c, delimiter)).join(delimiter));
  return `\uFEFF${lines.join('\r\n')}`;
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    count += 1;
    from = idx + needle.length;
    if (count >= 12) break;
  }
  return count;
}

export function searchKnowledge(query, items, limit = 4) {
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const results = [];

  for (const item of items || []) {
    const title = normalizeText(item.title || '');
    const tags = (item.tags || []).map((tag) => normalizeText(tag));
    const body = normalizeText([item.content || '', ...(item.keywords || [])].join(' '));
    let score = 0;
    let matched = 0;

    for (const token of tokens) {
      let hit = false;
      if (title.includes(token)) { score += 4; hit = true; }
      if (tags.some((tag) => tag === token || tag.includes(token))) { score += 3; hit = true; }
      const occ = countOccurrences(body, token);
      if (occ > 0) { score += 1 + Math.min(occ - 1, 3) * 0.25; hit = true; }
      if (hit) matched += 1;
    }

    if (matched > 0) {
      score += (matched / tokens.length) * 2;
      results.push({ item, score: Math.round(score * 100) / 100 });
    }
  }

  results.sort((a, b) => b.score - a.score || String(a.item.id).localeCompare(String(b.item.id)));
  return results.slice(0, limit);
}

export function debounce(fn, wait = 250) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function safeJsonParse(text, fallback = null) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${randomString(6, 'abcdefghijklmnopqrstuvwxyz0123456789')}`;
}

export function normalizeUrl(value) {
  let url = String(value || '').trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/\/+$/, '');
}

export { DAY_MS };
