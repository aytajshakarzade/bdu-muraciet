import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 3100;
const MOCK_AI_PORT = 8123;
const BASE = `http://127.0.0.1:${PORT}`;
const AI_URL = `http://127.0.0.1:${MOCK_AI_PORT}`;

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', 'public'], { stdio: 'ignore' });

/* Kiçik mock AI servisi: GET / və POST /check-ticket */
const mockAi = createServer((req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    return;
  }
  if (req.url === '/' && req.method === 'GET') {
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', kb_count: 488, tickets_count: 0 }));
    return;
  }
  if (req.url === '/check-ticket' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const text = (() => { try { return JSON.parse(body).text || ''; } catch { return ''; } })();
      const isDup = text.includes('təkrar');
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ticket_id: 1,
        is_duplicate: isDup,
        similarity_score: isDup ? 0.8 : 0.0,
        matched_ticket_id: isDup ? 1 : null,
        group_id: 'GRP-001',
        message: isDup ? 'Bu sorğu #1 nömrəli sorğu ilə oxşardır.' : 'Yeni unikal sorğu kimi qeydə alındı.',
        kb_answer: {
          found: true,
          confidence: 0.42,
          answer: 'BDU-da 16 fakültə fəaliyyət göstərir.',
          source_title: 'BDU-nun tarixi',
          source_url: 'https://bsu.edu.az',
          category: 'Fakültələr',
          source_note: 'Mətn, abzas 6'
        }
      }));
    });
    return;
  }
  res.writeHead(404, cors);
  res.end();
});

let failures = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
};

