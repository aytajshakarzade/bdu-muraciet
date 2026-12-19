/**
 * BDU Məlumat Bazası (mənbəli cavab sistemi üçün)
 * ------------------------------------------------------------------
 * Bütün məlumatlar Bakı Dövlət Universitetinin rəsmi mənbələrindən
 * (bsu.edu.az, elibrary.bsu.edu.az, president.az) götürülmüşdür.
 * Hər qeydin "source" sahəsi mənbəni, "url" sahəsi isə linki göstərir.
 *
 * Yeni məlumat əlavə etmək üçün aşağıdakı massivə yeni obyekt yazın.
 */
export const KNOWLEDGE_CATEGORIES = {
  general: { label: 'Ümumi məlumat', icon: 'fa-university' },
  faculties: { label: 'Fakültələr', icon: 'fa-building-columns' },
  institutes: { label: 'İnstitutlar', icon: 'fa-flask' },
  units: { label: 'Struktur bölmələr', icon: 'fa-sitemap' },
  students: { label: 'Tələbə həyatı', icon: 'fa-users' },
  library: { label: 'Elmi Kitabxana', icon: 'fa-book' },
  media: { label: 'Media və nəşrlər', icon: 'fa-newspaper' },
  appeals: { label: 'Müraciət sistemi', icon: 'fa-paper-plane' },
  contacts: { label: 'Əlaqə', icon: 'fa-phone' }
};

