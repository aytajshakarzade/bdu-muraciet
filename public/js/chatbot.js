/**
 * BDU Müraciət Sistemi — çatbot məntiqi
 * ------------------------------------------------------------------
 * 1) Əsas yol: Brauzerdə işləyən statik AI mühərriki (ai_engine.js -> kb.json)
 * 2) İkinci yol: Xarici AI servisinə (ai_backend/app.py) POST /check-ticket sorğusu.
 * 3) Ehtiyat yol: Yerli bilik bazası (knowledge.js).
 *
 * Modul DOM-dan asılı deyil — Node testlərində birbaşa import olunur.
 */
import { KNOWLEDGE_BASE, KNOWLEDGE_CATEGORIES } from './knowledge.js';
import { searchKnowledge, normalizeText, normalizeUrl } from './utils.js';
import { t } from './i18n/index.js';

export const TICKET_ENDPOINT = '/check-ticket';

/** Sürətli sualların dillər üzrə açarları (cari dilə görə tərcümə olunur) */
const SUGGESTION_KEYS = [
  'chat.suggest.0', 'chat.suggest.1', 'chat.suggest.2',
  'chat.suggest.3', 'chat.suggest.4', 'chat.suggest.5'
];

/** Sürətli sualları cari dildə qaytarır */
export function getSuggestedQuestions() {
  return SUGGESTION_KEYS.map((key) => t(key));
}

/** Azərbaycanca sürətli suallar (uyğunluq üçün saxlanılıb) */
export const SUGGESTED_QUESTIONS = [
  'BDU-da neçə fakültə var?',
  'Elmi Kitabxananın fondu nə qədərdir?',
  'Müraciəti necə göndərə bilərəm?',
  'Anonim müraciət mümkündür?',
  'BDU ilə əlaqə ünvanı nədir?',
  'Müraciət statusları nə deməkdir?'
];

/** Mənbə siyahısını unikal edir */
export function collectSources(items) {
  const seen = new Set();
  const sources = [];
  for (const item of items || []) {
    const key = item.url || item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push({
      id: item.id,
      title: item.title,
      source: item.source || 'BDU rəsmi saytı',
      url: item.url || '',
      category: item.category
    });
  }
  return sources;
}

/** Bilik bazasında ən uyğun mənbələri tapır (yerli ehtiyat yol üçün). */
export function retrieveSources(query, { limit = 4 } = {}) {
  let hits = searchKnowledge(query, KNOWLEDGE_BASE, limit);
  if (!hits.length) {
    const q = normalizeText(query || '');
    const fallback = KNOWLEDGE_BASE.filter((item) => {
      const catLabel = normalizeText(KNOWLEDGE_CATEGORIES[item.category]?.label || '');
      return catLabel && q.includes(catLabel.split(' ')[0]);
    }).slice(0, limit);
    hits = fallback.map((item) => ({ item, score: 1 }));
  }
  return hits.map((h) => h.item);
}

/** Yerli bilik bazasından mənbəli cavab (AI servisi əlçatmadıqda). */
export function buildLocalAnswer(query, items) {
  if (!items.length) {
    return {
      text:
        'Bu suala dair rəsmi məlumat bazada tapılmadı. ' +
        'Sualı başqa sözlərlə verməyə çalışın, bsu.edu.az saytına baxın və ya «Müraciət göndər» bölməsindən müraciət göndərin.',
      sources: []
    };
  }

  const parts = [];
  if (items.length === 1) {
    parts.push(items[0].content);
  } else {
    parts.push('Sorğunuza uyğun məlumatlar:');
    items.forEach((item, i) => {
      parts.push(`${i + 1}. ${item.title} — ${item.content}`);
    });
  }
  parts.push('Mənbə: ' + [...new Set(items.map((i) => i.source))].join('; '));

  return {
    text: parts.join('\n\n'),
    sources: collectSources(items)
  };
}

/**
 * AI servisinə sorğu: POST {baseUrl}/check-ticket
 * @returns {Promise<object>} servisin JSON cavabı
 */
