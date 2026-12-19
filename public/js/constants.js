/**
 * BDU Müraciət Sistemi — domen sabitləri (çoxdilli)
 * ------------------------------------------------------------------
 * Bütün göstərilən mətnlər i18n lüğətlərindən (`i18n/*.js`) götürülür.
 * Müraciət JSON-unda saxlanan "kanonik" dəyərlər (kateqoriya id-si,
 * fakültə adı (az), yönləndirmə adı (az), prioritet/status açarı)
 * dil dəyişsə də dəyişmir — yalnız göstərmə zamanı tərcümə olunur.
 */
import { t } from './i18n/index.js';

/* ------------------------------------------------------------------ */
/* Fakültələr                                                          */
/* ------------------------------------------------------------------ */

/** BDU-nun 16 fakültəsi (kanonik Azərbaycanca adlar — saxlanan dəyər) */
export const FACULTIES = [
  'Mexanika-riyaziyyat fakültəsi',
  'Tətbiqi riyaziyyat və kibernetika fakültəsi',
  'Biologiya fakültəsi',
  'Fizika fakültəsi',
  'Kimya fakültəsi',
  'Coğrafiya fakültəsi',
  'Geologiya fakültəsi',
  'Ekologiya və torpaqşünaslıq fakültəsi',
  'Tarix fakültəsi',
  'Filologiya fakültəsi',
  'Beynəlxalq münasibətlər və iqtisadiyyat fakültəsi',
  'Hüquq fakültəsi',
  'Jurnalistika fakültəsi',
  'Şərqşünaslıq fakültəsi',
  'Sosial elmlər və psixologiya fakültəsi',
  'İnformasiya və sənəd menecmenti fakültəsi'
];

/** Müraciət formasında seçilə bilən fakültə / bölmə variantları (kanonik) */
export const FACULTY_OPTIONS = [
  ...FACULTIES,
  'SABAH Mərkəzi',
  'Digər / aid deyil'
];

/** fakültə (kanonik ad) → i18n açarı */
const FACULTY_KEY_BY_NAME = {};
FACULTIES.forEach((name, i) => { FACULTY_KEY_BY_NAME[name] = `fac.${i}`; });
FACULTY_KEY_BY_NAME['SABAH Mərkəzi'] = 'fac.16';
FACULTY_KEY_BY_NAME['Digər / aid deyil'] = 'fac.17';

/** Fakültə adını cari dildə qaytarır (naməlum ad olduğu kimi qalır). */
export function localizeFaculty(name) {
  const key = FACULTY_KEY_BY_NAME[name];
  return key ? t(key) : String(name ?? '');
}

/* ------------------------------------------------------------------ */
/* Struktur bölmələr                                                   */
/* ------------------------------------------------------------------ */

/**
 * BDU-nun struktur bölmələri (kanonik Azərbaycanca adlar).
 * 0–15 — əsas bölmələr, 16–18 — əlavə yönləndirmə hədəfləri,
 * 19 — maliyyə məsələləri üzrə bölmə.
 */
export const AZ_UNITS = [
  'Tədrisin təşkili və idarə olunması Mərkəzi',
  'Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi',
  'Tədqiqat, İnkişaf və İnnovasiyalar üzrə Mükəmməllik Akademiyası',
  'İnformasiya Texnologiyaları Mərkəzi',
  'Beynəlxalq əlaqələr şöbəsi',
  'Xarici tələbələrlə iş şöbəsi',
  'Sənədlər və müraciətlərlə iş şöbəsi',
  'İnsan resursları şöbəsi',
  'Keyfiyyət Təminatı Mərkəzi',
  'Karyera və məzunlarla iş Mərkəzi',
  'İctimaiyyətlə əlaqələr və informasiya şöbəsi',
  'Humanitar məsələlər və gənclər siyasəti şöbəsi',
  'Psixoloji yardım Sektoru',
  'Mədəniyyət-yaradıcılıq Mərkəzi',
  'İdman-sağlamlıq Mərkəzi',
  'BDU-nun Nəşr Evi',
  'Elmi Kitabxana',
  'Tələbə Gənclər Təşkilatı',
  'BDU Rəhbərliyi',
  'Maliyyə və mühasibatlıq şöbəsi'
];

