// New tickets go through the server. Supabase Auth is used for account links only.
import { CONFIG } from './config.js'
import { getSupabase } from './supabase.js'
import { normalizeAppealCode, normalizeUrl } from './utils.js'

const base = 'https://bdu-muraciet-desk.onrender.com/api/'
export async function request(action,data) {
  const multipart=data instanceof FormData
  const result=await fetch(base+action,{
    method:'POST',
    headers:multipart?{}:{'Content-Type':'application/json'},
    body:multipart?data:JSON.stringify(data),
    credentials:'omit',
    referrerPolicy:'no-referrer'
  })
  if(!result.ok){
    const info=await result.json().catch(()=>({}))
    throw new Error(info.error||'Serverə qoşulmaq alınmadı. Bir az sonra yenidən yoxla.')
  }
  return action==='file'?result.blob():result.json()
}

export function createAppeal(payload,files) {
  const body=new FormData()
  body.set('payload',JSON.stringify(payload))
  for(const file of files)body.append('files',file)
  return request('create',body)
}

export const getAppeal=code=>request('track',{code:normalizeAppealCode(code)})
export async function verifyAppealAccess(code) {
  const appeal=await getAppeal(code)
  return {ok:true,appeal}
}
export const appendToAppeal=(code,{text})=>request('message',{code,text})
export async function downloadAttachment(path,name) {
  const [code,index]=path.split('/')
  const file=await request('file',{code,index:Number(index)})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

// Email alone is not proof of ownership. Only check links for the current user.
export async function searchAppealsByEmail(email){
  const client=getSupabase()
  const {data}=await client.auth.getUser()
  if(!data.user?.email_confirmed_at || data.user.email.toLowerCase()!==email.toLowerCase())
    throw Error('Həmin e-poçtla hesabına daxil ol və ya müraciət kodundan istifadə et.')
  const {appeals}=await listUserAppeals(data.user.id)
  return appeals.filter(a=>!a.anonymous && a.email.toLowerCase()===email.toLowerCase())
}

const userAppealsTable = () => CONFIG.supabase.tables.userAppeals;

function isMissingRelation(error) {
  const code = String(error?.code || '');
  return code === 'PGRST205' || code === '42P01' || /could not find the table|does not exist/i.test(String(error?.message || ''));
}

/** Müraciəti cari istifadəçinin hesabına bağlayır (giriş edilibsə). */
export async function linkAppealToUser(userId, code) {
  if (!userId || !code) return { ok: false };
  const sb = getSupabase();
  if (!sb) return { ok: false };
  const { error } = await sb
    .from(userAppealsTable())
    .upsert({ user_id: userId, appeal_code: normalizeAppealCode(code) }, { onConflict: 'user_id,appeal_code', ignoreDuplicates: true });
  if (error) return { ok: false, error };
  return { ok: true };
}

/** İstifadəçinin hesabına bağlı müraciət kodları. */
export async function listUserAppealCodes(userId) {
  if (!userId) return [];
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from(userAppealsTable())
    .select('appeal_code, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) {
    if (isMissingRelation(error)) return { missing: true, codes: [] };
    return [];
  }
  return (data || []).map((row) => normalizeAppealCode(row.appeal_code)).filter(Boolean);
}

/** İstifadəçinin müraciətlərini tam oxuyur (əvvəl kodlar, sonra JSON-lar). */
export async function listUserAppeals(userId) {
  const codes = await listUserAppealCodes(userId);
  if (codes && !Array.isArray(codes)) return { appeals: [], missing: Boolean(codes.missing) };
  if (!codes.length) return { appeals: [], missing: false };
  const appeals = [];
  for (const code of codes) {
    try {
      const appeal = await getAppeal(code);
      if (appeal) appeals.push(appeal);
    } catch {
      /* bir müraciət oxunmadısa davam et */
    }
  }
  appeals.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return { appeals, missing: false };
}

/* ------------------------------------------------------------------ */
/* Bu cihazda yadda saxlanan müraciətlər (sürətli izləmə)              */
/* ------------------------------------------------------------------ */

export function listSavedAppeals() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKeys.myAppeals);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list.filter((x) => x && typeof x.code === 'string' && x.code).map((x) => ({
          code: normalizeAppealCode(x.code),
          subject: x.subject || '',
          created_at: x.created_at || ''
        }))
      : [];
  } catch {
    return [];
  }
}

export function saveLocalAppeal({ code, subject = '', created_at = '' }) {
  if (!code) return;
  const list = listSavedAppeals().filter((x) => normalizeAppealCode(x.code) !== normalizeAppealCode(code));
  list.unshift({
    code: normalizeAppealCode(code),
    subject,
    created_at: created_at || new Date().toISOString()
  });
  try {
    localStorage.setItem(CONFIG.storageKeys.myAppeals, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* keç */
  }
}

export function removeLocalAppeal(code) {
  const target = normalizeAppealCode(code);
  const list = listSavedAppeals().filter((x) => normalizeAppealCode(x.code) !== target);
  try {
    localStorage.setItem(CONFIG.storageKeys.myAppeals, JSON.stringify(list));
  } catch {
    /* keç */
  }
}

/* ------------------------------------------------------------------ */
/* Sağlamlıq yoxlaması                                                 */
/* ------------------------------------------------------------------ */

export async function pingAi(baseUrl) {
  const url = normalizeUrl(baseUrl);
  if (!url) return { ok: false, error: 'Ünvan göstərilməyib.' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.ai.healthTimeoutMs);
  try {
    const res = await fetch(`${url}/`, { method: 'GET', signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = await res.json().catch(() => ({}));
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'Vaxt bitdi' : 'Qoşulmaq mümkün olmadı' };
  } finally {
    clearTimeout(timer);
  }
}