export async function callCheckTicket({ baseUrl, text, timeoutMs = 25000, fetchImpl }) {
  const doFetch = fetchImpl || fetch;
  const url = normalizeUrl(baseUrl);
  if (!url) throw Object.assign(new Error('AI servisinin ünvanı təyin edilməyib.'), { code: 'NO_URL' });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await doFetch(`${url}${TICKET_ENDPOINT}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: controller.signal
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw Object.assign(new Error('AI servisi vaxtında cavab vermədi.'), { code: 'TIMEOUT' });
    }
    throw Object.assign(new Error('AI servisinə qoşulmaq mümkün olmadı.'), { code: 'NETWORK' });
  }
  clearTimeout(timer);

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.detail || data?.error || data?.message || `HTTP ${res.status}`;
    throw Object.assign(new Error(String(msg)), { code: 'HTTP', status: res.status });
  }
  if (data?.error && !data?.kb_answer) {
    throw Object.assign(new Error(String(data.error)), { code: 'SERVICE_ERROR' });
  }
  return data;
}

/** /check-ticket cavabını tətbiqin gözlədiyi formata çevirir. */
export function normalizeTicketResponse(data) {
  const kb = data?.kb_answer || {};
  const sources = [];
  if (kb.found) {
    sources.push({
      id: kb.id || 'ai-kb', excerpt:kb.excerpt, locator:kb.locator, file:kb.file,
      title: kb.source_title || 'BDU bilik bazası',
      source: kb.source_title ? 'BDU rəsmi mənbəyi' : 'BDU bilik bazası',
      url: kb.source_url || '',
      category: kb.category || ''
    });
  }
  const note = kb.source_note ? `\n\nQeyd: ${kb.source_note}` : '';
  const text = data?.blocked
    ? (data.reason || kb.answer || 'Sorğu təhlükəsizlik qaydalarına görə bloklandı.')
    : `${kb.answer || ''}${note}`.trim() ||
      'Bu suala dair rəsmi məlumat tapılmadı. Zəhmət olmasa sualı başqa sözlərlə verməyə çalışın.';

  return {
    text,
    sources,
    usedAI: true,
    blocked: Boolean(data?.blocked),
    duplicate: {
      isDuplicate: Boolean(data?.is_duplicate),
      similarity: Number(data?.similarity_score || 0),
      message: data?.message || ''
    }
  };
}

/**
 * Vahid giriş nöqtəsi.
 * 1) Əvvəl brauzerdə işləyən statik AI mühərriki (ai_engine.js -> kb.json),
 * 2) Əgər o yoxdursa və baseUrl verilibsə, xarici AI servisi (POST /check-ticket),
 * 3) Əks halda yerli bilik bazası (knowledge.js).
 * @returns {Promise<{text, sources, usedAI, error, duplicate}>}
 */
export async function answerQuestion({ question, baseUrl = '', timeoutMs = 25000, fetchImpl, existingTickets = [] }) {
  // 1. Statik AI Engine (0 ms gecikmə, Render yuxu rejimi yoxdur)
  if (typeof window !== 'undefined' && typeof window.BDU_AI_CHECK === 'function') {
    try {
      const data = await window.BDU_AI_CHECK(question, existingTickets);
      const normalized = normalizeTicketResponse(data);
      return { ...normalized, usedAI: !data.local, topic: data.topic, error: null };
    } catch (err) {
      console.warn('BDU_AI_CHECK xətası:', err);
    }
  }

  // 2. Xarici backend AI servisi (əgər URL təyin edilibsə)
  const url = normalizeUrl(baseUrl);
  let error = null;

  if (url) {
    try {
      const data = await callCheckTicket({ baseUrl: url, text: question, timeoutMs, fetchImpl });
      const normalized = normalizeTicketResponse(data);
      return { ...normalized, error: null };
    } catch (err) {
      error = { code: err?.code || 'ERROR', message: err?.message || 'AI servisi xətası' };
    }
  }

  // 3. Yerli ehtiyat bilik bazası
  const items = retrieveSources(question, { limit: 4 });
  const local = buildLocalAnswer(question, items);
  return {
    ...local,
    usedAI: false,
    blocked: false,
    duplicate: { isDuplicate: false, similarity: 0, message: '' },
    error
  };
}

export { KNOWLEDGE_BASE, KNOWLEDGE_CATEGORIES };