import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAppeal, validateStep, generateAppealCode, normalizeAppealCode, sanitizeFilename,
  toCsv, computeStats, searchKnowledge, getCategory, filterAppeals, sortAppeals,
  sha256Fallback, sha256Hex, normalizeUrl
} from '../../public/js/utils.js';
import { KNOWLEDGE_BASE } from '../../public/js/knowledge.js';
import {
  CATEGORIES, CATEGORY_GROUPS, STATUSES, PROCESS_STAGES, getCategoriesByGroup
} from '../../public/js/constants.js';
import { normalizeTicketResponse } from '../../public/js/chatbot.js';

const base = {
  category: 'tedris', subject: 'Dərs cədvəli barədə sual',
  description: 'Bu, iyirmi simvoldan uzun olan test təsviridir.', consent: true,
  full_name: 'Ayan Məmmədova', email: 'ayan@example.com'
};

test('validateAppeal: düzgün məlumat keçir', () => {
  assert.equal(validateAppeal(base).valid, true);
});

test('validateAppeal: anonim üçün ad tələb olunmur', () => {
  const r = validateAppeal({ ...base, anonymous: true, full_name: '', email: '', phone: '' });
  assert.equal(r.valid, true);
});

test('validateAppeal: qısa təsvir rədd olunur', () => {
  const r = validateAppeal({ ...base, description: 'qısa' });
  assert.equal(r.valid, false);
  assert.ok(r.errors.description);
});

test('validateAppeal: razılıq yoxdursa xəta', () => {
  const r = validateAppeal({ ...base, consent: false });
  assert.equal(r.valid, false);
  assert.ok(r.errors.consent);
});

test('validateStep: 3 addımlı ayrım', () => {
  const step1 = validateStep(1, { category: 'tedris', subject: 'Mövzu testi', description: 'On sözdən uzun olan izah buraya yazılır.' });
  assert.equal(step1.valid, true);
  const step2 = validateStep(2, { ...base, full_name: '' });
  assert.equal(step2.valid, false);
  assert.ok(step2.errors.full_name);
  const step3 = validateStep(3, { ...base, consent: false });
  assert.equal(step3.valid, false);
  assert.ok(step3.errors.consent);
});

test('kod generasiyası formatı', () => {
  const code = generateAppealCode(2026);
  assert.match(code, /^BDU-2026-[A-Z2-9]{6}$/);
  assert.equal(normalizeAppealCode(' bdu-2026-abc123 '), 'BDU-2026-ABC123');
});

test('sanitizeFilename təhlükəsizdir', () => {
  assert.equal(sanitizeFilename('../../etc/passwd..txt'), 'passwd.txt');
  assert.ok(!sanitizeFilename('a b/c.pdf').includes('/'));
});

test('toCsv: başlıq və sətir sayı', () => {
  const csv = toCsv([{ code: 'BDU-2026-ABC123', subject: '=1+1', status: 'new', category: 'tedris', created_at: '2026-01-01T00:00:00Z', description: 'x' }]);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 2);
  assert.ok(csv.includes('Kod;'));
});

test('computeStats: saylar və statuslar', () => {
  const now = Date.now();
  const list = [
    { code: 'A', status: 'new', created_at: new Date(now).toISOString(), anonymous: true, category: 'tedris' },
    { code: 'B', status: 'resolved', created_at: new Date(now - 1000).toISOString(), updated_at: new Date(now).toISOString(), category: 'it', priority: 'high' }
  ];
  const s = computeStats(list, now);
  assert.equal(s.total, 2);
  assert.equal(s.byStatus.new, 1);
  assert.equal(s.byStatus.resolved, 1);
  assert.equal(s.anonymous, 1);
  assert.equal(s.named, 1);
});

test('bilik bazası axtarışı mənbə tapır', () => {
  const hits = searchKnowledge('kitabxana fondu neçə kitab', KNOWLEDGE_BASE, 4);
  assert.ok(hits.length > 0);
  assert.ok(hits[0].item.id.startsWith('library'));
});

test('kateqoriyalar və statuslar sabitləri', () => {
  assert.ok(CATEGORIES.some((c) => c.id === 'tedris'));
  assert.ok(STATUSES.resolved);
  assert.ok(getCategory('nonexistent').unit);
  const f = filterAppeals([{ code: 'X', status: 'new', subject: 'test' }], { status: 'new' });
  assert.equal(f.length, 1);
  assert.equal(sortAppeals([{ created_at: '2026-01-01T00:00:00Z' }, { created_at: '2026-02-01T00:00:00Z' }], 'newest')[0].created_at.slice(0, 7), '2026-02');
});

test('kateqoriyalar 6 qrupda tam əhatə olunur', () => {
  assert.equal(CATEGORY_GROUPS.length, 6);
  assert.equal(CATEGORIES.length, 23);
  for (const c of CATEGORIES) {
    assert.ok(CATEGORY_GROUPS.some((g) => g.id === c.group), `qrupu yoxdur: ${c.id}`);
  }
  const total = CATEGORY_GROUPS.reduce((sum, g) => sum + getCategoriesByGroup(g.id).length, 0);
  assert.equal(total, CATEGORIES.length);
});

test('proses mərhələləri statuslarla uyğundur', () => {
  assert.equal(PROCESS_STAGES.length, 4);
  for (const stage of PROCESS_STAGES) assert.ok(STATUSES[stage.status]);
});

test('sha256: fallback crypto.subtle ilə eyni nəticə verir', async () => {
  const text = 'torrent';
  assert.equal(
    sha256Fallback(text),
    'cad4058f8c157d4d98682319b31129b4a48d3bd2d7a563149338370c0785c381'
  );
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(sha256Fallback(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Fallback('a'.repeat(200)).length, 64);
});

test('normalizeUrl: sxem əlavə edir və sonluq / silir', () => {
  assert.equal(normalizeUrl('bdu-ai.onrender.com/'), 'https://bdu-ai.onrender.com');
  assert.equal(normalizeUrl('http://localhost:8000//'), 'http://localhost:8000');
  assert.equal(normalizeUrl(''), '');
});

test('/check-ticket cavabı normallaşdırılır', () => {
  const res = normalizeTicketResponse({
    is_duplicate: true,
    similarity_score: 0.61,
    message: 'Bu sorğu #1 nömrəli sorğu ilə oxşardır.',
    kb_answer: {
      found: true,
      answer: 'BDU-da 16 fakültə var.',
      source_title: 'BDU-nun tarixi',
      source_url: 'https://bsu.edu.az',
      category: 'Fakültələr'
    }
  });
  assert.equal(res.usedAI, true);
  assert.ok(res.text.includes('16 fakültə'));
  assert.equal(res.sources.length, 1);
  assert.equal(res.sources[0].url, 'https://bsu.edu.az');
  assert.equal(res.duplicate.isDuplicate, true);
  assert.equal(res.duplicate.similarity, 0.61);
});

test('/check-ticket: tapılmayan cavab yerli mətnlə qaytarılır', () => {
  const res = normalizeTicketResponse({ kb_answer: { found: false, answer: 'Bu barədə rəsmi bazada məlumat tapılmadı.' } });
  assert.equal(res.usedAI, true);
  assert.equal(res.sources.length, 0);
  assert.ok(res.text.includes('məlumat tapılmadı'));
});