try {
  await new Promise((resolve) => mockAi.listen(MOCK_AI_PORT, '127.0.0.1', resolve));
  await sleep(800);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|net::/.test(m.text())) errors.push(`console: ${m.text()}`); });

  // 1) Ana səhifə
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#how-flow .flow-step', { timeout: 8000 });
  const flowSteps = await page.locator('#how-flow .flow-step').count();
  check('Ana səhifə: «necə işləyir» 4 mərhələ', flowSteps === 4, `${flowSteps}`);
  const aiNote = (await page.locator('#how-ai-note').textContent()) || '';
  check('Ana səhifə: AI çatbot qeydi', aiNote.includes('süni intellekt (AI) çatbotumuzdan dəstək alın'));
  const navText = (await page.locator('#main-nav').textContent()) || '';
  check('Ana səhifə: menyuda admin yoxdur', !/admin/i.test(navText));
  check('Ana səhifə: menyuda «Sorğu göndər»', navText.includes('Sorğu göndər'));
  check('Ana səhifə: universitet məlumatları bölməsi yoxdur', (await page.locator('#view-info').count()) === 0);
  check('Ana səhifə: köhnə kateqoriya kartları yoxdur', (await page.locator('#home-categories').count()) === 0);
  await page.click('#how-chat-btn');
  await page.waitForSelector('#chat-panel:not([hidden])');
  check('Ana səhifə: AI qeydindən çatbota keçid', true);
  await page.click('#chat-close');

  // 2) Forma (3 addım)
  await page.goto(`${BASE}/apply`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#apply-form', { timeout: 5000 });
  const stepperCount = await page.locator('#apply-stepper li').count();
  check('Form: 3 addımlıq stepper', stepperCount === 3, `${stepperCount}`);
  const optgroups = await page.locator('#f-category optgroup').count();
  check('Form: kateqoriyalar qruplarla', optgroups === 6, `${optgroups}`);

  await page.click('[data-next="2"]');
  const catErr = (await page.locator('#f-category-error').textContent()) || '';
  check('Form: boş addımda validasiya', catErr.trim().length > 0, catErr);

  await page.selectOption('#f-category', 'kitabxana');
  const routeVisible = await page.locator('#route-preview').isVisible();
  check('Form: yönləndirmə önizləməsi', routeVisible);
  await page.fill('#f-subject', `E2E test müraciəti ${Date.now()}`);
  await page.fill('#f-description', 'Bu avtomatik E2E test müraciətidir, zəhmət olmasa nəzərə almayın. Test məqsədilə yaradılıb.');
  await page.click('[data-next="2"]');
  await page.waitForSelector('.form-step[data-step="2"]:not([hidden])');

  // Əlaqə addımı: anonim (görünən açar düyməsinə kliklənir)
  await page.check('#f-type-anon');
  await sleep(200);
  const namedHidden = await page.locator('#named-fields').isHidden();
  check('Form: anonim seçimində əlaqə sahələri gizlənir', namedHidden);
  await page.check('#f-consent');
  await page.click('[data-next="3"]');
  await page.waitForSelector('.form-step[data-step="3"]:not([hidden])');
  const reviewText = (await page.locator('#review-box').textContent()) || '';
  check('Form: yoxlama ekranı anonim göstərir', reviewText.includes('Anonim'));

  await page.click('#submit-appeal');
  await page.waitForSelector('#apply-success:not([hidden])', { timeout: 25000 });
  const code = ((await page.locator('#success-code').textContent()) || '').trim();
  check('Form: göndərmə kodu', /^BDU-\d{4}-[A-Z0-9]{6}$/.test(code), code);

  // 3) İzləmə
  await page.goto(`${BASE}/track`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#saved-appeals:not([hidden])', { timeout: 5000 });
  const savedCount = await page.locator('#saved-list .saved-item').count();
  check('İzləmə: cihazda saxlanan müraciətlər görünür', savedCount >= 1, `${savedCount}`);

  await page.fill('#track-code', code);
  await page.click('#track-submit');
  await page.waitForSelector('#track-result:not([hidden])', { timeout: 20000 });
  const badge = ((await page.locator('#track-status-badge').textContent()) || '').trim();
  check('İzləmə: status göstərilir', badge === 'Yeni', badge);
  const processItems = await page.locator('#track-process .process-item').count();
  check('İzləmə: prosesin təfərrüatı (4 mərhələ)', processItems === 4, `${processItems}`);
  const processText = (await page.locator('#track-process').textContent()) || '';
  check('İzləmə: mərhələ təsvirləri var', processText.includes('Qeydiyyat') && processText.includes('Baxılma'));
  const keysText = (await page.locator('#track-keys').textContent()) || '';
  check('İzləmə: kod aşağıdakı blokda', keysText.includes(code));

  // 4) Çatbot: yerli rejim (AI ünvanı əlçatmazdır)
  await page.evaluate(() => localStorage.setItem('bdu_ai_url', 'http://127.0.0.1:9'));
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.click('#chat-launcher');
  await page.waitForSelector('#chat-panel:not([hidden])');
  await page.waitForFunction(() => /Yerli baza/.test(document.querySelector('#chat-mode-badge')?.textContent || ''), null, { timeout: 15000 });
  check('Çatbot: AI bağlı olduqda yerli rejim göstərilir', true);
  await page.fill('#chat-input', 'BDU-da neçə fakültə var?');
  await page.click('#chat-send');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg-bot:not(.chat-typing)').length >= 2, null, { timeout: 15000 });
  const localBotText = (await page.locator('.chat-msg-bot:not(.chat-typing)').last().textContent()) || '';
  check('Çatbot: yerli bazadan mənbəli cavab', localBotText.includes('Mənbə'), localBotText.slice(0, 90));

  // 5) Çatbot: AI servisi (mock /check-ticket)
  await page.evaluate((url) => localStorage.setItem('bdu_ai_url', url), AI_URL);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.click('#chat-launcher');
  await page.waitForFunction(() => /onlayn/.test(document.querySelector('#chat-mode-badge')?.textContent || ''), null, { timeout: 15000 });
  check('Çatbot: AI servisi onlayn göstərilir', true);
  await page.fill('#chat-input', 'BDU-da neçə fakültə var? təkrar');
  await page.click('#chat-send');
  await page.waitForFunction(() => document.querySelectorAll('.chat-msg-bot:not(.chat-typing)').length >= 2, null, { timeout: 15000 });
  const aiBotText = (await page.locator('.chat-msg-bot:not(.chat-typing)').last().textContent()) || '';
  check('Çatbot: /check-ticket cavabı göstərilir', aiBotText.includes('16 fakültə') && aiBotText.includes('AI servisindən cavab'), aiBotText.slice(0, 120));
  check('Çatbot: oxşarlıq qeydi', aiBotText.includes('oxşardır'));

  // 6) Admin
  const admin = await ctx.newPage();
  const adminErrors = [];
  admin.on('pageerror', (e) => adminErrors.push(e.message));
  admin.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) adminErrors.push(`console: ${m.text()}`); });
  await admin.goto(`${BASE}/admin.html`, { waitUntil: 'domcontentloaded' });
  // İdarəetmə panelinə giriş: istifadəçi adı "torrent", şifrə "[ADMIN_PASSWORD]"
  await admin.waitForSelector('#login-screen:not([hidden])', { timeout: 8000 });
  await admin.fill('#login-user', 'torrent');
  await admin.fill('#login-pass', process.env.ADMIN_PASSWORD);
  await admin.click('#login-submit');
  await admin.waitForSelector('#admin-app:not([hidden])', { timeout: 8000 });
  check('Admin: torrent / [ADMIN_PASSWORD] ilə girişedir', true);

  const asideBox = await admin.locator('.admin-side').boundingBox();
  const mainBox = await admin.locator('.admin-main').boundingBox();
  check('Admin: menyu sol tərəfdə sütundadır', Boolean(asideBox && mainBox && asideBox.x < mainBox.x && asideBox.y <= mainBox.y + 4), JSON.stringify({ x: asideBox?.x, mx: mainBox?.x }));

  await admin.waitForSelector('#kpi-grid .kpi', { timeout: 30000 });
  const kpiCount = await admin.locator('#kpi-grid .kpi').count();
  check('Admin: dashboard KPI', kpiCount >= 8, `${kpiCount}`);
  await admin.click('[data-admin-nav="appeals"]');
  await admin.fill('#a-search', code);
  await admin.waitForFunction((c) => document.querySelector('#appeals-tbody')?.textContent.includes(c), code, { timeout: 10000 });
  check('Admin: axtarış müraciəti tapır', true);
  await admin.click(`[data-appeal-row="${code}"]`);
  await admin.waitForSelector('#detail-content:not([hidden])', { timeout: 10000 });
  const detailText = (await admin.locator('#detail-fields').textContent()) || '';
  check('Admin: detal modalı', detailText.includes('E2E test'));

  // Ayarlar: AI ünvanı bölməsi
  await admin.keyboard.press('Escape');
  await admin.waitForSelector('#detail-modal', { state: 'hidden', timeout: 5000 });
  const settingsNav = await admin.locator('[data-admin-nav="settings"]').count();
  check('Admin: Ayarlar bölməsi yoxdur', settingsNav === 0);

  check('JS xətası yoxdur (public)', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('JS xətası yoxdur (admin)', adminErrors.length === 0, adminErrors.slice(0, 3).join(' | '));
  console.log(`CREATED_CODE=${code}`);
  await browser.close();
} catch (err) {
  failures += 1;
  console.log('FAIL  E2E exception:', err.message);
} finally {
  server.kill('SIGKILL');
  mockAi.close();
}
process.exit(failures ? 1 : 0);
