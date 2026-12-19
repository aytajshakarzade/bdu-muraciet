# BDU Müraciət Sistemi

## v4.0 — Professional upgrade (staging/PR)

Bu versiyada məxfi izləmə açarı, təsdiqlənmiş hesab sahibliyi, fərdi admin rolları və şöbə üzrə giriş, SLA eskalasiyası, audit tarixçəsi, yeni responsive portal və dashboard, şifrəli backup və izolyasiya olunmuş testlər təqdim olunur.

**Vacib:** Bu versiyanı mövcud canlı xidmətə birbaşa deploy etməyin. Server açarlarını, məlumatların ehtiyat nüsxəsini və köhnə müraciətlərin təhlükəsiz keçidini əvvəlcə yoxlayın. Ətraflı: [v4 deploy və miqrasiya planı](docs/DEPLOYMENT-V4.md).

```bash
npm ci
npm ci --prefix server
npm test
npx playwright install --with-deps chromium
npm run test:e2e
```

## Əvvəlki canlı versiya (v3; arxiv məlumatı)

- [Tələbə portalı](https://bdu-muraciet-fsjm.onrender.com) və [admin paneli](https://bdu-muraciet-desk.onrender.com)
- İdarəetmə paneli və API `server/` qovluğundan işləyir. Render-də build əmri `npm ci --prefix server --omit=dev`, start əmri `node server/index.mjs`.
- Admin girişində yalnız `ADMIN_PASSWORD` istifadə olunur. Onu Render web xidmətinin Environment səhifəsində dəyişmək olar. Sessiya 8 saatdan sonra və ya server yenidən başladıqda bitir.
- `VAULT_KEY` 32 təsadüfi baytın hex yazılışıdır. Onu təhlükəsiz yerdə ehtiyatla saxlayın. Açarı itirsəniz və ya dəyişsəniz əvvəlki qeydləri oxuya bilməyəcəksiniz.
- Yeni qeydlər və fayllar mövcud Supabase Storage daxilində `desk-v1/` qovluğunda şifrələnir. İlkin sxemdə anonim silmə və yazma hüquqları genişdir. Real məlumatları qəbul etməzdən əvvəl `supabase/desk-private.sql` faylının başlığındakı addımları icra edin. Saxlama üçün ehtiyat nüsxə təşkil edin.
- Cavablar portalda görünür. Kod məxfidir. E-poçtla axtarış təsdiqlənmiş hesaba bağlı müraciətlərlə məhdudlaşır. Köhnə qısa kodlu məlumatlar ayrıca saxlanılır və köçürülməyib.
- Hazırkı iki xidmət birbaşa Render-də qurulub. Aşağıdakı arxivdəki admin, e-poçt, server və Blueprint təlimatları köhnə versiyaya aiddir.

## Arxiv


> **v3.2.0** — Təmiz URL-lər (History API, `#` yoxdur: `/apply`, `/track`, `/account`), PIN izləməsi çıxarıldı (yalnız kod + e-poçt), admin paneldən «Ayarlar» bölməsi silindi, admin üçün 2 ilə qədər tarix/dövr filtri, anonim siyasəti (bəzi kateqoriyalarda yalnız adlı müraciət), cüt-siçrayışlı seqmentli dil seçicisi, düzəldilmiş addım göstəricisi (stepper), admin-də sürətli keş yüklənməsi və mailto ilə e-poçt göndərmə, `t is not a function` xətası düzəldildi.

Bakı Dövlət Universiteti üzrə **tələbə müraciətlərinin onlayn göndərilməsi, yönləndirilməsi və izlənməsi** platforması.

Layihə **statik saytdan** (Render Static Site) və **ayrıca AI köməkçi servisindən** (FastAPI, Render Web Service) ibarətdir.
Statik sayt **Supabase** ilə tam inteqrasiya olunub (publishable açar, supabase-js):
- **Supabase Auth** — qeydiyyat, giriş/çıxış, şifrə bərpası, sessiya (localStorage)
- **Supabase PostgreSQL** — `profiles` və `user_appeals` cədvəlləri, RLS siyasətləri
- **Supabase Storage** — `bdu-muraciet` bucket-i (müraciət JSON-ları, əlavələr, parametrlər)

Çatbot sorğuları `ai_backend/` servisinin `POST /check-ticket` endpoint-inə yönləndirilir.

**Yenilik (v3.1.0):**
- **4 dil** — Azərbaycanca · English · Русский · Türkçe (başlıqdakı seçicidən, `public/js/i18n/`)
- **Gecə / gündüz rejimi** — başlıqdakı ay/günəş düyməsi (`public/js/theme.js`)
- **Çatbot pəncərəsi** — sürüklənir, ölçüsü dəyişir, tam ekran açılır (`public/js/chat_position.js`)
- **İzləmə e-poçtla** — kod əvəzinə e-poçt yazın, müraciətlər siyahıda çıxır
- **Admin girişi** — istifadəçi adı `torrent`, şifrə `[ADMIN_PASSWORD]`
- **Admin filtrləri** — prioritet və son tarix üzrə filtr/sıralama, son tarixin redaktəsi
- **Cavabı e-poçtla göndərmə** — admin paneldən (SMTP tənzimlənibsə)

## Saytın əsas imkanları

### 1. Ana səhifə (`#/`)
- Hero + sürətli keçidlər (sorğu göndər, statusu yoxla, AI köməkçi)
- **«Müraciət necə işləyir?»** — animasiyalı 4 mərhələli axın (Qeydiyyat → Baxılma → Yönləndirmə → Nəticə)
- Altında AI çatbot qeydi: *«Çətinlik çəkirsinizsə, süni intellekt (AI) çatbotumuzdan dəstək alın.»* + birbaşa çatbotu açan düymə
- Tez-tez verilən suallar, CTA bloku

### 2. Sorğu göndər (`#/apply`)
- **3 addımlıq sadə forma**: Məsələ → Əlaqə → Yoxlama
- **23 kateqoriya 6 qrupda** (`<optgroup>`): Təhsil və elm · Sənəd və karyera · Tələbə həyatı · Resurs və texnologiya · **Maliyyə və dəstək** · Rəy və müraciətlər
  - Yeni kateqoriyalar: **İmtahan və apellyasiya** · **Dərs cədvəli və davamiyyət** · **Akademik sənədlər və transkript** · **Təhsil haqqı və maliyyə** · **Təqaüd və sosial dəstək**
- Kateqoriya seçiləndə **avtomatik ilkin yönləndirmə** göstərilir
- «Əlavə məlumat (istəyə bağlı)» içində fakültə, təhsil səviyyəsi, prioritet və **cavabın son tarixi**
- **Müraciət növü seçimi** (radio kartları): «Adlı müraciət» / «Anonim müraciət» — həssas kateqoriyalarda (`Şikayət`, `Psixoloji yardım`) anonim tövsiyə olunur və «Anonim seç» düyməsi göstərilir
- Anonim seçimdə ad, soyad, e-poçt, telefon tələb olunmur
- Fayl əlavələri (PDF, PNG, JPG, DOCX, TXT; maks. 5 MB, 3 fayl)
- Qaralamanın avtomatik saxlanması (localStorage)
- Göndərildikdən sonra **unikal müraciət kodu** (`BDU-İL-XXXXXX`) və **6 rəqəmli PIN** (PIN yoxdur — izləmə yalnız kod və e-poçtla)

### 3. İzləmə (`#/track`)
- **İki üsul tabı**: «Kod ilə» · «E-poçt ilə»
- **E-poçtla axtarış** — adlı müraciətlərdə göstərilən e-poçtu yazın; həmin e-poçtla göndərilmiş müraciətlər siyahıda çıxır, klikləyib gedişatı görürsünüz (PIN tələb olunmur)
- Son tarix göstərilir (vaxtı keçmiş / bu gün / qalan gün sayı)
- **Bu cihazda saxlanan müraciətlər** siyahısı (kod/PIN localStorage-da; bir kliklə izləmə, silmə)
- Cari status, yönləndirilən bölmə, gedişat göstəricisi
- **«Prosesin təfərrüatı»** — 4 mərhələnin izahı, tamamlanma vəziyyəti və vaxtı
- Müraciətin məzmunu, tarixçə, əlavə fayllara imzalı link
- **«Müraciətin açarları»** bloku — kod və PIN aşağıda göstərilir (kopyalama düymələri ilə)
- Əlavə məlumat göndərmə imkanı

### 4. AI köməkçi (bütün səhifələrdə, sağ aşağıda)
- **Pəncərə**: başlıqdan tutub istənilən yerə sürükləmək, sağ aşağı küncdən ölçünü dəyişmək (böyütmək/kiçiltmək), **tam ekran** düyməsi — seçimlər `localStorage`-da yadda qalır
- **Sürətli suallar** zolağı: yana sürüşür (təkər/sürükləmə), **basılan sual siyahıdan itir**
- Sorğular `ai_backend/` servisinin **`POST /check-ticket`** endpoint-inə göndərilir
- Cavabda mənbəli `kb_answer` (title, url, qeyd), oxşarlıq yoxlaması (`is_duplicate`, `similarity_score`) və təhlükəsizlik filtri var
- Servis ünvanı **Admin → Ayarlar** bölməsindən təyin edilir (Supabase `settings/app.json` faylında saxlanılır → bütün cihazlarda eynidir)
- Ünvan boşdursa və ya servis əlçatan deyilsə — cavab **yerli bilik bazasından** verilir (heç bir xəta göstərilmir)
- Başlıqdakı nişan rejimi göstərir: «AI servisi · onlayn» / «Yerli baza (AI bağlıdır)»

### 5. Şəxsi hesab (`#/account`) — Supabase Auth
- **Qeydiyyat**: ad, e-poçt, şifrə (min 8 simvol, hərf + rəqəm) — Supabase Authentication
- **Giriş / çıxış**: e-poçt + şifrə; sessiya `localStorage`-da saxlanılır, səhifə yenilənəndə giriş tələb olunmur
- **Şifrəni unutdum**: e-poçt vasitəsilə bərpa linki → yeni şifrə təyin etmə ekranı (`PASSWORD_RECOVERY`)
- **Profil**: ad, e-poçt, telefon, fakültə, təhsil səviyyəsi, tələbə ID, bio — `public.profiles` cədvəlində saxlanılır, redaktə olunur
- **Müraciətlərim**: hesaba bağlı müraciət kodları (`public.user_appeals`) və statusları
- **Şifrənin dəyişdirilməsi**: hesab daxilindən yeni şifrə təyini
- Şifrə sahələrində **göz düyməsi** sahənin içində sağda yerləşir, mətni örtmür (mobil + desktop)

### 6. İdarəetmə paneli (`/admin.html`)
- **Giriş qorunur**: istifadəçi adı **`torrent`**, şifrə **`[ADMIN_PASSWORD]`** (SHA-256 heşləri `admin.js`-də; sessiya `sessionStorage`-da; 5 səhv cəhddən sonra 60 san. kilid)
- Storage RLS siyasətləri tətbiq olunmayıbsa, panel yuxarıda **quraşdırma banneri** göstərir (SQL Editor keçidi ilə)
- **Sol sütun menyusu** (bütün ekranlarda solda; kiçik ekranda ikon rejimi): İdarə lövhəsi · Müraciətlər · Ayarlar
- **İdarə lövhəsi**: KPI-lar, son 14 gün qrafiki, status/kateqoriya/prioritet bölgüsü, son müraciətlər
- **Müraciətlər**: cədvəl, axtarış, filtrlər (**prioritet**, **son tarix**: vaxtı keçmiş / bu gün / 7 gün / tarixi olanlar / olmayanlar), **sıralama** (son tarix ən yaxın / ən uzaq daxil), səhifələmə, CSV ixrac, cədvəldə son tarix sütunu
- **Detal modalı**: tam məlumat, tarixçə, əlavələr, status/yönləndirmə dəyişmə, **son tarixin redaktəsi**, rəsmi cavab / daxili qeyd, silmə
- **Cavabı e-poçtla göndərmə**: «Rəsmi cavab» yazarkən «Cavabı müraciətçinin e-poçtuna da göndər» qutusu (yalnız e-poçtu olan adlı müraciətlərdə). Göndərmə AI servisinin `POST /send-reply` endpoint-i ilə SMTP üzərindən aparılır
- **Ayarlar**: AI servisinin ünvanı (yadda saxla + bağlantını yoxla), storage məlumatı, JSON/CSV ixrac

## Texnologiyalar
- Təmiz HTML + CSS + JavaScript (ES modulları), build: `node scripts/build-env.mjs` (env → `public/js/env.js`)
- Font Awesome 6 (CDN), Inter font (CDN), **supabase-js 2.x** (lokal `public/vendor/supabase.js`)
- Supabase Auth + PostgREST (`profiles`, `user_appeals`) + Storage (`bdu-muraciet` bucket) — **publishable açar** ilə
- AI servisi: FastAPI + scikit-learn (TF-IDF cosine similarity), `ai_backend/BDU_bilik_bazasi.jsonl` (488 aktiv qeyd)
- i18n: `public/js/i18n/` (az, en, ru, tr lüğətləri + `index.js`)
- Tema: `public/js/theme.js` + CSS `[data-theme="dark"]` dəyişənləri
- Test: `node:test` (unit), Playwright (`tests/qa/smoke.mjs` — QA smoke, `tests/e2e/run.mjs`)

## Layihə strukturu
```
public/
├── index.html          # İctimai sayt (#/, #/apply, #/track)
├── admin.html          # İdarəetmə paneli
├── favicon.svg, img/   # BDU emblemi (logo.png, favicon.png, logo-192.png)
├── css/styles.css      # Palitra: #1A4E73 (+ qızılı vurğu), mobil-first
└── js/
    ├── env.js          # build zamanı yaradılan runtime env (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    ├── supabase.js     # supabase-js müştərisi (singleton)
    ├── auth.js         # Auth qatı: qeydiyyat, giriş, çıxış, şifrə bərpası, profil
    ├── account.js      # #/account interfeysi (hesab, profil, müraciətlərim)
    ├── config.js       # Supabase (publishable), AI servis, limitlər
    ├── constants.js    # Kateqoriya qrupları, kateqoriyalar, statuslar, mərhələlər
    ├── utils.js        # Validasiya, formatlar, SHA-256, statistika, CSV
    ├── store.js        # Storage (supabase-js) + settings + user_appeals + cihazda saxlanan müraciətlər
    ├── knowledge.js    # Yerli BDU bilik bazası (ehtiyat cavab)
    ├── chatbot.js      # POST /check-ticket çağırışı + yerli fallback
    ├── ui.js           # Toast, modal, kopyalama
    ├── theme.js        # Gecə / gündüz rejimi
    ├── chat_position.js# Çatbot: sürükləmə, ölçü, tam ekran
    ├── i18n/           # az.js, en.js, ru.js, tr.js, index.js (t, setLang, applyTranslations)
    ├── app.js          # İctimai tətbiq
    └── admin.js        # İdarəetmə paneli (giriş: torrent / [ADMIN_PASSWORD])
ai_backend/
├── app.py              # FastAPI: GET /, GET /email-status, POST /check-ticket, POST /send-reply
├── requirements.txt    # fastapi, uvicorn, scikit-learn, pydantic
└── BDU_bilik_bazasi.jsonl
supabase/schema.sql     # PostgreSQL sxemi: profiles, user_appeals, RLS, Storage siyasətləri
scripts/build-env.mjs   # Render build: env → public/js/env.js
public/vendor/supabase.js # supabase-js 2.x UMD (lokal)
tests/unit/             # node --test (17 test)
tests/qa/smoke.mjs      # Playwright QA smoke (dil, tema, forma, izləmə, çatbot, admin)
tests/e2e/run.mjs       # Playwright (mock AI servisi ilə)
render.yaml             # Static site + AI Web Service (Blueprint)
```

## Supabase quraşdırılması (BİR DƏFƏ)
1. Supabase Dashboard → **SQL Editor** açın:
   https://supabase.com/dashboard/project/oiarsdlsfcrlanjfuwkh/sql/new
2. `supabase/schema.sql` faylının bütün məzmununu yapışdırıb **Run** edin.
   Skript yaradır: `public.profiles`, `public.user_appeals`, `auth.users → profiles` trigger-i,
   RLS siyasətləri (hər istifadəçi yalnız öz sətrini görür/dəyişir) və `bdu-muraciet` bucket-i
   üçün Storage siyasətləri (anon + authenticated).
3. Supabase Dashboard → **Authentication → URL Configuration**: Redirect URLs-ə saytın ünvanını
   əlavə edin (məs. `https://<sayt>.onrender.com/`) — şifrə bərpası və e-poçt təsdiqi linkləri üçün.

## Məlumatların saxlanması
| Obyekt | Yol | Təsvir |
|---|---|---|
| Müraciət | `appeals/<KOD>.json` | Tam müraciət: mövzu, təsvir, kateqoriya, status, tarixçə, əlavələr, PIN heşi |
| Əlavə fayl | `attachments/<KOD>/<ts>-<fayl>` | İcazəsiz girişə qapalı; baxış imzalı linklə (müvəqqəti) |
| Parametrlər | `settings/app.json` | `ai_backend_url` — AI servisinin ünvanı |
| İstifadəçi profili | `public.profiles` (PostgreSQL) | id (=auth.users.id), email, full_name, phone, faculty, study_level, student_id, bio |
| İstifadəçi ↔ müraciət | `public.user_appeals` (PostgreSQL) | user_id, appeal_code (unique) |

Statuslar: `new`, `in_review`, `forwarded`, `resolved`, `rejected`.
Tarixçə qeydləri: `created`, `status`, `reply` (istifadəçi görür), `note` (daxili), `user_message`, `deadline`.
Müraciət sahələri: `due_date` (YYYY-MM-DD, istəyə bağlı son tarix), `anonymous`, `priority`, `direction` (kanonik bölmə adı), `faculty`, `study_level`.
Müraciətçinin e-poçt izləməsi: `email` sahəsi üzrə açıq (anonim olmayan) müraciətlər axtarılır.

## Deploy (Render.com)
1. Repo-nu Render-də **New → Blueprint** ilə birləşdirin — `render.yaml` iki servis yaradır:
   - `bdu-muraciet` — **Static Site**, publish: `public`
   - `bdu-ai-backend` — **Web Service**, rootDir: `ai_backend`, start: `uvicorn app:app --host 0.0.0.0 --port $PORT`
2. AI servisi qalxdıqdan sonra ünvanını (məs. `https://bdu-ai-backend.onrender.com`) **Admin → Ayarlar → AI köməkçi servisi** bölməsində yazıb yadda saxlayın və **Bağlantını yoxla** ilə təsdiqləyin.
   - **E-poçt (SMTP) üçün** Render → `bdu-ai-backend` → Environment bölməsində əlavə edin:
     `SMTP_HOST`, `SMTP_PORT` (587/465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, (istəyə bağlı) `SMTP_FROM_NAME`, `SMTP_SSL=1` (465 üçün), `SMTP_STARTTLS=1` (587 üçün).
     Tənzimlənməyibsə `POST /send-reply` `{"ok": false, "not_configured": true}` qaytarır — maillə göndərmə düyməsi söndürülmüş görünür.
3. Alternativ: `public/js/config.js` → `ai.baseUrl` dəyərini yazıb yenidən deploy edin.
4. Sayt hash-router istifadə edir (`#/...`), rewrite qaydaları tələb olunmur.

Lokal işə salma: `npm run serve` (http://localhost:3000).
AI servisini lokal işə salma: `cd ai_backend && pip install -r requirements.txt && uvicorn app:app --port 8000`,
sonra brauzerdə `localStorage.setItem('bdu_ai_url', 'http://localhost:8000')`.

## Testlər
```bash
npm install
npx playwright install chromium
npm run test:unit   # 17 test
npm run test:qa     # Playwright QA smoke (dil, tema, forma, izləmə, çatbot pəncərəsi, admin girişi)
npm run test:e2e    # Playwright (mock AI servisi ilə)
```

## Təhlükəsizlik qeydləri
- Frontend-də **yalnız publishable (anon) açarı** istifadə olunur (`public/js/env.js` → `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; Render → Environment Variables). `service_role` / `sb_secret_...` açarı frontend-ə yazılmır.
- `profiles` və `user_appeals` cədvəllərində **RLS aktivdir**: istifadəçi yalnız `auth.uid()`-ə uyğun sətri görür/dəyişir.
- Storage siyasətləri yalnız `bdu-muraciet` bucket-i ilə məhdudlaşır.
- Sessiya `localStorage`-da saxlanılır, çıxışda Supabase `signOut()` ilə təhlükəsiz bağlanır.
- İdarəetmə paneli (`/admin.html`) artıq **giriş ilə qorunur**: `torrent` / `[ADMIN_PASSWORD]` (yalnız SHA-256 heşləri saxlanılır, sessiya `sessionStorage`-dadır). Qeyd: bu, statik saytda müştəri tərəfli yoxlamadır — server tərəfli qorunma üçün Supabase Auth/sərhəd qatı əlavə oluna bilər.
- Bütün istifadəçi mətni DOM-a `escapeHtml` ilə yazılır; CSV ixracında formula injection bloklanır.
- AI servisində təhlükəsizlik filtri (`ignore previous`, `system prompt`, `drop table` və s.) var.
- PIN kodu heşlənmiş formada saxlanılır; anonim müraciətdə şəxsi məlumat toplanmır.

## Məlumat mənbələri
BDU rəsmi saytı (bsu.edu.az), BDU Elmi Kitabxanası, Elektron kitabxana (elibrary.bsu.edu.az), Azərbaycan Respublikası Prezidentinin rəsmi saytı (president.az), BDU-nun rəsmi kanalları.