const UNIT_KINDS = [
  'Mərkəz', 'Mərkəz', 'Akademiya', 'Mərkəz', 'Şöbə', 'Şöbə', 'Şöbə', 'Şöbə',
  'Mərkəz', 'Mərkəz', 'Şöbə', 'Şöbə', 'Sektor', 'Mərkəz', 'Mərkəz', 'Nəşriyyat',
  'Kitabxana', 'Təşkilat', 'Rəhbərlik', 'Şöbə'
];

const UNIT_KEY_BY_NAME = {};
AZ_UNITS.forEach((name, i) => { UNIT_KEY_BY_NAME[name] = `unit.${i}`; });

/** BDU-nun struktur bölmələri (cari dildə ad ilə) */
export const UNITS = AZ_UNITS.map((azName, i) => ({
  key: `unit.${i}`,
  kind: UNIT_KINDS[i] || '',
  canonical: azName,
  get name() { return t(`unit.${i}`); }
}));

/** Yönləndirmə üçün əlavə xidməti vahidlər (kanonik) */
export const EXTRA_DIRECTIONS = [];

/** Bütün mümkün yönləndirmə hədəfləri (kanonik Azərbaycanca adlar) */
export const DIRECTIONS = [...AZ_UNITS];

/** Bölmə adını cari dildə qaytarır (naməlum ad olduğu kimi qalır). */
export function localizeUnit(name) {
  const key = UNIT_KEY_BY_NAME[name];
  return key ? t(key) : String(name ?? '');
}

/* ------------------------------------------------------------------ */
/* Kateqoriya qrupları                                                 */
/* ------------------------------------------------------------------ */

const GROUP_DEFS = [
  { id: 'tehsil', icon: 'fa-graduation-cap' },
  { id: 'sened', icon: 'fa-file-lines' },
  { id: 'telebe', icon: 'fa-people-group' },
  { id: 'resurs', icon: 'fa-laptop-code' },
  { id: 'maliyye', icon: 'fa-coins' },
  { id: 'rey', icon: 'fa-comment-dots' }
];

/**
 * Müraciət kateqoriyalarının qrupları (6 qrup, 23 kateqoriya).
 */
export const CATEGORY_GROUPS = GROUP_DEFS.map((g) => ({
  id: g.id,
  icon: g.icon,
  get label() { return t(`group.${g.id}`); },
  get hint() { return t(`group.${g.id}.hint`); }
}));

/* ------------------------------------------------------------------ */
/* Kateqoriyalar                                                       */
/* ------------------------------------------------------------------ */

