# BİLİK AI — keyfiyyət auditi və təkmilləşdirmə
Baza: `96a2864c6730c8d5443e5da87272ae554a4025bc` (istifadəçinin əvvəlki 3D dizaynına qaytarılan versiya). Yoxlama: mənbə kodu, lokal API, Chromium, masaüstü və mobil görünüşlər. Real tələbə məlumatlarına toxunulmayıb.

## Prioritetli tapıntılar və həllər

| Prioritet | Tapıntı və təsir | Həll |
|---|---|---|
| P0 | AI köməkçisi vasitəsilə anonim sorğunun yaradılmasında API-nin qaytardığı məxfi açar göstərilmirdi. Müraciətin gələcək izlənməsi mümkün olmaya bilərdi. | Kod və açar birlikdə göstərilir; köçürmə və birbaşa izləmə; açar yalnız cari səhifənin yaddaşında. |
| P1 | Saxlanmış açar əl ilə yazılmış açarı üstələyə bilirdi; yeni uğursuz sorğuda əvvəlki müraciətin məlumatı görünə bilirdi. | Açıq daxil edilən açar üstün tutulur və yalnız uğurlu yoxlamadan sonra yadda saxlanılır; yeni sorğuda nəticə təmizlənir, çıxışda açar unudulur, köhnəlmiş asinxron cavablar nəzərə alınmır. |
| P1 | Çat, bilik bazası və izləmə təlimatları köhnə, tək kodla və ya tək e-poçtla izləmə qaydasını təsvir edirdi. | Dörd dil üzrə yenilənmiş izahlar və AI cavabları: kod + məxfi açar, yaxud əlaqələndirilmiş təsdiqlənmiş hesab. |
| P1 | Hesabdan çıxışdan sonra əvvəlki müraciət, form və çat məlumatlarının görünməsi riski. | Hesab dəyişəndə müvafiq şəxsi məlumatların və sessiya yaddaşının təmizlənməsi. |
| P2 | Tez-tez istifadə olunan xidmətlərə keçid tələbədən əlavə addım tələb edirdi. | Ana səhifədə sürətli izləmə və kateqoriya üzrə birbaşa form seçimi. Mövcud 3D səhnə və brend saxlanılır. |
| P2 | Mövcud olmayan maskot animasiya şəkilləri, lazımsız vaxtlayıcılar və təkrarlanan göstərici hərəkəti emalı. | Mövcud 3D obyektə vəziyyətə görə vizual effekt, artıq vaxtlayıcılar və olmayan fayl sorğuları silindi. |
| P2 | Klaviatura ilə izləmə tablarının idarəsi, fokus, bəzi etiketlər və kiçik ekranlarda əməliyyat sahələri. | ARIA tab vəziyyəti, ox düymələri, fokus üslubu, aydın etiketlər, adaptiv ölçülər və `prefers-reduced-motion`. |
| P2 | Service worker köhnə keşdən və runtime konfiqurasiyasından istifadə edə bilərdi; lokal nüsxədə 512 px ikon yox idi, GitHub bazasında orijinal 512 px ikonun mövcudluğu sonradan təsdiqləndi. | Orijinal 512 px ikon saxlanıldı, manifest və statik keş versiyası yeniləndi; runtime env, API və başqa origin sorğuları keşdən çıxarıldı. |
| P3 | Səthi dizayn uyğunsuzluqları — ağır kölgələr, form elementləri və kart küncləri. | Lokal `polish.css`: vahid vizual ritm, daha aydın çağırışlar, 3D effekt və əsas struktur qorunub. |

## Təkrar yoxlama

- `npm test`: unit və HTTP integration testləri (test yaddaşı və Auth mock).
- `CHROMIUM_PATH=/path/to/chromium npm run test:e2e`: lokal brauzer, anonim göndəriş, məxfi açarla izləmə, admin cavabı, AI, klaviatura, PWA ikonları, responsive dillər, statik fayllar. Real API-yə sorğu göndərilmir.
- İşıqlı/qaranlıq mövzu, az/en/ru/tr, 320–1440 px, 3D səhnə və azaldılmış hərəkət rejimi yoxlanılır.
- Dəyişikliklər hədəflidir: API, universitet məlumatları və mövcud dizaynın əsas strukturu saxlanılır.

## İstehsalat üçün qalan yoxlamalar

1. Real Supabase Auth, şifrələnmiş saxlama və e-poçt axınları (qeydiyyat, təsdiq, şifrə yeniləmə), məxfi məlumatların migrasiyası və backup/restore məşqi. Test yaddaşı bunları sübut etmir.
2. Real VAPID bildirişlərinin, opt-in kamera/şəkil modelinin və real cihazlarda PWA quraşdırmasının ayrıca yoxlanması. Offline əməliyyatlar üçün API bağlantısı tələb olunur; offline shell yalnız best effort.
3. Admin hesablarının və səlahiyyətlərin əməliyyat mühitində audit olunması; secret rotation, log və monitorinq, alert-lər; liveness endpoint DB readiness yoxlaması deyil.
4. Fayl formatı yoxlaması antivirus və ya tam content disarm deyil. Əlavələrə malware skanı, retention və silinmə siyasəti qoşulmalıdır.
5. WCAG 2.2 AA uyğunluğuna dair sertifikasiya iddiası yoxdur: avtomatlaşdırılmış klaviatura/reduced-motion yoxlamaları əlavə edildi, lakin tam kontrast ölçümü, ekran oxuyucusu və real istifadəçi sınağı ayrıca tələb olunur.
6. Real istifadə şəbəkəsində Lighthouse/Core Web Vitals və API gecikməsi ölçülməlidir; lokal görüntü və funksional test əsasında performans balı iddia edilmir.
7. Universitet tərəfindən məzmunun aktuallığı və müraciətlərin real şöbələrə çatdırılması təsdiqlənməlidir.
