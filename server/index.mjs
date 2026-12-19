import {analyse,forecast} from '../public/js/intelligence.js'
import {notify,pushKey,validSubscription} from './push.mjs'
import express from 'express'
import multer from 'multer'
import {rateLimit} from 'express-rate-limit'
import {randomBytes,timingSafeEqual} from 'node:crypto'
import {hashAccess,newAccessKey,canAccess,canManage,publicTicket,verifyPassword,staffRoster,fileIsAllowed,slaDue,slaState} from './security.mjs'
import {fileURLToPath} from 'node:url'
import {validateAppeal,getCategory} from '../public/js/utils.js'
import {CONFIG} from '../public/js/config.js'
import {categoryUnitCanonical,STATUS_ORDER} from '../public/js/constants.js'
import {get,keyOf,list,save,saveFile,readFile} from './vault.mjs'

const app=express()
const password=Buffer.from(process.env.ADMIN_PASSWORD||'')
const roster=staffRoster(process.env.ADMIN_ACCOUNTS_JSON)
if(!roster.length&&(password.length<20||process.env.REQUIRE_NAMED_ADMINS==='1'))throw Error('Configure ADMIN_ACCOUNTS_JSON (or transitional ADMIN_PASSWORD)')
const allowLegacy=process.env.ALLOW_LEGACY_CODE_ACCESS==='1'
const clock=()=>Date.now()
async function verifiedUser(req){
  const bearer=req.get('authorization')
  if(!bearer?.startsWith('Bearer ')||bearer.length>5000)return null
  try{
    const response=await fetch((process.env.SUPABASE_URL||CONFIG.supabase.url)+'/auth/v1/user',{headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY||CONFIG.supabase.publishableKey,authorization:bearer},signal:AbortSignal.timeout(6000)})
    if(!response.ok)return null
    const user=await response.json()
    return user.id&&user.email_confirmed_at?user:null
  }catch{return null}
}
const origin=process.env.PORTAL_ORIGIN||'https://bdu-muraciet-fsjm.onrender.com'
const error=(status,message)=>Object.assign(new Error(message),{status,expose:true})
const limit=(n,minutes)=>rateLimit({windowMs:minutes*60000,limit:n,message:{error:'Çoxlu cəhd oldu. Bir az sonra yenidən yoxla.'}})
const upload=multer({limits:{files:3,fileSize:CONFIG.limits.attachmentMaxBytes,fields:1,fieldSize:40000}}).array('files',3)
app.disable('x-powered-by')
app.set('trust proxy',1)
app.use((req,res,next)=>{
  res.set({'X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Strict-Transport-Security':'max-age=31536000','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
  if(req.path.startsWith('/api/') && req.get('origin')===origin){
    res.set({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type, authorization'})
    if(req.method==='OPTIONS')return res.sendStatus(204)
  }
  if(req.method==='POST' && !req.is('application/json') && !(req.path==='/api/create' && req.is('multipart/form-data')))return res.sendStatus(415)
  next()
})
app.use(express.json({limit:'48kb'}))
app.get('/health',(_,res)=>res.json({ok:true,version:'4.0.0'}))
app.use(express.static(fileURLToPath(new URL('./panel/',import.meta.url))))
for(const dir of ['css','img','fonts','webfonts'])app.use('/'+dir,express.static(fileURLToPath(new URL('../public/'+dir+'/',import.meta.url))))
app.get('/workflow.js',(_,res)=>res.sendFile(fileURLToPath(new URL('../public/js/workflow.js',import.meta.url))))
app.get('/intelligence.js',(_,res)=>res.sendFile(fileURLToPath(new URL('../public/js/intelligence.js',import.meta.url))))
const visible=a=>publicTicket(a)
const staffVisible=a=>({...publicTicket(a,{staff:true}),categoryName:getCategory(a.category).label,sla_state:slaState(a)})
const sessions=new Map()
const token=req=>req.headers.cookie?.match(/(?:^|; )desk=([a-f0-9]{64})/)?.[1]
app.post('/desk/login',limit(12,15),(req,res)=>{
  const supplied=String(req.body?.password||'')
  if(supplied.length>256)throw error(401,'Giriş məlumatları yanlışdır.')
  const username=String(req.body?.username||'').trim()
  const account=roster.find(a=>a.id===username)
  const legacy=!roster.length&&username==='admin'&&Buffer.byteLength(supplied)===password.length&&timingSafeEqual(Buffer.from(supplied),password)
  if(!legacy&&(!account||!verifyPassword(supplied,account.password_hash)))throw error(401,'Giriş məlumatları yanlışdır.')
  const staff=account?{id:account.id,role:account.role,units:account.units}:{id:'legacy-admin',role:'super_admin',units:[]}
  const id=randomBytes(32).toString('hex')
  const ttl=8*3600000
  for(const [key,session] of sessions)if(session.expires<=clock())sessions.delete(key)
  if(sessions.size>=2000)throw error(503,'Sessiya limiti.')
  sessions.set(id,{...staff,expires:clock()+ttl})
  res.cookie('desk',id,{httpOnly:true,secure:process.env.NODE_ENV!=='test',sameSite:'strict',maxAge:ttl,path:'/'}).json({ok:true,staff})
})
app.use('/desk',(req,res,next)=>{
  const staff=sessions.get(token(req))
  if(!staff||staff.expires<=clock())return res.status(401).json({error:'Panelə daxil ol.'})
  req.staff=staff
  next()
})
app.post('/desk/logout',(req,res)=>{sessions.delete(token(req));res.clearCookie('desk',{path:'/'}).json({ok:true})})
app.get('/desk/me',(req,res)=>res.json({id:req.staff.id,role:req.staff.role,units:req.staff.units}))
app.get('/desk/staff',(req,res)=>{
  if(req.staff.role!=='super_admin')throw error(403,'İcazə yoxdur.')
  res.json(roster.map(({id,role,units})=>({id,role,units})))
})
app.get('/desk/list',async(req,res)=>res.json((await list()).filter(a=>canManage(req.staff,a)).map(staffVisible)))
app.post('/api/mine',limit(40,1),async(req,res)=>{
  const user=await verifiedUser(req)
  if(!user)throw error(401,'Təsdiqlənmiş hesabına daxil ol.')
  const rows=(await list()).filter(a=>!a.anonymous&&canAccess(a,{user}))
  res.json({appeals:rows.map(visible)})
})
let forecastRows=[],forecastAt=0
async function estimate(ticket){if(Date.now()-forecastAt>300000){forecastRows=await list();forecastAt=Date.now()}return forecast(ticket,forecastRows)}
const now=()=>new Date().toISOString()
const event=(type,by,text,status,actor_id)=>({id:randomBytes(10).toString('hex'),type,by,text,status,actor_id,at:now()})
app.post('/api/create',limit(20,15),upload,async(req,res)=>{
  let data
  try{data=JSON.parse(req.body.payload)}catch{throw error(400,'Məlumatı yoxla.')}
  if(!data || typeof data.anonymous!=='boolean'||data.consent!==true)throw error(400,'Razılıq tələb olunur.')
  const ticket={anonymous:data.anonymous}
  for(const k of ['subject','description','category','priority','faculty','study_level','due_date','full_name','email','phone']){
    ticket[k]=String(data[k]??'').trim()
    if(k!=='description'&&ticket[k].length>256)throw error(400,'Sahə həddən artıq uzundur.')
  }
  if(ticket.anonymous)ticket.full_name=ticket.email=ticket.phone=''
  const ai=analyse(ticket.subject+' '+ticket.description)
  for(const k of ['block','floor'])ticket[k]=/^[1-9]\d?$/.test(data[k])?String(data[k]):ai[k]
  ticket.hazard=ai.hazard
  if(ticket.hazard)ticket.priority='critical'
  const check=validateAppeal({...ticket,consent:true},CONFIG.limits)
  if(!check.valid)throw error(400,Object.values(check.errors)[0])
  const user=ticket.anonymous?null:await verifiedUser(req)
  if(user&&ticket.email&&user.email.toLowerCase()===ticket.email.toLowerCase())ticket.owner_id=user.id
  const accessKey=newAccessKey()
  ticket.access_hash=hashAccess(accessKey)
  ticket.sla_due_at=slaDue(ticket.priority)
  const code='BDU-'+new Date().getFullYear()+'-'+randomBytes(10).toString('hex').toUpperCase()
  const files=req.files||[]
  if(files.some(f=>!CONFIG.limits.attachmentTypes.includes(f.mimetype)||!fileIsAllowed(f.buffer,f.mimetype)))throw error(400,'Fayl formatını və ölçüsünü yoxla.')
  const attachments=await Promise.all(files.map(async(f,i)=>{
    await saveFile(code,i,f.buffer)
    return {name:Buffer.from(f.originalname,'latin1').toString('utf8').slice(0,200),size:f.size,path:code+'/'+i}
  }))
  const at=now()
  Object.assign(ticket,{code,id:code,created_at:at,updated_at:at,status:'new',direction:categoryUnitCanonical(ticket.category),attachments,history:[event('created','system','Müraciət qeydə alındı.')]})
  try{ticket.estimate=await estimate(ticket)}catch{ticket.estimate=null}
  await save(ticket)
  res.status(201).json({appeal:visible(ticket),accessKey})
})
async function find(code){
  if(!/^BDU-\d{4}-[A-F0-9]{20}$/.test(String(code)))throw error(404,'Kodu yoxla.')
  const ticket=await get(keyOf(code))
  if(!ticket)throw error(404,'Müraciət tapılmadı.')
  return ticket
}
app.use('/api',limit(180,1))
async function authorize(req,ticket){
  if(req.staff){if(!canManage(req.staff,ticket))throw error(403,'İcazə yoxdur.');return}
  if(canAccess(ticket,{accessKey:req.body?.accessKey,allowLegacy}))return
  const user=await verifiedUser(req)
  if(!canAccess(ticket,{user,accessKey:req.body?.accessKey,allowLegacy}))throw error(403,'Məxfi açarı daxil et və ya təsdiqlənmiş hesabına daxil ol.')
}
app.post('/api/track',async(req,res)=>{const ticket=await find(req.body.code);await authorize(req,ticket);res.json(visible(ticket))})
async function download(req,res){
  const {code,index}=req.body
  const ticket=await find(code)
  await authorize(req,ticket)
  if(!Number.isInteger(index)||!ticket.attachments[index])throw error(404,'Fayl tapılmadı.')
  const bytes=await readFile(code,index)
  if(!bytes)throw error(404,'Fayl yoxdur.')
  res.attachment('file').type('application/octet-stream').send(bytes)
}
app.post('/api/file',download)
app.post('/desk/file',download)
// Serialize changes to each ticket on the single free instance.
const locks=new Map()
async function change(req,res,admin,operation="message"){
  const {code,status,version}=req.body||{}
  const text=String(req.body.text||'').trim()
  if(text.length>5000||(!admin&&operation==="message"&&text.length<5))throw error(400,'Mətnin uzunluğunu yoxla.')
  const task=(locks.get(code)||Promise.resolve()).catch(()=>{}).then(async()=>{
    const ticket=await find(code)
    await authorize(req,ticket)
    if(operation==='subscribe'){
      const sub=req.body.subscription
      if(!validSubscription(sub)||!pushKey)throw error(400,'Bildiriş ünvanı dəstəklənmir.')
      ticket.subscriptions=(ticket.subscriptions||[]).filter(s=>s.endpoint!==sub.endpoint)
      if(req.body.enabled)ticket.subscriptions=[...ticket.subscriptions.slice(-3),{endpoint:sub.endpoint,keys:{auth:sub.keys.auth,p256dh:sub.keys.p256dh}}]
      await save(ticket,true)
      return {ok:true}
    }
    if(operation==='rate'){
      if(ticket.status!=='resolved'||![1,2,3,4,5].includes(req.body.rating))throw error(400,'Qiyməti yoxla.')
      ticket.rating=req.body.rating
      ticket.feedback=text.slice(0,500)
    }else if(admin){
      if(version!==ticket.updated_at)throw error(409,'Müraciət yenilənib. Siyahını yenilə və yenidən aç.')
      if(req.body.cluster!==undefined){
        if(typeof req.body.cluster!=='string'||!/^(?:[a-z0-9-]{8,64})?$/.test(req.body.cluster))throw error(400,'Qrup yanlışdır.')
        ticket.cluster=req.body.cluster
        ticket.history.push(event('cluster','admin','Qruplaşdırma dəyişdi.',undefined,req.staff.id))
      }
      if(!STATUS_ORDER.includes(status))throw error(400,'Status yanlışdır.')
      if(status!==ticket.status){
        ticket.status=status
        ticket.history.push(event('status','admin','',status,req.staff.id))
      }else if(!text&&req.body.cluster===undefined)throw error(400,'Cavab yaz və ya statusu dəyiş.')
    }
    if(!admin&&operation==='message'&&analyse(text).hazard){ticket.hazard=true;ticket.priority='critical';ticket.sla_due_at=new Date(Math.min(Date.parse(ticket.sla_due_at)||Infinity,Date.parse(slaDue('critical')))).toISOString()}
    if(text&&operation==='message')ticket.history.push(event(admin?'reply':'user_message',admin?'admin':'user',text,undefined,req.staff?.id))
    ticket.updated_at=now()
    await save(ticket,true)
    if(admin&&(text||req.body.cluster===undefined))notify(ticket)
    return admin?staffVisible(ticket):visible(ticket)
  })
  locks.set(code,task)
  try{res.json(await task)}finally{if(locks.get(code)===task)locks.delete(code)}
}
app.post('/api/push-key',(_,res)=>res.json({key:pushKey}))
app.post('/api/subscribe',limit(20,10),(req,res)=>change(req,res,false,'subscribe'))
app.post('/api/rate',limit(20,10),(req,res)=>change(req,res,false,'rate'))
app.post('/desk/update',(req,res)=>change(req,res,true))
app.post('/api/message',limit(30,10),(req,res)=>change(req,res,false))
app.use((err,req,res,next)=>{
  const status=err instanceof multer.MulterError?400:err.status||503
  if(status>=500)console.error(err.name,err.message.slice(0,90))
  res.status(status).json({error:status<500&&err.expose?err.message:'Əməliyyat alınmadı. Yenidən yoxla.'})
})
let scanning=false
async function scanEscalations(){
  if(scanning)return
  scanning=true
  try{
    for(const row of await list()){
      if(row.escalated_at || slaState(row)!=='overdue')continue
      const task=(locks.get(row.code)||Promise.resolve()).catch(()=>{}).then(async()=>{
        const ticket=await find(row.code)
        if(ticket.escalated_at || slaState(ticket)!=='overdue')return
        ticket.escalated_at=now()
        ticket.history.push(event('sla_escalated','system','Baxılma müddəti keçib. İdarəetmə panelində diqqət tələb edir.'))
        ticket.updated_at=now()
        await save(ticket,true)
      })
      locks.set(row.code,task)
      try{await task}catch(err){console.error('SLA scan failed',err.name)}finally{if(locks.get(row.code)===task)locks.delete(row.code)}
    }
  }finally{scanning=false}
}
export {app,scanEscalations}
if(process.env.NODE_ENV!=='test'){
  const server=app.listen(process.env.PORT||3090,'0.0.0.0')
  server.requestTimeout=45000;server.headersTimeout=10000
  const scan=()=>scanEscalations().catch(err=>console.error('SLA scan failed',err.name))
  scan()
  setInterval(scan,15*60000).unref()
}
