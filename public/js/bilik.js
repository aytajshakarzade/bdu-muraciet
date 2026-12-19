import {analyse,plain} from './intelligence.js'
import {getCategory,escapeHtml as esc} from './utils.js'
import {isAnonAllowed,getPriorityLabel} from './constants.js'
import {request,createAppeal,saveLocalAppeal} from './store.js'
import confetti from '/vendor/confetti.mjs'
const $=id=>document.getElementById(id)
const safety='Dərhal təhlükə varsa, təhlükəsiz yerə keç və 112-yə zəng et. Portal təcili yardım xidməti deyil.'
let api,pose='',talking=false,face='',blink=false,install,activeMic
let settings={}
try{settings=JSON.parse(localStorage.getItem('bilik-prefs')||'{}')||{}}catch{}
const reduced=()=>settings.still||matchMedia('(prefers-reduced-motion: reduce)').matches
const art=n=>n?'/img/poses/pose-'+n+'.webp':'/img/scholar.webp'
// Keep the current image visible until an alternate pose is loaded.
const poseImages=new Map()
function setArt(img,src,fallback){
 if(!img)return
 img.dataset.requestedArt=src
 if(img.getAttribute('src')===src)return
 if(!src.startsWith('/img/poses/')){img.src=src;return}
 let promise=poseImages.get(src)
 if(!promise){
   promise=new Promise(resolve=>{
     const preload=new Image()
     preload.onload=()=>resolve(true)
     preload.onerror=()=>resolve(false)
     preload.src=src
   })
   poseImages.set(src,promise)
 }
 promise.then(ok=>{
   if(img.dataset.requestedArt===src)img.src=ok?src:fallback
 })
}
function paint(){
 const img=document.querySelector('.scene-mascot img')||document.querySelector('.scholar img')
 const small=document.querySelector('.chat-avatar img')
 if(!img&&!small)return
 const n=reduced()?'':pose==='joy'?'joy':talking?Date.now()%380<190?'speak':'':blink?'sleep':pose==='thinking'?'up':face|| (document.documentElement.dataset.theme==='dark'?'sleep':'')
 if(img&&img.dataset.pose!==n){setArt(img,art(n),'/img/scholar.webp');img.dataset.pose=n}
 const src=pose==='thinking'||talking?art(n):'/img/buddy.webp'
 if(small&&small.dataset.requestedArt!==src)setArt(small,src,'/img/buddy.webp')
}
export function avatar(name){pose=name;paint()}
export function celebrate(){
 if(document.body.classList.contains('portal-workspace'))return
 avatar('joy')
 if(!reduced())confetti({particleCount:80,spread:80,origin:{y:.66},colors:['#7950e9','#ffb664','#61d6bb','#ed97bb']})
 const icon=document.createElement('img')
 icon.src='/img/scholar.webp';setArt(icon,art('joy'),'/img/scholar.webp');icon.className='cheer';icon.alt=''
 document.body.append(icon)
 setTimeout(()=>{icon.remove();avatar('')},2600)
}
function modal(html){
 const box=$('dialog-content')
 box.innerHTML=html
 $('bilik-dialog').showModal()
 return box
}
function preferences(){
 const choices={large:'Böyük mətn',contrast:'Yüksək kontrast',still:'Hərəkəti azalt',voice:'Cavabları səsləndir'}
 const box=modal('<h2>Görünüş və səs</h2>'+Object.entries(choices).map(([key,name])=>`<label class="pref">${name}<input type="checkbox" data-setting="${key}" ${settings[key]?'checked':''}></label>`).join('')+'<p>Mikrofonla “ana səhifə”, “yeni müraciət”, “müraciəti izlə” və ya “şəxsi kabinet” deyə bilərsən.</p><p>Səs tanıma brauzerin səs xidmətindən istifadə edə bilər. Şəxsi məlumatları diktə etmə.</p><h3>Tətbiqi quraşdır</h3>'+(install?'<button class="soft" id="install">BİLİK AI quraşdır</button>':'<p>Brauzer menyusundan “Əsas ekrana əlavə et” və ya “Quraşdır” seç. iPhone-da paylaş menyusundan istifadə et.</p>'))
 box.querySelectorAll('input').forEach(input=>input.onchange=()=>{
   settings[input.dataset.setting]=input.checked
   localStorage.setItem('bilik-prefs',JSON.stringify(settings))
   if(!settings.voice)window.speechSynthesis?.cancel()
   applySettings()
 })
 if($('install'))$('install').onclick=async()=>{await install.prompt();install=null;$('bilik-dialog').close()}
}
function applySettings(){
 for(const k of ['large','contrast','still'])document.documentElement.classList.toggle('bilik-'+k,!!settings[k])
 paint()
}
export function speak(text,manual=false){
 if(!manual&&!settings.voice)return
 const engine=window.speechSynthesis
 if(!engine)return api.toast('Bu brauzerdə səsləndirmə yoxdur.')
 if(engine.speaking){engine.cancel();talking=false;if(manual)return}
 const u=new SpeechSynthesisUtterance(text.replace(/\*+/g,''))
 u.lang='az-AZ'
 const az=engine.getVoices().find(v=>/^az/i.test(v.lang))
 if(az)u.voice=az
 u.onstart=()=>{talking=true}
 u.onend=()=>{talking=false;paint()}
 u.onerror=e=>{talking=false;if(!['interrupted','canceled'].includes(e.error))api.toast('Azərbaycan dili üçün səs dəstəyini yoxla.')}
 engine.speak(u)
}
function dictate(button){
 const Rec=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!Rec)return api.toast('Səs tanıma bu brauzerdə yoxdur. Mətni yaza bilərsən.')
 if(activeMic){activeMic.stop();return}
 if(!sessionStorage.getItem('voice-ok')){
   if(!confirm('Səs brauzerin tanıma xidmətində emal edilə bilər. Diktəni başlat?'))return
   sessionStorage.setItem('voice-ok','1')
 }
 window.speechSynthesis?.cancel()
 const r=new Rec()
 r.lang='az-AZ'
 r.onresult=e=>{
   const value=e.results[0][0].transcript
   const command=plain(value).replace(/[.!?]+$/,'')
   const path={'ana sehife':'home','yeni muraciet':'apply','muracieti izle':'track','sexsi kabinet':'account'}[command]
   if(typeof path==='string'){if($('chat-close').offsetWidth)$('chat-close').click();api.navigate(path);return}
   const field=$(button.dataset.input)
   field.value=value.slice(0,field.maxLength)
   field.focus()
   field.dispatchEvent(new Event('input',{bubbles:true}))
 }
 r.onerror=()=>api.toast('Səs tanınmadı. Mikrofon icazəsini və dili yoxla.')
 r.onend=()=>{button.classList.remove('listening');activeMic=null}
 try{r.start();activeMic=r;button.classList.add('listening')}catch{r.onerror()}
}
export function enrich(el,text,sources){
 const controls=document.createElement('div')
 controls.className='answer-buttons'
 const action=(title,icon,handler)=>{
   const b=document.createElement('button')
   b.type='button';b.className='soft';b.title=title;b.setAttribute('aria-label',title)
   b.innerHTML='<i class="fa-solid fa-'+icon+'"></i> '+(icon==='book-open'?title:'')
   b.onclick=handler; controls.append(b)
 }
 if(sources?.some(s=>s.excerpt))action('Mənbəyə bax','book-open',()=>{
   const html=sources.filter(s=>s.excerpt).map(s=>{
     const [excerpt,...notes]=s.excerpt.split(/\n+Mənbə — /)
     const url=/^https?:\/\//i.test(s.url)?s.url:''
     return `<h3>${esc(s.title||'BDU')}</h3><small>${esc([s.file,s.locator].filter(Boolean).join(' · ')||notes.join(' '))}</small><p class="extract"><mark>${esc(excerpt)}</mark></p>${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Orijinal səhifəni aç ↗</a>`:''}`
   }).join('')
   modal('<h2>Mənbədən çıxarış</h2><p>Bilik bazasında saxlanmış hissə</p>'+html)
 })
 action('Səsləndir və ya dayandır','volume-high',()=>speak(text,true))
 action('Cavabı kopyala','copy',async()=>{try{await navigator.clipboard.writeText(text);api.toast('Kopyalandı')}catch{api.toast('Mətni seçib kopyala.')}})
 el.append(controls)
}
export function draftFields(d){
 for(const k of ['category','subject','description','priority','block','floor']){
   const input=$('f-'+k);input.value=d[k]||''
   input.dispatchEvent(new Event(k==='category'?'change':'input',{bubbles:true}))
 }
 $('urgent').hidden=!d.hazard;$('urgent').textContent=d.hazard?safety:''
}
export function draftCard(d,edit){
 const c=getCategory(d.category),allow=isAnonAllowed(d.category)
 const card=document.createElement('section')
 card.className='smart chat-plan'
 card.innerHTML=`<b>Müraciət layihəsi</b><p>${esc(c.label)} · ${esc(getPriorityLabel(d.priority))}</p><p>${esc(c.unit)}</p>
 <label>Mövzu<input maxlength="120" value="${esc(d.subject)}"></label><label>Mətn<textarea maxlength="5000" rows="4">${esc(d.description)}</textarea></label>
 <button type="button" class="chat-more">Müraciət yarat →</button>
 ${allow?'<details><summary>Birbaşa anonim göndər</summary><label><input type="checkbox"> Məlumatların müraciətə baxılması üçün emalına razıyam.</label><button type="button" class="btn btn-primary">Təsdiqlə və göndər</button></details>':'<p>Bu kateqoriya üçün əlaqə məlumatları tələb olunur.</p>'}`
 const sync=()=>{
   d.subject=card.querySelector('input').value.trim();d.description=card.querySelector('textarea').value.trim()
   if(d.subject.length<5||d.description.length<20){api.toast('Mövzu ən azı 5, mətn 20 simvol olmalıdır.');return false}
   return true
 }
 card.querySelector('.chat-more').onclick=()=>{if(sync())edit()}
 if(allow)card.querySelector('details button').onclick=async e=>{
   const b=e.currentTarget
   if(!sync())return
   if(!card.querySelector('[type=checkbox]').checked)return api.toast('Razılığı təsdiqlə.')
   b.disabled=true
   try{
     const {appeal:a}=await createAppeal({...d,anonymous:true,consent:true},[])
     saveLocalAppeal(a)
     card.innerHTML='<b>Qeydə alındı</b><p>Kodu məxfi saxla.</p><code>'+esc(a.code)+'</code><button class="soft">İzlə</button>'
     card.querySelector('button').onclick=()=>{
       $('chat-close').click();api.navigate('track');$('track-tab-code').click();$('track-code').value=a.code;$('track-form').requestSubmit()
     }
     celebrate()
   }catch(err){api.toast(err.message,'error');b.disabled=false}
 }
 return card
}
async function photo(){
 const file=$('photo').files[0]
 if(!file)return
 $('photo').value=''
 const out=$('vision-result')
 if(file.size>5*1024*1024){out.textContent='Maksimum şəkil ölçüsü 5 MB.';return}
 $('picture').disabled=true
 out.textContent='Model yüklənir…'
 try{
   const {identify}=await import('./vision.js')
   const result=await identify(file,e=>{
     if(e.status==='progress'&&e.file?.endsWith('onnx'))out.textContent='Model yüklənir · '+Math.round(e.progress)+'%'
     if(e.status==='ready')out.textContent='Şəkil cihazda analiz olunur…'
   })
   out.textContent=result?'Ehtimal olunan mövzu: '+result+'. Təsviri yoxla və dəqiqləşdir.':'Problem aydın görünmür. Təsviri özün yaz.'
   if(result){
     const use=document.createElement('button')
     use.className='soft';use.type='button';use.textContent='Təsvirə əlavə et'
     use.onclick=()=>{$('problem').value=[$('problem').value,result].filter(Boolean).join('. ').slice(0,1000);use.remove();$('problem').focus()}
     out.append(' ',use)
   }
 }catch{out.textContent='Model açılmadı. İnterneti yoxla və ya problemi mətnlə təsvir et.'}
 finally{$('picture').disabled=false}
}
async function push(code,b){
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window))return api.toast('Bu cihazda push bildirişi dəstəklənmir.')
 b.disabled=true
 try{
   const enabled=!localStorage.getItem('push-'+code)
   if(enabled&&await Notification.requestPermission()!=='granted')throw Error('Bildiriş icazəsi verilmədi.')
   const reg=await Promise.race([
     navigator.serviceWorker.ready,
     new Promise((_,reject)=>setTimeout(()=>reject(Error('Bildiriş xidməti aktiv deyil. Brauzerin təhlükəsizlik ayarlarını və bağlantını yoxla.')),12000))
   ])
   const {key}=await request('push-key',{})
   let sub=await reg.pushManager.getSubscription()
   if(!sub&&enabled)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
   if(sub)await request('subscribe',{subscription:sub,code,enabled})
   if(enabled)localStorage.setItem('push-'+code,'1')
   else localStorage.removeItem('push-'+code)
   b.textContent=pushLabel(code)
 }catch(err){api.toast(err.message,'error')}finally{b.disabled=false}
}
const pushLabel=code=>localStorage.getItem('push-'+code)?'Bildirişi söndür':'Bildiriş al'
export function tracking(a){
 const box=$('tracking-tools')
 if(!box)return
 const eta=a.estimate
 box.innerHTML=`<div class="smart-row"><button class="soft" id="alerts">${pushLabel(a.code)}</button><span>${['resolved','rejected'].includes(a.status)?'':eta?`Təxmini həll müddəti · ${eta.hours} saat (${eta.count} oxşar işin medianı)`:'Proqnoz üçün ən az 3 həll edilmiş müraciət lazımdır.'}</span></div>`
 $('alerts').onclick=e=>push(a.code,e.currentTarget)
 if(a.status==='resolved'){
   const review=document.createElement('form')
   review.className='smart'
   review.innerHTML='<b>Həll səni qane etdi?</b><div class="stars">'+[1,2,3,4,5].map(n=>'<button type="button" aria-label="'+n+' ulduz">★</button>').join('')+'</div><textarea aria-label="Rəy" rows="2" maxlength="500" placeholder="Rəyin (istəyə bağlı)"></textarea><button class="soft">Rəyi saxla</button>'
   box.append(review)
   let rating=a.rating||0
   const stars=[...review.querySelectorAll('.stars button')]
   const select=n=>{rating=n;stars.forEach((s,i)=>s.setAttribute('aria-pressed',i<n))}
   stars.forEach((s,i)=>s.onclick=()=>select(i+1))
   select(rating)
   review.querySelector('textarea').value=a.feedback||''
   review.onsubmit=async e=>{
     e.preventDefault()
     if(!rating)return api.toast('1–5 ulduz seç.')
     try{
       const next=await request('rate',{code:a.code,rating,text:review.querySelector('textarea').value})
       Object.assign(a,next)
       api.toast('Rəyin üçün təşəkkürlər!')
     }catch(e){api.toast(e.message,'error')}
   }
 }
}
export function notifyChange(a,b){
 if(a.history.length!==b.history.length||a.status!==b.status)api.toast('Müraciətdə yenilik var. Tarixçəyə bax.','success')
}
export function boot(hooks){
 api=hooks
 document.getElementById('bilik-dialog').addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()})
 $('prefs').onclick=preferences
 applySettings()
 document.querySelectorAll('.voice').forEach(b=>b.onclick=()=>dictate(b))
 $('picture').onclick=()=>{
   if(confirm('Şəkil bu cihazda analiz edilir və müraciətə avtomatik əlavə olunmur. İlk yükləmədə təxminən 175 MB internet istifadə oluna bilər. Davam edilsin?'))$('photo').click()
 }
 $('photo').onchange=photo
 $('generate').onclick=()=>{
   const text=$('problem').value.trim()
   if(text.length<5)return api.toast('Problemi bir az ətraflı təsvir et.')
   if(($('f-description').value||$('f-subject').value)&&!confirm('Mövcud mövzu və mətn yenilənsin?'))return
   draftFields(analyse(text));$('f-subject').focus()
 }
 $('f-description').addEventListener('input',()=>{
   const danger=analyse($('f-description').value).hazard
   $('urgent').hidden=!danger;$('urgent').textContent=danger?safety:''
   if(danger)$('f-priority').value='critical'
 })
 $('apply-form').addEventListener('reset',()=>{$('urgent').hidden=true;$('vision-result').textContent=''})
 $('track-timeline').addEventListener('click',e=>{const row=e.target.closest('.tl-item');if(row)row.classList.toggle('focused')})
 document.addEventListener('pointermove',e=>{
   if(reduced()||e.pointerType!=='mouse'||$('view-home').hidden)return
   const scene=document.querySelector('.scholar');if(!scene)return
   const r=scene.getBoundingClientRect()
   const x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height*.43
   const next=Math.abs(x)+Math.abs(y)<55?'':Math.abs(x)>Math.abs(y)?x>0?'right':'left':y>0?'down':'up'
   if(face!==next){face=next;paint()}
 })
 document.addEventListener('pointerleave',()=>{face='';paint()})
 setInterval(()=>{if(!document.hidden&&!reduced()){blink=true;paint();setTimeout(()=>{blink=false;paint()},175)}},4100)
 setInterval(()=>{if(talking&&!document.hidden)paint()},165)
 window.addEventListener('bdu:theme-changed',()=>{face='';paint()})
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
 if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
}