const CATEGORY_DEFS = [
  /* —— Təhsil və elm —— */
  { id: 'tedris', group: 'tehsil', unit: 'Tədrisin təşkili və idarə olunması Mərkəzi' },
  { id: 'imtahan', group: 'tehsil', unit: 'Tədrisin təşkili və idarə olunması Mərkəzi' },
  { id: 'ders-cedveli', group: 'tehsil', unit: 'Tədrisin təşkili və idarə olunması Mərkəzi' },
  { id: 'elm', group: 'tehsil', unit: 'Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi' },
  { id: 'beynelxalq', group: 'tehsil', unit: 'Beynəlxalq əlaqələr şöbəsi' },
  { id: 'xarici-telebe', group: 'tehsil', unit: 'Xarici tələbələrlə iş şöbəsi' },
  { id: 'keyfiyyet', group: 'tehsil', unit: 'Keyfiyyət Təminatı Mərkəzi' },

  /* —— Sənəd və karyera —— */
  { id: 'sened', group: 'sened', unit: 'Sənədlər və müraciətlərlə iş şöbəsi' },
  { id: 'akademik-senedler', group: 'sened', unit: 'Sənədlər və müraciətlərlə iş şöbəsi' },
  { id: 'hr', group: 'sened', unit: 'İnsan resursları şöbəsi' },
  { id: 'karyera', group: 'sened', unit: 'Karyera və məzunlarla iş Mərkəzi' },

  /* —— Tələbə həyatı —— */
  { id: 'telebe-heyati', group: 'telebe', unit: 'Humanitar məsələlər və gənclər siyasəti şöbəsi' },
  { id: 'medeniyyet', group: 'telebe', unit: 'Mədəniyyət-yaradıcılıq Mərkəzi' },
  { id: 'idman', group: 'telebe', unit: 'İdman-sağlamlıq Mərkəzi' },
  { id: 'psixoloji', group: 'telebe', unit: 'Psixoloji yardım Sektoru' },

  /* —— Resurs və texnologiya —— */
  { id: 'kitabxana', group: 'resurs', unit: 'Elmi Kitabxana' },
  { id: 'it', group: 'resurs', unit: 'İnformasiya Texnologiyaları Mərkəzi' },
  { id: 'nesriyyat', group: 'resurs', unit: 'BDU-nun Nəşr Evi' },

  /* —— Maliyyə və dəstək —— */
  { id: 'tehsil-haqqi', group: 'maliyye', unit: 'Maliyyə və mühasibatlıq şöbəsi' },
  { id: 'teqaqud', group: 'maliyye', unit: 'Humanitar məsələlər və gənclər siyasəti şöbəsi' },

  /* —— Rəy və müraciətlər —— */
  { id: 'teklif', group: 'rey', unit: 'İctimaiyyətlə əlaqələr və informasiya şöbəsi' },
  { id: 'sikayet', group: 'rey', unit: 'Sənədlər və müraciətlərlə iş şöbəsi' },
  { id: 'diger', group: 'rey', unit: 'BDU Rəhbərliyi' }
];

/** Anonimlik tövsiyə olunan kateqoriyalar (həssas mövzular) */
export const ANON_RECOMMENDED_CATEGORIES = ['sikayet', 'psixoloji'];

/**
 * Bu kateqoriyalarda anonim müraciət qəbul olunmur — müraciət adlı olmalı,
 * ad və əlaqə məlumatları göstərilməlidir (sənəd, maliyyə, imtahan, kadr).
 */
export const NAMED_REQUIRED_CATEGORIES = [
  'sened', 'akademik-senedler', 'tehsil-haqqi', 'hr', 'imtahan'
];

/**
 * Müraciət kateqoriyaları və hər kateqoriyanın yönləndirildiyi struktur bölmə.
 * `label`, `hint`, `unit` — cari dildə; `unitCanonical` — saxlanan kanonik ad.
 */
export const CATEGORIES = CATEGORY_DEFS.map((def) => ({
  id: def.id,
  group: def.group,
  unitCanonical: def.unit,
  get label() { return t(`cat.${def.id}`); },
  get hint() { return t(`cat.${def.id}.hint`); },
  get unit() { return localizeUnit(def.unit); }
}));

/** Kateqoriya qrupunu qaytarır */
export function getCategoryGroup(groupId) {
  return CATEGORY_GROUPS.find((g) => g.id === groupId) || CATEGORY_GROUPS[CATEGORY_GROUPS.length - 1];
}

/** Qrup üzrə kateqoriyalar */
export function getCategoriesByGroup(groupId) {
  return CATEGORIES.filter((c) => c.group === groupId);
}

/** Kateqoriya id-si üzrə yönləndiriləcək bölmənin kanonik adı */
export function categoryUnitCanonical(categoryId) {
  return CATEGORY_DEFS.find((c) => c.id === categoryId)?.unit || '';
}

/* ------------------------------------------------------------------ */
/* Təhsil səviyyələri                                                  */
/* ------------------------------------------------------------------ */

export const STUDY_LEVELS = [
  { id: 'bakalavr-1', get label() { return t('level.bakalavr-1'); } },
  { id: 'bakalavr-2', get label() { return t('level.bakalavr-2'); } },
  { id: 'bakalavr-3', get label() { return t('level.bakalavr-3'); } },
  { id: 'bakalavr-4', get label() { return t('level.bakalavr-4'); } },
  { id: 'magistr', get label() { return t('level.magistr'); } },
  { id: 'doktorant', get label() { return t('level.doktorant'); } },
  { id: 'emekdas', get label() { return t('level.emekdas'); } },
  { id: 'diger', get label() { return t('level.diger'); } }
];

