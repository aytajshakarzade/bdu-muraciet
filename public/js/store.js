// New tickets go through the server. Supabase Auth is used for account links only.
import { CONFIG } from './config.js'
import { getSupabase } from './supabase.js'
import { normalizeAppealCode, normalizeUrl } from './utils.js'
import { t } from './i18n/index.js'

const base = CONFIG.api.baseUrl.replace(/\/+$/,'')+'/api/'
const accessKeys=new Map()
let privateEpoch=0
export function rememberAccess(code,key){
  if(key&&/^[a-f0-9]{32}$/i.test(key))accessKeys.set(normalizeAppealCode(code),key.toUpperCase())
}
export function forgetAccess(code){accessKeys.delete(normalizeAppealCode(code))}
export function clearPrivateSession(){privateEpoch++;accessKeys.clear();try{sessionStorage.removeItem(CONFIG.storageKeys.myAppeals);sessionStorage.removeItem(CONFIG.storageKeys.draft)}catch{}}
async function authHeader(){
  const sb=getSupabase()
  if(!sb)return {}
  try{const {data}=await sb.auth.getSession();return data.session?.access_token?{Authorization:'Bearer '+data.session.access_token}:{}}catch{return {}}
}
export async function request(action,data) {
  const multipart=data instanceof FormData
  const auth=await authHeader()
  const payload=multipart?data:{...(data?.code&&accessKeys.has(normalizeAppealCode(data.code))?{accessKey:accessKeys.get(normalizeAppealCode(data.code))}:{}),...data}
  let result
  try{result=await fetch(base+action,{
    method:'POST',
    headers:multipart?auth:{'Content-Type':'application/json',...auth},
    body:multipart?payload:JSON.stringify(payload),
    signal:AbortSignal.timeout(45000),
    credentials:'omit',
    referrerPolicy:'no-referrer'
  })}catch{throw new Error(t('polish.network'))}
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
export async function verifyAppealAccess(code,key) {
  const supplied=String(key||'').trim().toUpperCase()
  if(supplied&&!/^[A-F0-9]{32}$/.test(supplied))throw new Error(t('polish.keyFormat'))
  const normalized=normalizeAppealCode(code)
  const epoch=privateEpoch
  const appeal=await request('track',{code:normalized,...(supplied?{accessKey:supplied}:{})})
  if(supplied&&epoch===privateEpoch)rememberAccess(normalized,supplied)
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
  if(!client)throw Error(t('track.email.error'))
  const {data}=await client.auth.getUser()
  if(!data.user?.email_confirmed_at || data.user.email.toLowerCase()!==email.toLowerCase())
    throw Error('Həmin e-poçtla hesabına daxil ol və ya müraciət kodundan istifadə et.')
  const {appeals}=await listUserAppeals(data.user.id)
  return appeals.filter(a=>!a.anonymous && a.email.toLowerCase()===email.toLowerCase())
}

// Account ownership is verified and resolved by the server, not browser-side inserts.
export async function listUserAppeals(userId) {
  if(!userId)return {appeals:[],missing:false}
  const {appeals}=await request('mine',{})
  return {appeals,missing:false}
}
/* ------------------------------------------------------------------ */
/* Bu cihazda yadda saxlanan müraciətlər (sürətli izləmə)              */
/* ------------------------------------------------------------------ */

export function listSavedAppeals() {
  try {
    const raw = sessionStorage.getItem(CONFIG.storageKeys.myAppeals);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list.filter((x) => x && typeof x.code === 'string' && x.code).map((x) => ({
          code: normalizeAppealCode(x.code),
          subject: '',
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
    subject:'',
    created_at: created_at || new Date().toISOString()
  });
  try {
    sessionStorage.setItem(CONFIG.storageKeys.myAppeals, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* keç */
  }
}

export function removeLocalAppeal(code) {
  const target = normalizeAppealCode(code);
  const list = listSavedAppeals().filter((x) => normalizeAppealCode(x.code) !== target);
  try {
    sessionStorage.setItem(CONFIG.storageKeys.myAppeals, JSON.stringify(list));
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
