import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto'
import {CONFIG} from '../public/js/config.js'

const secret=Buffer.from(process.env.VAULT_KEY || '', 'hex')
if(secret.length!==32) throw Error('Missing VAULT_KEY')
const {bucket}=CONFIG.supabase
const url=(process.env.SUPABASE_URL||CONFIG.supabase.url).replace(/\/+$/,'')
const apikey=process.env.SUPABASE_PUBLISHABLE_KEY||CONFIG.supabase.publishableKey
const base=url+'/storage/v1/object/'
// Optional server-only access after applying supabase/desk-private.sql.
const testMode=process.env.NODE_ENV==='test' && process.env.BDU_TEST_STORAGE==='memory'
const storageKey=process.env.SUPABASE_SECRET_KEY||(process.env.ALLOW_LEGACY_PUBLIC_STORAGE==='1'?apikey:'')
if(!testMode&&!storageKey)throw Error('Missing server-only SUPABASE_SECRET_KEY')
const memory=new Map()
const folder='desk-v1'
const id=value=>createHmac('sha256',secret).update(value).digest('hex')
export const keyOf=code=>id('ticket:'+code)+'.json'
const fileName=(code,index)=>id('file:'+code+':'+index)+'.bin.json'
async function storage(path,options={}){
  if(testMode){
    const key=path.split('?')[0]
    if(path.startsWith('list/')){
      const {prefix,offset,limit}=JSON.parse(options.body)
      return [...memory.entries()].filter(([k])=>k.startsWith(bucket+'/'+prefix)).sort(([a],[b])=>a.localeCompare(b)).slice(offset,offset+limit).map(([k,v])=>({name:k.split('/').pop(),updated_at:v.updated_at}))
    }
    if(options.method==='POST'){
      if(memory.has(key)&&options.headers?.['x-upsert']!=='true')throw Error('duplicate')
      memory.set(key,{record:JSON.parse(options.body),updated_at:new Date().toISOString()+'-'+Math.random()})
      return {ok:true}
    }
    return memory.get(key)?.record||null
  }
  const r=await fetch(base+path,{...options,headers:{apikey:storageKey,...(storageKey.startsWith('eyJ')?{Authorization:'Bearer '+storageKey}:{}),'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(22000)})
  if(!r.ok){
    const err=await r.json().catch(()=>({}))
    if(r.status===404 || err.error==='not_found'||err.code==='NoSuchKey'||Number(err.statusCode)===404) return null
    throw Error('Storage '+r.status)
  }
  return r.json()
}
async function put(name,bytes,replace=false){
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',secret,iv)
  cipher.setAAD(Buffer.from(name))
  const data=Buffer.concat([cipher.update(bytes),cipher.final()])
  const body=JSON.stringify({v:1,blob:Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64')})
  const saved=await storage(bucket+'/'+folder+'/'+name,{method:'POST',headers:{'x-upsert':String(replace),'cache-control':'max-age=0'},body})
  if(!saved)throw Error('Storage write')
}
async function read(name){
  const record=await storage(bucket+'/'+folder+'/'+name+'?v='+Date.now())
  if(!record)return null
  const data=Buffer.from(record.blob,'base64')
  const decipher=createDecipheriv('aes-256-gcm',secret,data.subarray(0,12))
  decipher.setAAD(Buffer.from(name))
  decipher.setAuthTag(data.subarray(12,28))
  return Buffer.concat([decipher.update(data.subarray(28)),decipher.final()])
}
const cache=new Map()
let listCache=null, listCachedAt=0, listPromise=null, revision=0
export async function get(name){
  const data=await read(name)
  return data?JSON.parse(data.toString()):null
}
export async function save(ticket,replace=false){
  const name=keyOf(ticket.code)
  await put(name,Buffer.from(JSON.stringify(ticket)),replace)
  cache.delete(name)
  revision++;listCache=null
}
export const saveFile=(code,i,bytes)=>put(fileName(code,i),bytes)
export const readFile=(code,i)=>read(fileName(code,i))
export async function list(){
  if(listCache&&Date.now()-listCachedAt<30000)return listCache
  if(listPromise)return listPromise
  const start=revision
  listPromise=readList().then(rows=>{if(revision===start){listCache=rows;listCachedAt=Date.now()}return rows}).finally(()=>{listPromise=null})
  return listPromise
}
async function readList(){
  const rows=[]
  for(let offset=0;;offset+=100){
    const page=await storage('list/'+bucket,{method:'POST',body:JSON.stringify({prefix:folder+'/',limit:100,offset,sortBy:{column:'name',order:'asc'}})})
    if(!page) throw Error('Storage list')
    rows.push(...page.filter(x=>/^[a-f0-9]{64}\.json$/.test(x.name)))
    if(page.length<100)break
  }
  const tickets=[]
  for(let i=0;i<rows.length;i+=6){
    await Promise.all(rows.slice(i,i+6).map(async row=>{
      const prev=cache.get(row.name)
      const ticket=prev?.stamp===row.updated_at && prev ? prev.ticket : await get(row.name)
      if(ticket){
        cache.set(row.name,{stamp:row.updated_at,ticket})
        tickets.push(ticket)
      }
    }))
  }
  return tickets.sort((a,b)=>b.updated_at.localeCompare(a.updated_at))
}