export function getLevelLabel(id) {
  const found = STUDY_LEVELS.find((s) => s.id === id);
  return found ? found.label : String(id || '');
}

/* ------------------------------------------------------------------ */
/* Prioritetlər                                                        */
/* ------------------------------------------------------------------ */

export const PRIORITIES = [
  { id: 'normal', get label() { return t('priority.normal'); }, get hint() { return t('priority.normal.desc'); } },
  { id: 'high', get label() { return t('priority.high'); }, get hint() { return t('priority.high.desc'); } },
  { id: 'critical', get label() { return t('priority.critical'); }, get hint() { return t('priority.critical.desc'); } }
];

export const PRIORITY_ORDER = ['normal', 'high', 'critical'];

export function getPriorityLabel(id) {
  const key = `priority.${id || 'normal'}`;
  const label = t(key);
  return label === key ? t('priority.normal') : label;
}

/* ------------------------------------------------------------------ */
/* Statuslar                                                           */
/* ------------------------------------------------------------------ */

export const STATUSES = {
  new: {
    cls: 'status-new',
    get label() { return t('status.new'); },
    get desc() { return t('status.new.desc'); }
  },
  in_review: {
    cls: 'status-review',
    get label() { return t('status.in_review'); },
    get desc() { return t('status.in_review.desc'); }
  },
  forwarded: {
    cls: 'status-forwarded',
    get label() { return t('status.forwarded'); },
    get desc() { return t('status.forwarded.desc'); }
  },
  resolved: {
    cls: 'status-resolved',
    get label() { return t('status.resolved'); },
    get desc() { return t('status.resolved.desc'); }
  },
  rejected: {
    cls: 'status-rejected',
    get label() { return t('status.rejected'); },
    get desc() { return t('status.rejected.desc'); }
  }
};

export const STATUS_ORDER = ['new', 'in_review', 'forwarded', 'resolved', 'rejected'];

export function getStatusLabel(status) {
  const key = `status.${status || 'new'}`;
  const label = t(key);
  return label === key ? t('status.new') : label;
}

/* ------------------------------------------------------------------ */
/* Proses mərhələləri                                                  */
/* ------------------------------------------------------------------ */

export const PROCESS_STAGES = [
  {
    status: 'new',
    step: '1',
    get title() { return t('process.s1.title'); },
    get detail() { return t('process.s1.detail'); }
  },
  {
    status: 'in_review',
    step: '2',
    get title() { return t('process.s2.title'); },
    get detail() { return t('process.s2.detail'); }
  },
  {
    status: 'forwarded',
    step: '3',
    get title() { return t('process.s3.title'); },
    get detail() { return t('process.s3.detail'); }
  },
  {
    status: 'resolved',
    step: '4',
    get title() { return t('process.s4.title'); },
    get detail() { return t('process.s4.detail'); }
  }
];

/* ------------------------------------------------------------------ */
/* Tarixçə qeyd növləri                                                */
/* ------------------------------------------------------------------ */

const HISTORY_KEYS = ['created', 'status', 'routed', 'reply', 'note', 'user_message', 'deadline'];

export const HISTORY_TYPE_LABELS = {};
for (const key of HISTORY_KEYS) {
  Object.defineProperty(HISTORY_TYPE_LABELS, key, {
    enumerable: true,
    get() { return t(`history.${key}`); }
  });
}

export function getHistoryTypeLabel(type) {
  const key = `history.${type || 'note'}`;
  const label = t(key);
  return label === key ? t('history.note') : label;
}

/* ------------------------------------------------------------------ */
/* Köməkçilər                                                          */
/* ------------------------------------------------------------------ */

/** Anonimlik bu kateqoriya üçün tövsiyə olunurmu? */
export function isAnonRecommended(categoryId) {
  return ANON_RECOMMENDED_CATEGORIES.includes(categoryId);
}

/** Bu kateqoriyada anonim müraciət mümkündürmü? */
export function isAnonAllowed(categoryId) {
  if (!categoryId) return true;
  return !NAMED_REQUIRED_CATEGORIES.includes(categoryId);
}