export const KNOWLEDGE_BASE = [
  /* ----------------------------- ÜMUMİ ----------------------------- */
  {
    id: 'general-overview',
    category: 'general',
    title: 'Bakı Dövlət Universiteti haqqında ümumi məlumat',
    tags: ['bdu', 'universitet', 'ümumi', 'tarix', 'quruluş'],
    keywords: ['baku state university', 'bdu nə vaxt yaradılıb', 'neçə fakültə', 'neçə kafedra', 'tələbə sayı'],
    content:
      'Bakı Dövlət Universiteti (BDU) Azərbaycanın ilk ali təhsil müəssisəsidir. Universitet 1 sentyabr 1919-cu ildə Azərbaycan Xalq Cümhuriyyəti Parlamenti tərəfindən təsis edilmişdir. ' +
      'BDU Azərbaycan Respublikası Elm və Təhsil Nazirliyinin tabeliyində olan dövlət universitetidir. ' +
      'Universitetdə 16 fakültə, 3 elmi-tədqiqat institutu və 120-yə yaxın kafedra fəaliyyət göstərir; tələbə kontingenti 25 000 nəfərə yaxındır. ' +
      'BDU tərkibində SABAH Mərkəzi, Elmi Kitabxana, mərkəzlər və şöbələr, həmçinin "BDU TV" tədris tele-radio studiyası fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'general-rector',
    category: 'general',
    title: 'BDU-nun rektoru',
    tags: ['rektor', 'rəhbərlik', 'abbaszadə'],
    keywords: ['bdu rektoru kimdir', 'rektoru kim', 'abbaszadə', 'yeni rektor'],
    content:
      'Azərbaycan Respublikası Prezidentinin 2026-cı il 19 noyabr tarixli Sərəncamı ilə Məleykə Mehdi qızı Abbaszadə Bakı Dövlət Universitetinin rektoru təyin edilmişdir. ' +
      'BDU-nun rəhbərliyi vəzifələri: Rektor, prorektorlar, Elmi Şura, dekanlar, Elmi-Metodiki Şura və Həmkarlar İttifaqı Komitəsi.',
    source: 'Azərbaycan Respublikasının Prezidenti — president.az',
    url: 'https://president.az'
  },
  {
    id: 'general-leadership',
    category: 'general',
    title: 'Universitetin idarəetmə orqanları',
    tags: ['rəhbərlik', 'şura', 'dekan', 'prorektor', 'elmi şura'],
    keywords: ['elmi şura', 'prorektor', 'dekanlar', 'elmi-metodiki şura', 'həmkarlar ittifaqı'],
    content:
      'BDU-nun idarəetmə və yönləndirmə strukturlarına aşağıdakılar daxildir: Rektor, Prorektorlar, Elmi Şura, Dekanlar, Elmi-Metodiki Şura və Həmkarlar İttifaqı Komitəsi. ' +
      'Universitetin 16 fakültəsinin hər birinə dekan rəhbərlik edir, fakültələrdə kafedralar fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },

  /* --------------------------- FAKÜLTƏLƏR --------------------------- */
  {
    id: 'faculty-mechanics-math',
    category: 'faculties',
    title: 'Mexanika-riyaziyyat fakültəsi',
    tags: ['fakültə', 'riyaziyyat', 'mexanika'],
    keywords: ['mexanika', 'riyaziyyat fakültəsi'],
    content: 'BDU-nun Mexanika-riyaziyyat fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-applied-math',
    category: 'faculties',
    title: 'Tətbiqi riyaziyyat və kibernetika fakültəsi',
    tags: ['fakültə', 'tətbiqi riyaziyyat', 'kibernetika', 'informatika'],
    keywords: ['kibernetika', 'tətbiqi riyaziyyat'],
    content: 'BDU-nun Tətbiqi riyaziyyat və kibernetika fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-biology',
    category: 'faculties',
    title: 'Biologiya fakültəsi',
    tags: ['fakültə', 'biologiya'],
    keywords: ['biologiya fakültəsi'],
    content: 'BDU-nun Biologiya fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-physics',
    category: 'faculties',
    title: 'Fizika fakültəsi',
    tags: ['fakültə', 'fizika'],
    keywords: ['fizika fakültəsi'],
    content: 'BDU-nun Fizika fakültəsi universitetin 16 fakültəsindən biridir. Fakültə nəzdində Fizika problemləri Elmi-Tədqiqat İnstitutu fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-chemistry',
    category: 'faculties',
    title: 'Kimya fakültəsi',
    tags: ['fakültə', 'kimya'],
    keywords: ['kimya fakültəsi'],
    content: 'BDU-nun Kimya fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-geography',
    category: 'faculties',
    title: 'Coğrafiya fakültəsi',
    tags: ['fakültə', 'coğrafiya'],
    keywords: ['coğrafiya fakültəsi'],
    content: 'BDU-nun Coğrafiya fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-geology',
    category: 'faculties',
    title: 'Geologiya fakültəsi',
    tags: ['fakültə', 'geologiya'],
    keywords: ['geologiya fakültəsi'],
    content: 'BDU-nun Geologiya fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-ecology',
    category: 'faculties',
    title: 'Ekologiya və torpaqşünaslıq fakültəsi',
    tags: ['fakültə', 'ekologiya', 'torpaqşünaslıq'],
    keywords: ['ekologiya', 'torpaqşünaslıq'],
    content: 'BDU-nun Ekologiya və torpaqşünaslıq fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-history',
    category: 'faculties',
    title: 'Tarix fakültəsi',
    tags: ['fakültə', 'tarix'],
    keywords: ['tarix fakültəsi'],
    content: 'BDU-nun Tarix fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-philology',
    category: 'faculties',
    title: 'Filologiya fakültəsi',
    tags: ['fakültə', 'filologiya', 'dil', 'ədəbiyyat'],
    keywords: ['filologiya fakültəsi'],
    content: 'BDU-nun Filologiya fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-international',
    category: 'faculties',
    title: 'Beynəlxalq münasibətlər və iqtisadiyyat fakültəsi',
    tags: ['fakültə', 'beynəlxalq münasibətlər', 'iqtisadiyyat'],
    keywords: ['beynəlxalq münasibətlər', 'iqtisadiyyat fakültəsi'],
    content: 'BDU-nun Beynəlxalq münasibətlər və iqtisadiyyat fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-law',
    category: 'faculties',
    title: 'Hüquq fakültəsi',
    tags: ['fakültə', 'hüquq'],
    keywords: ['hüquq fakültəsi'],
    content: 'BDU-nun Hüquq fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-journalism',
    category: 'faculties',
    title: 'Jurnalistika fakültəsi',
    tags: ['fakültə', 'jurnalistika', 'bdu tv'],
    keywords: ['jurnalistika fakültəsi', 'bdu tv', 'tele-radio studiya'],
    content:
      'BDU-nun Jurnalistika fakültəsi universitetin 16 fakültəsindən biridir. Fakültə nəzdində BDU TV tədris tele-radio studiyası fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-oriental',
    category: 'faculties',
    title: 'Şərqşünaslıq fakültəsi',
    tags: ['fakültə', 'şərqşünaslıq'],
    keywords: ['şərqşünaslıq fakültəsi'],
    content: 'BDU-nun Şərqşünaslıq fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-social',
    category: 'faculties',
    title: 'Sosial elmlər və psixologiya fakültəsi',
    tags: ['fakültə', 'sosial elmlər', 'psixologiya'],
    keywords: ['sosial elmlər', 'psixologiya fakültəsi'],
    content: 'BDU-nun Sosial elmlər və psixologiya fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-info-doc',
    category: 'faculties',
    title: 'İnformasiya və sənəd menecmenti fakültəsi',
    tags: ['fakültə', 'informasiya', 'sənəd menecmenti'],
    keywords: ['informasiya və sənəd menecmenti'],
    content: 'BDU-nun İnformasiya və sənəd menecmenti fakültəsi universitetin 16 fakültəsindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'faculty-list',
    category: 'faculties',
    title: 'BDU-nun bütün fakültələrinin siyahısı',
    tags: ['fakültələr', 'siyahı', 'hansı fakültələr'],
    keywords: ['neçə fakültə', 'fakültələrin siyahısı', 'bütün fakültələr'],
    content:
      'BDU-da 16 fakültə fəaliyyət göstərir: Mexanika-riyaziyyat; Tətbiqi riyaziyyat və kibernetika; Biologiya; Fizika; Kimya; Coğrafiya; Geologiya; ' +
      'Ekologiya və torpaqşünaslıq; Tarix; Filologiya; Beynəlxalq münasibətlər və iqtisadiyyat; Hüquq; Jurnalistika; Şərqşünaslıq; ' +
      'Sosial elmlər və psixologiya; İnformasiya və sənəd menecmenti. Bundan əlavə SABAH Mərkəzi fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'sabah-center',
    category: 'faculties',
    title: 'SABAH Mərkəzi',
    tags: ['sabah', 'mərkəz', 'təhsil'],
    keywords: ['sabah mərkəzi', 'sabah'],
    content: 'BDU-da SABAH Mərkəzi fəaliyyət göstərir. SABAH layihəsi çərçivəsində təhsil alan tələbələr üçün ayrıca tədris proqramı tətbiq edilir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },

  /* --------------------------- İNSTİTUTLAR -------------------------- */
  {
    id: 'institute-physics',
    category: 'institutes',
    title: 'Fizika problemləri Elmi-Tədqiqat İnstitutu',
    tags: ['institut', 'fizika', 'elmi-tədqiqat'],
    keywords: ['fizika problemləri institutu'],
    content: 'BDU-nun tərkibində Fizika problemləri Elmi-Tədqiqat İnstitutu fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'institute-applied-math',
    category: 'institutes',
    title: 'Tətbiqi riyaziyyat Elmi-Tədqiqat İnstitutu',
    tags: ['institut', 'tətbiqi riyaziyyat', 'elmi-tədqiqat'],
    keywords: ['tətbiqi riyaziyyat institutu'],
    content: 'BDU-nun tərkibində Tətbiqi riyaziyyat Elmi-Tədqiqat İnstitutu fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'institute-confucius',
    category: 'institutes',
    title: 'Konfutsi İnstitutu',
    tags: ['institut', 'konfutsi', 'çin', 'dil'],
    keywords: ['konfutsi institutu', 'çin dili'],
    content: 'BDU-nun tərkibində Konfutsi İnstitutu fəaliyyət göstərir. İnstitut Çin dili və mədəniyyətinin öyrənilməsi sahəsində fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },

  /* ------------------------ STRUKTUR BÖLMƏLƏR ---------------------- */
  {
    id: 'units-list',
    category: 'units',
    title: 'BDU-nun mərkəz, şöbə və sektorları',
    tags: ['struktur', 'bölmələr', 'mərkəz', 'şöbə', 'sektor'],
    keywords: ['şöbələr', 'mərkəzlər', 'struktur bölmələr', 'hansı şöbə'],
    content:
      'BDU-da aşağıdakı struktur bölmələr fəaliyyət göstərir: Tədrisin təşkili və idarə olunması Mərkəzi; Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi; ' +
      'Tədqiqat, İnkişaf və İnnovasiyalar üzrə Mükəmməllik Akademiyası; İnformasiya Texnologiyaları Mərkəzi; Beynəlxalq əlaqələr şöbəsi; ' +
      'Xarici tələbələrlə iş şöbəsi; Sənədlər və müraciətlərlə iş şöbəsi; İnsan resursları şöbəsi; Keyfiyyət Təminatı Mərkəzi; ' +
      'Karyera və məzunlarla iş Mərkəzi; İctimaiyyətlə əlaqələr və informasiya şöbəsi; Humanitar məsələlər və gənclər siyasəti şöbəsi; ' +
      'Psixoloji yardım Sektoru; Mədəniyyət-yaradıcılıq Mərkəzi; İdman-sağlamlıq Mərkəzi və BDU-nun Nəşr Evi.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-teaching-center',
    category: 'units',
    title: 'Tədrisin təşkili və idarə olunması Mərkəzi',
    tags: ['tədris', 'mərkəz', 'cədvəl', 'imtahan'],
    keywords: ['tədris mərkəzi', 'dərs cədvəli', 'imtahan cədvəli'],
    content:
      'Tədrisin təşkili və idarə olunması Mərkəzi tədris prosesinin, dərs cədvəllərinin, imtahanların təşkili və idarə olunması ilə məşğul olan struktur bölmədir. ' +
      'Təhsil və tədris məsələləri üzrə müraciətlər bu bölməyə yönləndirilir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-research-center',
    category: 'units',
    title: 'Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi',
    tags: ['elm', 'tədqiqat', 'innovasiya'],
    keywords: ['elmi fəaliyyət mərkəzi', 'elmi işlər', 'konfrans', 'qrant'],
    content:
      'Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi elmi-tədqiqat fəaliyyətinin təşkili, elmi tədbirlərin, konfransların və innovasiya layihələrinin koordinasiyası ilə məşğuldur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-excellence-academy',
    category: 'units',
    title: 'Tədqiqat, İnkişaf və İnnovasiyalar üzrə Mükəmməllik Akademiyası',
    tags: ['akademiya', 'tədqiqat', 'inkişaf', 'innovasiya'],
    keywords: ['mükəmməllik akademiyası'],
    content: 'Tədqiqat, İnkişaf və İnnovasiyalar üzrə Mükəmməllik Akademiyası BDU-nun struktur bölmələrindən biridir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-it-center',
    category: 'units',
    title: 'İnformasiya Texnologiyaları Mərkəzi',
    tags: ['it', 'texnologiya', 'portal', 'şəbəkə'],
    keywords: ['it mərkəzi', 'informasiya texnologiyaları', 'portal problemi', 'internet'],
    content:
      'İnformasiya Texnologiyaları Mərkəzi universitetin informasiya texnologiyaları infrastrukturu, elektron xidmətlər, şəbəkə və texniki avadanlıq məsələləri ilə məşğul olur. ' +
      'Texniki problemlərlə bağlı müraciətlər bu mərkəzə yönləndirilir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-international',
    category: 'units',
    title: 'Beynəlxalq əlaqələr şöbəsi',
    tags: ['beynəlxalq', 'əlaqələr', 'mübadilə', 'erasmus'],
    keywords: ['beynəlxalq əlaqələr şöbəsi', 'xarici universitet', 'mübadilə proqramı'],
    content:
      'Beynəlxalq əlaqələr şöbəsi universitetin xarici universitetlər və beynəlxalq təşkilatlarla əməkdaşlığı, beynəlxalq layihələr və mübadilə proqramları ilə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-foreign-students',
    category: 'units',
    title: 'Xarici tələbələrlə iş şöbəsi',
    tags: ['xarici tələbə', 'beynəlxalq', 'qəbul'],
    keywords: ['xarici tələbələrlə iş şöbəsi', 'xarici tələbə qəbulu'],
    content:
      'Xarici tələbələrlə iş şöbəsi xarici ölkə vətəndaşlarının BDU-da təhsili, qəbulu, qeydiyyatı və onlarla bağlı digər məsələlərlə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-documents',
    category: 'units',
    title: 'Sənədlər və müraciətlərlə iş şöbəsi',
    tags: ['sənəd', 'müraciət', 'arayış', 'buraxılış'],
    keywords: ['sənədlərlə iş', 'müraciətlərlə iş', 'arayış almaq', 'sənəd', 'diplom'],
    content:
      'Sənədlər və müraciətlərlə iş şöbəsi tələbə və əməkdaşların rəsmi sənədləri, arayışları və müraciətlərinin qeydiyyatı, rəsmiləşdirilməsi ilə məşğul olur. ' +
      'Sənəd və arayışlarla bağlı müraciətlər, həmçinin şikayətlər bu şöbəyə yönləndirilir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-hr',
    category: 'units',
    title: 'İnsan resursları şöbəsi',
    tags: ['kadr', 'insan resursları', 'işə qəbul', 'əmək'],
    keywords: ['insan resursları şöbəsi', 'kadrlar şöbəsi', 'işə qəbul', 'əmək müqaviləsi'],
    content:
      'İnsan resursları şöbəsi işə qəbul, əmək münasibətləri, kadr uçotu və əməkdaşların məzuniyyəti ilə bağlı məsələlərlə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-quality',
    category: 'units',
    title: 'Keyfiyyət Təminatı Mərkəzi',
    tags: ['keyfiyyət', 'təminat', 'akkreditasiya'],
    keywords: ['keyfiyyət təminatı mərkəzi', 'akkreditasiya', 'təhsilin keyfiyyəti'],
    content:
      'Keyfiyyət Təminatı Mərkəzi universitetdə təhsilin keyfiyyətinin təminatı, qiymətləndirilməsi və akkreditasiya prosesləri ilə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-career',
    category: 'units',
    title: 'Karyera və məzunlarla iş Mərkəzi',
    tags: ['karyera', 'məzun', 'iş', 'təcrübə'],
    keywords: ['karyera mərkəzi', 'məzunlarla iş', 'iş elanı', 'təcrübə proqramı', 'məşğulluq'],
    content:
      'Karyera və məzunlarla iş Mərkəzi tələbələr üçün karyera xidmətləri, təcrübə proqramları, iş imkanları və məzunlarla əlaqələr üzrə fəaliyyət göstərir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-public-relations',
    category: 'units',
    title: 'İctimaiyyətlə əlaqələr və informasiya şöbəsi',
    tags: ['ictimaiyyətlə əlaqələr', 'informasiya', 'media', 'sayt'],
    keywords: ['ictimaiyyətlə əlaqələr şöbəsi', 'mətbuat', 'xəbər'],
    content:
      'İctimaiyyətlə əlaqələr və informasiya şöbəsi universitetin ictimaiyyətlə əlaqələri, media ilə işi və informasiya təminatı ilə məşğul olur. ' +
      'Təklif və rəylər üzrə müraciətlər bu şöbəyə yönləndirilir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-humanitarian',
    category: 'units',
    title: 'Humanitar məsələlər və gənclər siyasəti şöbəsi',
    tags: ['gənclər', 'humanitar', 'tələbə həyatı', 'sosial'],
    keywords: ['humanitar məsələlər', 'gənclər siyasəti', 'tələbə təşkilatları'],
    content:
      'Humanitar məsələlər və gənclər siyasəti şöbəsi tələbə həyatı, gənclər siyasəti, tələbə təşkilatları və sosial-humanitar məsələlərlə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-psychology',
    category: 'units',
    title: 'Psixoloji yardım Sektoru',
    tags: ['psixologiya', 'yardım', 'dəstək', 'məsləhət'],
    keywords: ['psixoloji yardım', 'psixoloq', 'psixoloji dəstək'],
    content:
      'Psixoloji yardım Sektoru tələbələrə və əməkdaşlara psixoloji dəstək və məsləhət xidmətləri göstərir. ' +
      'Psixoloji yardımla bağlı müraciətlər bu sektora yönləndirilir və məxfiliklə baxılır.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-culture',
    category: 'units',
    title: 'Mədəniyyət-yaradıcılıq Mərkəzi',
    tags: ['mədəniyyət', 'yaradıcılıq', 'tədbir', 'klub'],
    keywords: ['mədəniyyət-yaradıcılıq mərkəzi', 'mədəniyyət mərkəzi', 'yaradıcılıq'],
    content: 'Mədəniyyət-yaradıcılıq Mərkəzi universitetdə mədəni tədbirlər, yaradıcılıq layihələri və tələbələrin mədəni həyatının təşkili ilə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-sports',
    category: 'units',
    title: 'İdman-sağlamlıq Mərkəzi',
    tags: ['idman', 'sağlamlıq', 'yarış'],
    keywords: ['idman-sağlamlıq mərkəzi', 'idman bölməsi', 'idman yarışları'],
    content: 'İdman-sağlamlıq Mərkəzi tələbələr üçün idman bölmələri, yarışlar və sağlamlıq proqramları təşkil edir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'unit-publisher',
    category: 'units',
    title: 'BDU-nun Nəşr Evi',
    tags: ['nəşriyyat', 'çap', 'kitab', 'dərslik'],
    keywords: ['nəşr evi', 'nəşriyyat', 'kitab çapı', 'dərslik nəşri'],
    content: 'BDU-nun Nəşr Evi universitetin dərslik, dərs vəsaiti və digər nəşrlərinin hazırlanması və çapı ilə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },

  /* ------------------------- TƏLƏBƏ HƏYATI ------------------------- */
  {
    id: 'students-organizations',
    category: 'students',
    title: 'Tələbə təşkilatları',
    tags: ['tələbə', 'təşkilat', 'klub', 'gənclər'],
    keywords: ['tələbə təşkilatları', 'tələbə gənclər təşkilatı', 'tələbə elmi cəmiyyəti', 'könüllülər'],
    content:
      'BDU-da tələbə həyatı çərçivəsində aşağıdakı təşkilatlar fəaliyyət göstərir: Tələbə Gənclər Təşkilatı; Tələbə Həmkarlar İttifaqı Komitəsi; ' +
      'Tələbə Elmi Cəmiyyəti; Gənc Alimlər Şurası; BDU könüllüləri təşkilatı.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'students-leader',
    category: 'students',
    title: 'Tələbə Gənclər Təşkilatı',
    tags: ['tələbə', 'gənclər', 'təşkilat'],
    keywords: ['tələbə gənclər təşkilatı', 'tg təşkilatı'],
    content: 'Tələbə Gənclər Təşkilatı BDU-da tələbə gənclərinin təşəbbüslərini, layihələrini və tədbirlərini birləşdirən tələbə təşkilatıdır.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'students-science',
    category: 'students',
    title: 'Tələbə Elmi Cəmiyyəti',
    tags: ['tələbə', 'elm', 'cəmiyyət'],
    keywords: ['tələbə elmi cəmiyyəti', 'tələbə elmi'],
    content: 'Tələbə Elmi Cəmiyyəti tələbələrin elmi-tədqiqat fəaliyyətini, elmi şuraları və tələbə konfranslarını təşkil edir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'students-young-scientists',
    category: 'students',
    title: 'Gənc Alimlər Şurası',
    tags: ['gənc alim', 'şura', 'elmi'],
    keywords: ['gənc alimlər şurası'],
    content: 'Gənc Alimlər Şurası universitetin gənc tədqiqatçılarının elmi fəaliyyətinin təşkili və dəstəklənməsi ilə məşğul olur.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'students-volunteers',
    category: 'students',
    title: 'BDU könüllüləri təşkilatı',
    tags: ['könüllü', 'könüllülük', 'təşkilat'],
    keywords: ['bdu könüllüləri', 'könüllülük'],
    content: 'BDU könüllüləri təşkilatı universitetdə könüllülük hərəkatını təşkil edir və tələbələri sosial layihələrə cəlb edir.',
    source: 'BDU rəsmi saytı (bsu.edu.az)',
    url: 'https://bsu.edu.az'
  },

  /* -------------------------- ELMİ KİTABXANA ----------------------- */
  {
    id: 'library-overview',
    category: 'library',
    title: 'BDU Elmi Kitabxanası haqqında',
    tags: ['kitabxana', 'elmi kitabxana', 'kitab'],
    keywords: ['elmi kitabxana', 'kitabxana nə vaxt yaranıb', 'kitabxana tarixi', 'kitabxana fondu'],
    content:
      'Bakı Dövlət Universitetinin Elmi Kitabxanası universitetin təsis edildiyi tarixdə — 1919-cu ildə təşkil olunmuşdur. ' +
      'Kitabxana 1974-cü ildə Elmi Kitabxana statusu almış, 1971-ci ildə ona Azərbaycan ali və orta ixtisas təhsili müəssisələri kitabxanalarının respublika metodiki mərkəzi statusu verilmişdir. ' +
      'Elmi Kitabxana universitetin tədris, elmi-tədqiqat və tərbiyə prosesinin informasiya təminatını həyata keçirən əsas struktur bölmələrindən biridir.',
    source: 'BDU Elmi Kitabxanası — bsu.edu.az',
    url: 'https://bsu.edu.az/az/content/kitabxanalar_yeni'
  },
  {
    id: 'library-fund',
    category: 'library',
    title: 'Elmi Kitabxananın fondu',
    tags: ['kitabxana', 'fond', 'kitab sayı', 'nüsxə'],
    keywords: ['kitabxana fondu nə qədərdir', 'neçə kitab', 'kitab sayı', 'nüsxə', 'nadir kitablar'],
    content:
      'Elmi Kitabxananın fondunda 2 132 017 nüsxə ədəbiyyat saxlanılır: 1 438 973 nüsxə elmi fond, 693 044 nüsxə tədris fondu, 228 689 nüsxə dövri nəşrlər, ' +
      '114 785 nüsxə xüsusi növ ədəbiyyat. Kitabxanada Nadir kitablar və əlyazmalar, Şərq və Azərbaycanşünaslıq fondları mövcuddur. ' +
      'Elmi Kitabxana 20 mindən artıq oxucu kontingentinə xidmət göstərir.',
    source: 'BDU Elmi Kitabxanası — bsu.edu.az',
    url: 'https://bsu.edu.az/az/content/kitabxanalar_yeni'
  },
  {
    id: 'library-structure',
    category: 'library',
    title: 'Elmi Kitabxananın strukturu',
    tags: ['kitabxana', 'struktur', 'şöbə', 'sektor'],
    keywords: ['kitabxana şöbələri', 'kitabxana strukturu', 'elektron kitabxana şöbəsi'],
    content:
      '2020-ci il iyulun 13-dən Elmi Kitabxana 4 şöbə və 3 sektordan ibarət strukturda fəaliyyət göstərir: Kitabxana-informasiya resurslarının idarə edilməsi və xidmətin təşkili şöbəsi ' +
      '(İnformasiya resursları sektoru, İnformasiya xidməti sektoru), İnformasiyanın emalı və sənəd dövriyyəsinin təşkili şöbəsi (Analitik informasiya sektoru), ' +
      'Elektron kitabxana şöbəsi, Metodiki iş və əməkdaşlıq şöbəsi.',
    source: 'BDU Elmi Kitabxanası — bsu.edu.az',
    url: 'https://bsu.edu.az/az/content/kitabxanalar_yeni'
  },
  {
    id: 'library-electronic',
    category: 'library',
    title: 'Elektron kitabxana və elektron resurslar',
    tags: ['elektron kitabxana', 'e-kitab', 'ebsco', 'verilənlər bazası'],
    keywords: ['elektron kitabxana', 'e-kitab', 'ebsco', 'elektron resurs', 'onlayn kitabxana'],
    content:
      'BDU-nun Elektron kitabxanası (elibrary.bsu.edu.az) elektron kitablar, dərsliklər, elmi jurnallar, tam mətnli məlumat bazaları və elektron media resurslarını təqdim edir. ' +
      'Elmi Kitabxana EBSCO və EBSCO Discovery Service kimi beynəlxalq məlumat bazalarına çıxışı təmin edir, 50-yə yaxın ölkənin 2300-ə yaxın kitabxanası ilə əlaqələr saxlayır. ' +
      '2003-cü ildən Azərbaycan Kitabxana İnformasiya Konsorsiumunun (AzKİK) yaradılması prosesində iştirak edir.',
    source: 'BDU Elmi Kitabxanası — bsu.edu.az; elibrary.bsu.edu.az',
    url: 'https://elibrary.bsu.edu.az'
  },

  /* --------------------------- MEDIA / NƏŞR ------------------------ */
  {
    id: 'media-bdu-tv',
    category: 'media',
    title: 'BDU TV — Tədris tele-radio studiyası',
    tags: ['bdu tv', 'televiziya', 'radio', 'studia', 'jurnalistika'],
    keywords: ['bdu tv', 'tele-radio studiya', 'televiziya studiyası', 'radio studiyası', 'jurnalistika'],
    content:
      'BDU TV — Jurnalistika fakültəsinin nəzdində fəaliyyət göstərən Tədris tele-radio studiyasıdır. Studiya 1983-cü ildə televiziya verilişləri hazırlamaq məqsədilə fəaliyyətə başlamışdır. ' +
      '2000-ci ildə UNESCO-nun maliyyə dəstəyi ilə yenidən avadanlıqla təchiz edilmiş, 2006-cı ildə nəzdində radio bölməsi açılmış, ' +
      '2016-cı ildə TİKA-nın dəstəyi ilə yenidən təmir olunmuş, 2019-cu ildən fotostudiya fəaliyyətə başlamışdır. ' +
      'Studiyada «BDU XƏBƏR», «BSU TV NEWS», «БГУ Новости» adlı xəbər blokları hazırlanır və YouTube kanalında, sosial şəbəkələrdə yayımlanır.',
    source: 'BDU rəsmi saytı — BDU TV',
    url: 'https://bsu.edu.az'
  },
  {
    id: 'media-bdu-newspaper',
    category: 'media',
    title: '«Bakı Universiteti» qəzeti',
    tags: ['qəzet', 'mətbuat', 'nəşr', 'bakı universiteti qəzeti'],
    keywords: ['bakı universiteti qəzeti', 'qəzet', 'universitet qəzeti'],
    content:
      '«Bakı Universiteti» qəzeti BDU-nun mətbu orqanıdır. Qəzetin əsası 1929-cu ildə qoyulmuşdur, 1947-ci ildən müntəzəm nəşr olunur. ' +
      '1991-ci ildən «Bakı Universiteti» adı ilə dərc edilir. Qəzet ayda bir dəfə çıxır, 2019-cu ildən yeni tərtibatla rəngli çap olunur. ' +
      'Nəşrdə tədris prosesi, elmi fəaliyyət, tələbə həyatı və universitetin ictimai həyatı ilə bağlı materiallar dərc olunur.',
    source: 'BDU rəsmi saytı — «Bakı Universiteti» qəzeti',
    url: 'https://bsu.edu.az'
  },

  /* -------------------------- MÜRACİƏT SİSTEMİ --------------------- */
  {
    id: 'appeals-howto',
    category: 'appeals',
    title: 'Müraciəti necə göndərmək olar?',
    tags: ['müraciət', 'form', 'necə göndərmək', 'müraciət etmək'],
    keywords: ['müraciət necə göndərilir', 'müraciət etmək', 'form doldurmaq', 'müraciət formu'],
    content:
      '«Sorğu göndər» bölməsində 3 addımlıq formu doldurun: (1) kateqoriya, mövzu və məsələnin təsviri; (2) əlaqə məlumatları və ya «anonim» seçimi; (3) yoxlama və göndərmə. Formu göndərdikdən sonra sizə unikal müraciət kodu və məxfi giriş açarı verilir. ' +
      'Kodu və açarı təhlükəsiz saxlayın. İzləmə üçün hər ikisini daxil edin və ya müraciətin bağlı olduğu təsdiqlənmiş hesabla daxil olun.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },
  {
    id: 'appeals-anonymous',
    category: 'appeals',
    title: 'Anonim müraciət',
    tags: ['anonim', 'məxfilik', 'gizli'],
    keywords: ['anonim müraciət', 'məxfi', 'adi çəkilmədən', 'anonim'],
    content:
      '«Anonim» seçimini etsəniz, ad, soyad, e-poçt və telefon məlumatlarınız tələb olunmur və müraciətlə birlikdə saxlanılmır. Anonim müraciətə unikal kod və məxfi giriş açarı verilir, ' +
      'hər ikisini istifadə edərək statusu və bölmənin cavabını görmək mümkündür. Açıq məlumatlarda kimliyinizi yazmayın. ' +
      'Anonim müraciətlər də baxılma üçün qeydiyyata alınır və aidiyyəti struktur bölməyə yönləndirilir.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },
  {
    id: 'appeals-tracking',
    category: 'appeals',
    title: 'Müraciətin statusunu izləmək',
    tags: ['izləmə', 'status', 'kod', 'yoxlama'],
    keywords: ['statusu izləmək', 'müraciəti izləmək', 'kod', 'status nədir'],
    content:
      '«İzləmə» bölməsində müraciət kodunu və məxfi giriş açarını daxil edin. Sistem müraciətin cari statusunu, ' +
      'yönləndirildiyi bölməni, tarixçəni və bölmənin cavablarını göstərir. Açarı kənar şəxslərlə paylaşmayın. Adlı müraciətlər üçün bağlı və təsdiqlənmiş hesabla da giriş mümkündür.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },
  {
    id: 'appeals-statuses',
    category: 'appeals',
    title: 'Müraciət statusları nə deməkdir?',
    tags: ['status', 'yeni', 'baxılır', 'yönləndirildi', 'həll olundu', 'imtina'],
    keywords: ['statuslar', 'yeni status', 'baxılır nə deməkdir', 'yönləndirildi', 'həll olundu', 'imtina'],
    content:
      'Müraciətin statusları: «Yeni» — müraciət qeydə alınıb, baxılması gözlənilir; «Baxılır» — müraciət üzrə baxılma aparılır; ' +
      '«Yönləndirildi» — müraciət məsuliyyət daşıyan struktur bölməyə yönləndirilib; «Həll olundu» — baxılma tamamlanıb, cavab verilib; ' +
      '«İmtina edildi» — müraciət üzrə əsaslı imtina qərarı verilib.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },
  {
    id: 'appeals-routing',
    category: 'appeals',
    title: 'Müraciətlər hansı bölmələrə yönləndirilir?',
    tags: ['yönləndirmə', 'bölmə', 'kateqoriya', 'məsul'],
    keywords: ['hansı şöbəyə', 'yönləndirmə qaydası', 'müraciət hara gedir', 'kateqoriya'],
    content:
      'Müraciətin kateqoriyasına uyğun olaraq avtomatik ilkin yönləndirmə aparılır: təhsil və tədris məsələləri — Tədrisin təşkili və idarə olunması Mərkəzinə; ' +
      'elmi fəaliyyət — Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzinə; beynəlxalq əlaqələr — Beynəlxalq əlaqələr şöbəsinə; ' +
      'xarici tələbələr — Xarici tələbələrlə iş şöbəsinə; sənədlər və arayışlar — Sənədlər və müraciətlərlə iş şöbəsinə; ' +
      'iş və kadr məsələləri — İnsan resursları şöbəsinə; keyfiyyət — Keyfiyyət Təminatı Mərkəzinə; karyera — Karyera və məzunlarla iş Mərkəzinə; ' +
      'mədəniyyət — Mədəniyyət-yaradıcılıq Mərkəzinə; idman — İdman-sağlamlıq Mərkəzinə; psixoloji yardım — Psixoloji yardım Sektoruna; ' +
      'tələbə həyatı — Humanitar məsələlər və gənclər siyasəti şöbəsinə; kitabxana — Elmi Kitabxanaya; texniki məsələlər — İnformasiya Texnologiyaları Mərkəzinə; ' +
      'nəşriyyat — BDU-nun Nəşr Evinə; təklif və rəylər — İctimaiyyətlə əlaqələr və informasiya şöbəsinə; şikayət — Sənədlər və müraciətlərlə iş şöbəsinə; digər — BDU Rəhbərliyinə.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },
  {
    id: 'appeals-privacy',
    category: 'appeals',
    title: 'Məlumatların məxfiliyi və təhlükəsizliyi',
    tags: ['məxfilik', 'təhlükəsizlik', 'məlumat', 'anonim'],
    keywords: ['məlumatlar qorunur', 'məxfilik', 'kim görür', 'təhlükəsizlik'],
    content:
      'Müraciətlər məxfiliklə saxlanılır və yalnız səlahiyyətli şəxslər tərəfindən baxıla bilər. ' +
      'Müraciət kodu yalnız müraciəti göndərən şəxsə göstərilir. ' +
      'Anonim seçildikdə şəxsi məlumatlar toplanmır. Müraciət kodunuzu üçüncü şəxslərlə paylaşmayın.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },
  {
    id: 'appeals-legal',
    category: 'appeals',
    title: 'Müraciətlərə baxılma qaydası',
    tags: ['qayda', 'müddət', 'qanun', 'baxılma'],
    keywords: ['nə qədər müddətə baxılır', 'baxılma müddəti', 'qanun', 'müraciət qaydası'],
    content:
      'Müraciətlər Azərbaycan Respublikasının müraciətlər haqqında qanunvericiliyinə və BDU-nun daxili qaydalarına uyğun baxılır. ' +
      'Müraciət qeydiyyata alındıqdan sonra kateqoriyasına uyğun struktur bölməyə yönləndirilir və baxılma nəticəsi barədə cavab sistemdə əks olunur. ' +
      'Təcili (kritik) müraciətlərə prioritet verilir.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },
  {
    id: 'appeals-reply',
    category: 'appeals',
    title: 'Müraciətə cavabı necə görə bilərəm?',
    tags: ['cavab', 'nəticə', 'əlavə məlumat'],
    keywords: ['cavabı görmək', 'cavab nə vaxt', 'əlavə məlumat göndərmək'],
    content:
      'Müraciətin statusunu «İzləmə» bölməsində kod və giriş açarı ilə (və ya bağlı hesabla) yoxladıqda bölmənin cavabları və tarixçə göstərilir. ' +
      'Əgər müraciətinizlə bağlı əlavə məlumat vermək istəsəniz, izləmə səhifəsindəki «Əlavə məlumat yaz» sahəsindən istifadə edə bilərsiniz — yazdığınız məlumat müraciətə əlavə olunur.',
    source: 'BDU Müraciət Sistemi',
    url: ''
  },

  /* ----------------------------- ƏLAQƏ ----------------------------- */
  {
    id: 'contacts',
    category: 'contacts',
    title: 'BDU ilə əlaqə',
    tags: ['əlaqə', 'ünvan', 'telefon', 'email', 'poçt'],
    keywords: ['ünvan', 'telefon', 'email', 'əlaqə nömrəsi', 'harada yerləşir', 'poçt', 'faks'],
    content:
      'Bakı Dövlət Universitetinin ünvanı: Akademik Zahid Xəlilov küçəsi 33, AZ1148, Bakı, Azərbaycan. ' +
      'Telefon: (+994 12) 537 04 81; (+994 12) 539 08 58. Faks: (+994 12) 598 33 76. E-poçt: info@bsu.edu.az. ' +
      'Rəsmi sayt: bsu.edu.az. Yaxınlıqdakı metro stansiyası: 2-ci xətt, «Elmlər Akademiyası».',
    source: 'BDU rəsmi saytı — Əlaqə',
    url: 'https://bsu.edu.az/az/content/laq_vasitlri'
  },
  {
    id: 'contacts-website',
    category: 'contacts',
    title: 'BDU-nun rəsmi internet resursları',
    tags: ['sayt', 'vebsayt', 'elibrary', 'onlayn'],
    keywords: ['rəsmi sayt', 'vebsayt', 'bsu.edu.az', 'elektron kitabxana saytı'],
    content:
      'BDU-nun rəsmi saytı: https://bsu.edu.az. Elektron kitabxana: https://elibrary.bsu.edu.az. ' +
      'Rəsmi xəbərlər və elanlar bsu.edu.az saytında, həmçinin universitetin rəsmi sosial şəbəkə hesablarında yayımlanır.',
    source: 'BDU rəsmi saytı',
    url: 'https://bsu.edu.az'
  }
];

export default KNOWLEDGE_BASE;
