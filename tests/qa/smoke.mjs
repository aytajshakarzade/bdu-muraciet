/**
 * QA smoke testi — Playwright (lokal statik server)
 * Yoxlayır: səhifə yüklənməsi, JS xətası olmaması, dil dəyişmə, tema,
 * anonimlik seçimi, izləmə tabları, çatbot: sürətli sual, sürükləmə,
 * ölçü dəyişmə, tam ekran; admin girişi (torrent / [ADMIN_PASSWORD]).
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 3111;
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'public'], { stdio: 'ignore' });

let failures = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
};

try {
  await sleep(700);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(`console: ${m.text()}`); });

  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#how-flow .flow-step');
  await sleep(1200);

  check('Ana səhifə yüklənir', true);
  check('JS xətası yoxdur (initial)', errors.length === 0, errors.slice(0, 3).join(' | '));

  // Dil seçimi
  const langBtn = (code) => page.locator(`#lang-select [data-lang-option="${code}"]`);
  check('Dil seçicisi seqmentlidir (4 dil)', (await page.locator('#lang-select [data-lang-option]').count()) === 4);
  await langBtn('en').click();
  await sleep(300);
  const navEn = (await page.locator('#main-nav').textContent()) || '';
  check('EN dilinə keçid işləyir', navEn.includes('Submit a request'), navEn.replace(/\s+/g, ' ').slice(0, 80));
  await langBtn('ru').click();
  await sleep(200);
  const navRu = (await page.locator('#main-nav').textContent()) || '';
  check('RU dilinə keçid işləyir', navRu.includes('Отправить запрос'));
  await langBtn('tr').click();
  await sleep(200);
  const navTr = (await page.locator('#main-nav').textContent()) || '';
  check('TR dilinə keçid işləyir', navTr.includes('Başvuru gönder'));
  await langBtn('az').click();
  await sleep(200);

  // Tema
  const themeBefore = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  await page.click('#theme-toggle');
  await sleep(250);
  const themeAfter = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  check('Tema dəyişir', themeBefore !== themeAfter, `${themeBefore} -> ${themeAfter}`);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check('Gecə rejimində fon tünddür', /rgb\((1?\d|2\d), /.test(bg), bg);
  await page.click('#theme-toggle');
  await sleep(200);

  // Forma: 6 qrup, 23 kateqoriya, anonim radio
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.click('#main-nav a[data-nav="apply"]');
  await sleep(300);
  check('Təmiz URL: /apply (hash yoxdur)', page.url().endsWith('/apply'), page.url());
  await page.waitForSelector('#apply-form');
  const optgroups = await page.locator('#f-category optgroup').count();
  check('Kateqoriya qrupları = 6', optgroups === 6, String(optgroups));
  const cats = await page.locator('#f-category option').count();
  check('Kateqoriya sayı = 24 (placeholder daxil)', cats === 24, String(cats));
  const catText = (await page.locator('#f-category').textContent()) || '';
  check('«İmtahan və apellyasiya» kateqoriyası var', catText.includes('İmtahan və apellyasiya'));
  check('«Təhsil haqqı və maliyyə» kateqoriyası var', catText.includes('Təhsil haqqı və maliyyə'));
  check('«Təqaüd və sosial dəstək» kateqoriyası var', catText.includes('Təqaüd və sosial dəstək'));
  check('«Dərs cədvəli və davamiyyət» kateqoriyası var', catText.includes('Dərs cədvəli və davamiyyət'));
  check('«Akademik sənədlər və transkript» kateqoriyası var', catText.includes('Akademik sənədlər və transkript'));

  await page.selectOption('#f-category', 'imtahan');
  const routeTxt = (await page.locator('#route-preview').textContent()) || '';
  check('Yönləndirmə önizləməsi görünür', routeTxt.includes('Mərkəzi'));

  // Anonim siyasəti: «imtahan» kateqoriyasında anonim qadağandır, «kitabxana»da mümkündür
  await page.fill('#f-subject', 'QA test mövzusu');
  await page.fill('#f-description', 'Bu, QA testi üçün iyirmi simvoldan uzun olan izahdır.');
  await page.click('[data-next="2"]');
  await page.waitForSelector('.form-step[data-step="2"]:not([hidden])');
  check('Anonim qadağan kateqoriyada radio söndürülür', await page.locator('#f-type-anon').isDisabled());
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.click('#main-nav a[data-nav="apply"]');
  await sleep(300);
  await page.selectOption('#f-category', 'kitabxana');
  await page.fill('#f-subject', 'QA test mövzusu');
  await page.fill('#f-description', 'Bu, QA testi üçün iyirmi simvoldan uzun olan izahdır.');
  await page.click('[data-next="2"]');
  await page.waitForSelector('.form-step[data-step="2"]:not([hidden])');
  check('Anonim icazəli kateqoriyada radio aktivdir', !(await page.locator('#f-type-anon').isDisabled()));
  await page.check('#f-type-anon');
  await sleep(200);
  const namedHidden = await page.locator('#named-fields').isHidden();
  check('Anonim seçimində əlaqə sahələri gizlənir', namedHidden);
  const anonNoteVisible = await page.locator('#anon-note').isVisible();
  check('Anonim qeydi görünür', anonNoteVisible);
  await page.check('#f-consent');
  await page.click('[data-next="3"]');
  await page.waitForSelector('.form-step[data-step="3"]:not([hidden])');
  const review = (await page.locator('#review-box').textContent()) || '';
  check('Yoxlama ekranı anonim göstərir', review.includes('Anonim'));

  // İzləmə tabları + e-poçt forması
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.click('#main-nav a[data-nav="track"]');
  await sleep(300);
  check('Təmiz URL: /track (hash yoxdur)', page.url().endsWith('/track'), page.url());
  await page.waitForSelector('#track-tabs');
  await page.click('[data-track-tab="email"]');
  await sleep(200);
  const emailVisible = await page.locator('#track-email').isVisible();
  check('İzləmə: e-poçt tabı işləyir', emailVisible);
  await page.fill('#track-email', 'bad-email');
  await page.click('#track-email-submit');
  const emailErr = (await page.locator('#track-email-error').textContent()) || '';
  check('İzləmə: yanlış e-poçt validasiyası', emailErr.trim().length > 0, emailErr);

  // Çatbot: sürətli sualın itməsi
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#chat-launcher');
  await page.click('#chat-launcher');
  await page.waitForSelector('#chat-panel:not([hidden])');
  await sleep(500);
  const before = await page.locator('#chat-suggestions .chat-suggestion').count();
  check('Çatbot: sürətli suallar var', before >= 4, String(before));
  await page.locator('#chat-suggestions .chat-suggestion').first().click();
  await sleep(500);
  const after = await page.locator('#chat-suggestions .chat-suggestion').count();
  check('Çatbot: basılan sual siyahıdan itdi', after === before - 1, `${before} -> ${after}`);

  // Tam ekran
  await page.click('#chat-fullscreen');
  await sleep(400);
  const fsBox = await page.locator('#chat-panel').boundingBox();
  const vp = page.viewportSize();
  check('Çatbot: tam ekran işləyir', Boolean(fsBox && fsBox.width >= vp.width - 2 && fsBox.height >= vp.height - 2), JSON.stringify(fsBox));
  await page.click('#chat-fullscreen');
  await sleep(300);

  // Sürükləmə (başlıqdan)
  const header = await page.locator('#chat-drag-handle').boundingBox();
  const panelBefore = await page.locator('#chat-panel').boundingBox();
  await page.mouse.move(header.x + header.width / 2, header.y + header.height / 2);
  await page.mouse.down();
  await page.mouse.move(header.x - 300, header.y + 40, { steps: 8 });
  await page.mouse.up();
  await sleep(300);
  const panelAfter = await page.locator('#chat-panel').boundingBox();
  check('Çatbot: sürükləyərək yerini dəyişmək işləyir', Boolean(panelBefore && panelAfter && Math.abs(panelBefore.x - panelAfter.x) > 100), JSON.stringify({ b: panelBefore.x, a: panelAfter.x }));

  // Ölçü dəyişmə
  const handle = await page.locator('#chat-resize-handle').boundingBox();
  const sizeBefore = await page.locator('#chat-panel').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + 120, handle.y - 80, { steps: 8 });
  await page.mouse.up();
  await sleep(300);
  const sizeAfter = await page.locator('#chat-panel').boundingBox();
  check('Çatbot: ölçünü dəyişmək işləyir', Boolean(sizeBefore && sizeAfter && (sizeAfter.width !== sizeBefore.width || sizeAfter.height !== sizeBefore.height)), JSON.stringify({ w1: sizeBefore.width, w2: sizeAfter.width, h1: sizeBefore.height, h2: sizeAfter.height }));

  check('JS xətası yoxdur (public sonu)', errors.length === 0, errors.slice(0, 4).join(' | '));

  // Admin: giriş
  const admin = await ctx.newPage();
  const adminErrors = [];
  admin.on('pageerror', (e) => adminErrors.push(e.message));
  admin.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) adminErrors.push(`console: ${m.text()}`); });
  await admin.goto(`${BASE}/admin.html`, { waitUntil: 'domcontentloaded' });
  await admin.waitForSelector('#login-screen:not([hidden])', { timeout: 8000 });
  check('Admin: giriş ekranı görünür', true);

  await admin.fill('#login-user', 'torrent');
  await admin.fill('#login-pass', 'wrong');
  await admin.click('#login-submit');
  await sleep(600);
  const loginErr = (await admin.locator('#login-error').textContent()) || '';
  check('Admin: yanlış şifrə rədd olunur', loginErr.trim().length > 0, loginErr);

  await admin.fill('#login-user', 'torrent');
  await admin.fill('#login-pass', process.env.ADMIN_PASSWORD);
  await admin.click('#login-submit');
  await admin.waitForSelector('#admin-app:not([hidden])', { timeout: 8000 });
  check('Admin: torrent / [ADMIN_PASSWORD] ilə giriş işləyir', true);

  await admin.click('[data-admin-nav="appeals"]');
  await admin.waitForSelector('#a-due', { timeout: 5000 });
  const dueOpts = await admin.locator('#a-due option').count();
  const sortText = (await admin.locator('#a-sort').textContent()) || '';
  check('Admin: son tarix filtri var', dueOpts >= 5, String(dueOpts));
  check('Admin: son tarix sıralaması var', sortText.includes('Son tarix (ən yaxın)'));

  // Admin dil və tema
  await admin.click('#admin-lang-select-top [data-lang-option="en"]');
  await sleep(300);
  const adminTitle = (await admin.locator('#admin-view-title').textContent()) || '';
  check('Admin: dil dəyişmə işləyir (EN)', adminTitle.includes('Appeals'), adminTitle);

  check('Admin: JS xətası yoxdur', adminErrors.length === 0, adminErrors.slice(0, 3).join(' | '));

  await browser.close();
} catch (err) {
  failures += 1;
  console.log('FAIL  QA exception:', err.message);
} finally {
  server.kill('SIGKILL');
}
process.exit(failures ? 1 : 0);
