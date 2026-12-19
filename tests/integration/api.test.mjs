import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {scryptSync} from 'node:crypto'
import {createServer} from 'node:http'
process.env.NODE_ENV='test'
process.env.BDU_TEST_STORAGE='memory'
process.env.VAULT_KEY='1'.repeat(64)
const pass='local-test-password-only-123'
const salt='1'.repeat(32),password_hash=salt+':'+scryptSync(pass,salt,64).toString('hex')
process.env.ADMIN_ACCOUNTS_JSON=JSON.stringify([{id:'owner',role:'super_admin',units:[],password_hash},{id:'library',role:'department',units:['Elmi Kitabxana'],password_hash},{id:'finance',role:'department',units:['Maliyyə və mühasibatlıq şöbəsi'],password_hash}])
const {app,scanEscalations}=await import('../../server/index.mjs')
const {get,keyOf,save}=await import('../../server/vault.mjs')
let server,base,created,ownerCookie,libraryCookie,financeCookie
before(async()=>{server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));base='http://127.0.0.1:'+server.address().port})
after(()=>server?.close())
const post=(url,body,cookie)=>fetch(base+url,{method:'POST',headers:{...(body instanceof FormData?{}:{'content-type':'application/json'}),...(cookie?{cookie}:{})},body:body instanceof FormData?body:JSON.stringify(body)})
const form=(bad=false)=>{const fd=new FormData;fd.set('payload',JSON.stringify({subject:'Kitabxana test müraciəti',description:'Bu yalnız avtomatlaşdırılmış lokal sınaq müraciətidir.',category:'kitabxana',anonymous:true,consent:true,priority:'normal'}));fd.append('files',new Blob([bad?'fake':'%PDF-1.4'],{type:'application/pdf'}),'test.pdf');return fd}
test('reject fake PDF before write',async()=>assert.equal((await post('/api/create',form(true))).status,400))
test('create encrypted test ticket, return private access key without hash',async()=>{const r=await post('/api/create',form());assert.equal(r.status,201);created=await r.json();assert.match(created.appeal.code,/^BDU-\d{4}-[A-F0-9]{20}$/);assert.match(created.accessKey,/^[A-F0-9]{32}$/);assert.equal(created.appeal.access_hash,undefined);assert.equal(created.appeal.owner_id,undefined)})
test('tracking/file/message protected by private key',async()=>{const code=created.appeal.code;assert.equal((await post('/api/track',{code})).status,403);assert.equal((await post('/api/file',{code,index:0})).status,403);assert.equal((await post('/api/message',{code,text:'Test note'})).status,403);const accessKey=created.accessKey;assert.equal((await post('/api/track',{code,accessKey})).status,200);assert.equal(await (await post('/api/file',{code,accessKey,index:0})).text(),'%PDF-1.4');assert.equal((await post('/api/message',{code,accessKey,text:'Test note'})).status,200)})
test('named admins, server-side department scope, audit; no unauthenticated list',async()=>{assert.equal((await fetch(base+'/desk/list')).status,401);for(const id of ['owner','library','finance']){const r=await post('/desk/login',{username:id,password:pass});assert.equal(r.status,200);const c=r.headers.get('set-cookie').split(';')[0];if(id==='owner')ownerCookie=c;if(id==='library')libraryCookie=c;if(id==='finance')financeCookie=c}
const rows=await (await fetch(base+'/desk/list',{headers:{cookie:libraryCookie}})).json();assert.equal(rows.length,1);assert.equal((await (await fetch(base+'/desk/list',{headers:{cookie:financeCookie}})).json()).length,0);assert.equal((await fetch(base+'/desk/staff',{headers:{cookie:libraryCookie}})).status,403);assert.equal((await fetch(base+'/desk/staff',{headers:{cookie:ownerCookie}})).status,200);
const a=rows[0];assert.equal((await post('/desk/update',{code:a.code,status:'resolved',version:a.updated_at,text:'Test'},financeCookie)).status,403);assert.equal((await post('/desk/file',{code:a.code,index:0},financeCookie)).status,403);assert.equal((await post('/desk/file',{code:a.code,index:0},libraryCookie)).status,200);const res=await post('/desk/update',{code:a.code,status:'resolved',version:a.updated_at,text:'Sınaq cavabı'},libraryCookie);assert.equal(res.status,200);const changed=await res.json();assert.ok(changed.history.some(x=>x.actor_id==='library'));assert.equal((await post('/desk/update',{code:a.code,status:'new',version:a.updated_at},libraryCookie)).status,409);const track=await (await post('/api/track',{code:a.code,accessKey:created.accessKey})).json();assert.equal(track.status,'resolved');assert.ok(track.history.every(x=>x.actor_id===undefined));assert.equal((await post('/api/rate',{code:a.code,accessKey:created.accessKey,rating:5})).status,200)})
test('anonymous cannot request account tickets; logout invalidates cookie',async()=>{assert.equal((await post('/api/mine',{})).status,401);assert.equal((await post('/desk/logout',{},ownerCookie)).status,200);assert.equal((await fetch(base+'/desk/list',{headers:{cookie:ownerCookie}})).status,401)})

test('verified account ownership with isolated Auth mock',async()=>{
  const auth=createServer((req,res)=>{
    const id=req.headers.authorization==='Bearer owner-token'?'test-owner':req.headers.authorization==='Bearer other-token'?'test-other':null
    res.writeHead(id?200:401,{'content-type':'application/json'})
    res.end(JSON.stringify(id?{id,email:'synthetic@example.test',email_confirmed_at:'2026-01-01'}:{}))
  })
  await new Promise(r=>auth.listen(0,'127.0.0.1',r))
  process.env.SUPABASE_URL='http://127.0.0.1:'+auth.address().port
  try{
    const fd=new FormData
    fd.set('payload',JSON.stringify({subject:'Hesab sahibi testi',description:'Sınaq hesabı ilə göndərilən lokal müraciət.',category:'kitabxana',anonymous:false,consent:true,priority:'normal',full_name:'Sınaq İstifadəçi',email:'synthetic@example.test'}))
    const answer=await fetch(base+'/api/create',{method:'POST',headers:{authorization:'Bearer owner-token'},body:fd})
    assert.equal(answer.status,201)
    const {appeal}=await answer.json()
    const mine=async token=>await fetch(base+'/api/mine',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:'{}'})
    assert.equal((await (await mine('owner-token')).json()).appeals[0].code,appeal.code)
    assert.equal((await (await mine('other-token')).json()).appeals.length,0)
    assert.equal((await mine('invalid-token')).status,401)
    const getTrack=token=>fetch(base+'/api/track',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({code:appeal.code})})
    assert.equal((await getTrack('owner-token')).status,200)
    assert.equal((await getTrack('other-token')).status,403)
    const row=await get(keyOf(appeal.code));row.sla_due_at='2020-01-01T00:00:00Z';await save(row,true)
    await scanEscalations();await scanEscalations()
    const updated=await get(keyOf(appeal.code))
    assert.ok(updated.escalated_at)
    assert.equal(updated.history.filter(x=>x.type==='sla_escalated').length,1)
  }finally{auth.close();delete process.env.SUPABASE_URL}
})
