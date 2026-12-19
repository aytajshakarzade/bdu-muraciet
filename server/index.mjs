import {analyse,forecast} from '../public/js/intelligence.js'
import {notify,pushKey,validSubscription} from './push.mjs'
import express from 'express'
import multer from 'multer'
import {rateLimit} from 'express-rate-limit'
import {randomBytes,timingSafeEqual} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {validateAppeal,getCategory} from '../public/js/utils.js'
import {CONFIG} from '../public/js/config.js'
import {categoryUnitCanonical,STATUS_ORDER} from '../public/js/constants.js'
import {get,keyOf,list,save,saveFile,readFile} from './vault.mjs'

const app=express()
const password=Buffer.from(process.env.ADMIN_PASSWORD||'')
if(password.length<20)throw Error('Missing ADMIN_PASSWORD')
const origin=process.env.PORTAL_ORIGIN||'https://bdu-muraciet-fsjm.onrender.com'
const error=(status,message)=>Object.assign(new Error(message),{status,expose:true})
const limit=(n,minutes)=>rateLimit({windowMs:minutes*60000,limit:n,message:{error:'Çoxlu cəhd oldu. Bir az sonra yenidən yoxla.'}})
const upload=multer({limits:{files:3,fileSize:CONFIG.limits.attachmentMaxBytes,fields:1,fieldSize:40000}}).array('files',3)
app.disable('x-powered-by')
app.set('trust proxy',1)
app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
  if(req.path.startsWith('/api/') && req.get('origin')===origin){
    res.set({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'})
    if(req.method==='OPTIONS')return res.sendStatus(204)
  }
  if(req.method==='POST' && !req.is('application/json') && !(req.path==='/api/create' && req.is('multipart/form-data')))return res.sendStatus(415)
  next()
})
app.use(express.json({limit:'48kb'}))
app.get('/health',(_,res)=>res.json({ok:true}))
app.use(express.static(fileURLToPath(new URL('./panel/',import.meta.url))))
for(const dir of ['css','img','fonts','webfonts'])app.use('/'+dir,express.static(fileURLToPath(new URL('../public/'+dir+'/',import.meta.url))))
app.get('/workflow.js',(_,res)=>res.sendFile(fileURLToPath(new URL('../public/js/workflow.js',import.meta.url))))
app.get('/intelligence.js',(_,res)=>res.sendFile(fileURLToPath(new URL('../public/js/intelligence.js',import.meta.url))))
const visible=({subscriptions, ...rest})=>rest
const sessions=new Map()
const token=req=>req.headers.cookie?.match(/(?:^|; )desk=([a-f0-9]{64})/)?.[1]
app.post('/desk/login',limit(12,15),(req,res)=>{
  const supplied=Buffer.from(String(req.body.password||''))
  if(supplied.length!==password.length||!timingSafeEqual(supplied,password))throw error(401,'Şifrə yanlışdır.')
  const id=randomBytes(32).toString('hex')
  const ttl=8*3600000
  for(const [key,end] of sessions)if(end<=Date.now())sessions.delete(key)
  sessions.set(id,Date.now()+ttl)
  res.cookie('desk',id,{httpOnly:true,secure:true,sameSite:'strict',maxAge:ttl}).json({ok:true})
})
app.use('/desk',(req,res,next)=>{
  if(!(sessions.get(token(req))>Date.now()))return res.status(401).json({error:'Panelə daxil ol.'})
  next()
})
app.post('/desk/logout',(req,res)=>{sessions.delete(token(req));res.clearCookie('desk').json({ok:true})})
app.get('/desk/list',async(_,res)=>res.json((await list()).map(a=>({...visible(a),categoryName:getCategory(a.category).label}))))
const now=()=>new Date().toISOString()
const event=(type,by,text,status)=>({id:randomBytes(10).toString('hex'),type,by,text,status,at:now()})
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
  const code='BDU-'+new Date().getFullYear()+'-'+randomBytes(10).toString('hex').toUpperCase()
  const files=req.files||[]
  if(files.some(f=>!CONFIG.limits.attachmentTypes.includes(f.mimetype)||!f.size))throw error(400,'Fayl formatını və ölçüsünü yoxla.')
  const attachments=await Promise.all(files.map(async(f,i)=>{
    await saveFile(code,i,f.buffer)
    return {name:Buffer.from(f.originalname,'latin1').toString('utf8').slice(0,200),size:f.size,path:code+'/'+i}
  }))
  const at=now()
  Object.assign(ticket,{code,id:code,created_at:at,updated_at:at,status:'new',direction:categoryUnitCanonical(ticket.category),attachments,history:[event('created','system','Müraciət qeydə alındı.')]})
  try{ticket.estimate=forecast(ticket,await list())}catch{ticket.estimate=null}
  await save(ticket)
  res.status(201).json({appeal:ticket})
})
async function find(code){
  if(!/^BDU-\d{4}-[A-F0-9]{20}$/.test(String(code)))throw error(404,'Kodu yoxla.')
  const ticket=await get(keyOf(code))
  if(!ticket)throw error(404,'Müraciət tapılmadı.')
  return ticket
}
app.use('/api',limit(180,1))
app.post('/api/track',async(req,res)=>res.json(visible(await find(req.body.code))))
app.post('/api/file',async(req,res)=>{
  const {code,index}=req.body
  const ticket=await find(code)
  if(!Number.isInteger(index)||!ticket.attachments[index])throw error(404,'Fayl tapılmadı.')
  const bytes=await readFile(code,index)
  if(!bytes)throw error(404,'Fayl yoxdur.')
  res.attachment('file').type('application/octet-stream').send(bytes)
})
// Serialize changes to each ticket on the single free instance.
const locks=new Map()
async function change(req,res,admin,operation="message"){
  const {code,status,version}=req.body
  const text=String(req.body.text||'').trim()
  if(text.length>5000||(!admin&&operation==="message"&&text.length<5))throw error(400,'Mətnin uzunluğunu yoxla.')
  const task=(locks.get(code)||Promise.resolve()).catch(()=>{}).then(async()=>{
    const ticket=await find(code)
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
      }
      if(!STATUS_ORDER.includes(status))throw error(400,'Status yanlışdır.')
      if(status!==ticket.status){
        ticket.status=status
        ticket.history.push(event('status','admin','',status))
      }else if(!text&&req.body.cluster===undefined)throw error(400,'Cavab yaz və ya statusu dəyiş.')
    }
    if(!admin&&operation==='message'&&analyse(text).hazard){ticket.hazard=true;ticket.priority='critical'}
    if(text&&operation==='message')ticket.history.push(event(admin?'reply':'user_message',admin?'admin':'user',text))
    ticket.updated_at=now()
    await save(ticket,true)
    if(admin&&(text||req.body.cluster===undefined))notify(ticket)
    return admin?{...visible(ticket),categoryName:getCategory(ticket.category).label}:visible(ticket)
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
app.listen(process.env.PORT||3090,'0.0.0.0')
