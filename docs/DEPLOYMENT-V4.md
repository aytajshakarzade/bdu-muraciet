# v4.0 – təhlükəsiz buraxılış

## Bu buraxılış
- Tələbə portalı: yeni ana səhifə, açıq/tünd rejim, mobil layout, aydın müraciət və izləmə addımları.
- Müraciət: 80 bit təsadüfi kod + ayrıca 128 bit məxfi açar; serverdə açarın yalnız SHA-256 həşi. Məxfi açar brauzerin daimi yaddaşına yazılmır.
- Şəxsi kabinet: yalnız təsdiqlənmiş Supabase hesabının aidiyyəti qeydləri; serverdə yoxlanan hesab ID-si. Yeni müraciətlərdə hesab sahibliyi serverdə bağlanır.
- Admin: fərdi scrypt parol həşləri; super_admin, admin, department rolları; şöbə üzrə server-side yoxlama; əməliyyat tarixçəsi.
- SLA: kritik 4, yüksək 24, normal 72 saat. Bunlar ilkin xidmət hədəfləridir, universitet təsdiqi tələb olunur. Server işləyərkən 15 dəqiqədən bir gecikmiş aktiv qeydlər işarələnir. Gecikmə filtri və tarixçə admin panelində görünür.
- Fayllar: giriş yoxlaması, format yoxlaması, ölçü/ədəd limiti; imza yoxlaması antivirus deyil.
- AI: mətn yönləndirməsi, məlumat bazası üzrə deterministik cavablar, SMTP endpoint tokeni və TLS. Xarici generativ LLM tələb olunmur.
- Testlər: unit + lokal HTTP + izolyasiya edilmiş Chromium desktop/mobil axını, CI, ekran görüntüləri.

## 1. Ayrı staging
Mövcud canlı Render xidmətlərinin avtomatik deploy-u ilə birləşdirməzdən əvvəl ayrıca Supabase layihəsi/bucket və test Auth istifadəçiləri hazırlayın. Staging frontend və API bir-birinə bağlanmalıdır. Real tələbə məlumatını staging-ə köçürməyin. Test üçün saxta məlumat istifadə edin.

API server: build `npm ci --prefix server --omit=dev`; start `node server/index.mjs`; health `/health`.
Portal static: build `node scripts/build-env.mjs`; publish `public`; SPA rewrite /apply, /track, /account to /index.html.

API environment:
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (yalnız API; Supabase service_role da server tərəfdə istifadə oluna bilər).
- `VAULT_KEY`: 32 bayt hex; mövcud canlı vault açarını dəyişməyin. Staging üçün ayrıdır.
- `PORTAL_ORIGIN`: dəqiq frontend origin (son slash yoxdur).
- `ADMIN_ACCOUNTS_JSON`: məsələn [{"id":"owner","role":"super_admin","units":[],"password_hash":"SALT:HASH"}]. SALT:HASH nümunəsi real həş deyil.
- `REQUIRE_NAMED_ADMINS=1` (canlı yayımda fərdi hesablar tələb olunur).
- `ALLOW_LEGACY_CODE_ACCESS=0` və `ALLOW_LEGACY_PUBLIC_STORAGE=0` (standart təhlükəsiz rejim).
- Optional: mövcud VAPID konfiqurasiyası; e-mail AI servisində ayrıca tənzimlənir.

Fərdi parol həşi yaratmaq: terminalda `read -rs PASSWORD; printf '%s' "$PASSWORD" | node scripts/hash-admin.mjs; unset PASSWORD`. Açıq parolu JSON-a, repo-ya və ya log-a yazmayın. Department hesabının units massivi dəqiq kanonik şöbə adlarını ehtiva etməlidir.

Frontend environment: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `API_BASE_URL` (API origin, son slash olmadan), istəyə bağlı `AI_BASE_URL` (boş olduqda lokal bilik bazası). **Məxfi açarları static frontend-ə verməyin.**
AI backend: dəqiq `PORTAL_ORIGIN`, SMTP dəyişənləri və ən az 32 simvolluq `EMAIL_API_TOKEN` (yalnız etibarlı serverlərdə). Dəyişən adları üçün ai_backend/app.py-ni yoxlayın.

## 2. Backup və miqrasiya (production)
1. Canlı sistemdə yazıları qısa müddətlik dayandırmaq üçün maintenance pəncərəsi təyin edin.
2. Mövcud VAULT_KEY və səlahiyyətli server açarı ilə ayrıca şifrəli backup yaradın:
   `node scripts/backup-vault.mjs /secure/offsite/bdu-vault.json` (BACKUP_KEY ayrıca 32-bayt hex olmalıdır).
3. `node scripts/verify-backup.mjs /secure/offsite/bdu-vault.json` ilə bütövlüyü yoxlayın. Nüsxəni offsite saxlayın; avtomatlaşdırılmış backup və restore drill infrastrukturda ayrıca qurulmalıdır. Bu ssenari vault-v1 qeydləri/fayllarını əhatə edir, bütün Supabase layihəsinin backup-ı deyil.
4. API-yə server-only storage açarını yerləşdirin; storage oxuma/yazma sınağını edin.
5. `supabase/production-private.sql` tətbiq edin. Browser/public access bloklanır, məlumatlar silinmir. Əvvəlcə staging-də yoxlayın. Köhnə public saxlama axını bu siyasətdən sonra işləməyəcək.
6. API və frontend-i eyni buraxılışa keçirin; AI varsa ayrıca konfiqurasiya edin. Health, login, file download, create/track/reply, owner account, role scope yoxlamalarını staging-də və yalnız icazəli sintetik production testlə edin.

## 3. Köhnə müraciətlər
Yeni məxfi açara malik olmayan köhnə qeydlər avtomatik silinmir. Təsdiqlənmiş email ilə aidiyyəti adlı qeydlərə giriş mümkündür; anonim/guest köhnə müraciətlər üçün universitetin təsdiqlədiyi təhlükəsiz dəstək və şəxsiyyət/aidiyyət yoxlaması prosesi olmalıdır. Kod-only girişin açıq saxlanması məxfiliyi zəiflədir; bunu daimi aktiv etməyin. Köhnə cihaz yaddaşındakı kod siyahısı yeni versiyada təhlükəsizlik üçün təmizlənir. Legacy bucket xaricindəki əvvəlki qeydlər ayrıca miqrasiya tələb edə bilər. Qeyd və faylları silməyin.

## 4. Canlı buraxılışdan əvvəl təşkilati yoxlamalar
- Test edilmiş/izolyasiya edilmiş staging və real Auth/SMTP/Storage inteqrasiyaları.
- Rəsmi məxfilik və saxlanma müddəti, tələbəyə hüquqi mətnlərin universitet təsdiqi.
- Rollar, təhlükəsiz parol rotasiyası, admin MFA/SSO planı, antivirus karantini.
- Backup cədvəli, restore drill, monitorinq, alert kanalı və uptime.
- SLA və eskalasiya alıcılarının təsdiqi. Free instance yuxuda olarkən daxili scan işləmir; ayrıca etibarlı scheduler lazım ola bilər.
- Bir prosesli storage lock və yaddaşdakı sessiyalar multi-instance üçün paylaşılan DB/session store-a keçirilməlidir.
- Rollback: v3 koduna qayıtmaq yeni məxfi storage siyasətləri ilə uyğun olmaya bilər; əvvəlcədən staging rollback sınağı və yazıların qorunması planı hazırlayın. Public bucket-i kor-koranə açmayın.
