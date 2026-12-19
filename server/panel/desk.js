import {related,compose} from "/intelligence.js"
import {report,clearReport} from "./insights.js"
const $=id=>document.getElementById(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const names={new:'Yeni',in_review:'Baxılır',forwarded:'Yönləndirildi',resolved:'Həll olundu',rejected:'İmtina edildi'}
const options=Object.entries(names).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
$('status').innerHTML=options
$('filter').innerHTML='<option value="">Bütün statuslar</option>'+options
const date=t=>new Date(t).toLocaleString('az-AZ',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
const tag=a=>'<span class="tag '+esc(a.status)+'">'+esc(names[a.status])+'</span>'
const fold=s=>s.toLocaleLowerCase('az').replace(/[əıöüğşç]/g,c=>'eiougsc'['əıöüğşç'.indexOf(c)])
let items=[],current=null,busy=false,epoch=0,timer,staff=null
function notice(text='',error=false){
  clearTimeout(timer)
  $('notice').textContent=text
  $('notice').dataset.error=String(error)
  if(text&&!error)timer=setTimeout(()=>notice(),3500)
}
function logged(ok){
  $('login').hidden=ok
  if(!ok){staff=null;$('staff-role').textContent='';$('staffTab').hidden=true;$('staff-panel').hidden=true;$('staff-list').replaceChildren();$('audit-list').replaceChildren()}
  $('inbox').hidden=$('logout').hidden=!ok
  if(!ok){
    groupMembers=[]
    epoch++;clearReport();tab(false)
    current=null
    items=[]
    for(const id of ['thread','tickets','stats','alerts','similar','graphs'])$(id).replaceChildren()
    $('detail').hidden=true
    $('empty').hidden=false
    $('response').reset()
    $('search').value=$('filter').value=''
    $('password').value=''
  }
}
async function api(path,data){
  const r=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  if(r.status===401)logged(false)
  if(!r.ok)throw Error((await r.json()).error||'Əməliyyat alınmadı.')
  return path==='/desk/file'?r.blob():r.json()
}
function render(){
  const status=$('filter').value
  const q=fold($('search').value.trim())
  const sla=$('sla-filter').value
  const stats=[['','Hamısı','layer-group'],['new','Yeni','file-lines'],['in_review','Baxılır','clock'],['resolved','Həll olundu','circle-check']]
  $('stats').innerHTML=stats.map(([id,name,img])=>`<button data-filter="${id}" aria-pressed="${status===id}"><span class="stat-icon" aria-hidden="true"><i class="fa-solid fa-${img}"></i></span><span>${name}<strong>${items.filter(a=>!id||a.status===id).length}</strong></span></button>`).join('')
  $('tickets').innerHTML=items.filter(a=>(!status||status===a.status)&&(!sla||a.sla_state===sla)&&fold([a.subject,a.code,a.full_name,a.email,a.categoryName].join(' ')).includes(q)).map(a=>`
    <button data-code="${esc(a.code)}" aria-current="${a.code===current?.code}">
    <span class="row">${tag(a)}<time>${date(a.updated_at)}</time></span>
    <b>${esc(a.subject)}</b><small>${esc(a.anonymous?'Anonim':a.full_name)} · ${esc(a.categoryName)}</small>${a.sla_state==='overdue'?'<span class="tag overdue">Müddəti keçib</span>':''}
    </button>`).join('')||'<p class="entry">Müraciət tapılmadı.</p>'
}
function openItem(a){
  current=a
  groups(a)
  $('empty').hidden=!!a
  $('detail').hidden=!a
  $('reply').value=''
  render()
  if(!a)return
  $('status').value=a.status
  $('thread').innerHTML=`<div class="row"><small>${esc(a.code)}</small>${tag(a)}</div>
    <h2>${esc(a.subject)}</h2>
    ${a.sla_due_at?'<p class="sla-caption">SLA hədəfi: '+esc(date(a.sla_due_at))+(a.sla_state==='overdue'?' · Gecikmiş':'')+'</p>':''}
    <div class="meta">${esc(a.categoryName)} · ${esc(a.direction)}<br>
    ${esc(a.anonymous?'Anonim':[a.full_name,a.email,a.phone].filter(Boolean).join(' · '))}<br>
    ${esc([a.faculty,a.study_level,a.priority==='critical'?'Təcili':a.priority==='high'?'Yüksək prioritet':'',a.due_date].filter(Boolean).join(' · '))}</div>
    <div class="entry"><div class="row"><b>Müraciət</b><time>${date(a.created_at)}</time></div><p>${esc(a.description)}</p>
    ${a.attachments.map((f,i)=>`<button data-file="${i}">↓ ${esc(f.name)}</button>`).join('')}</div>
    ${a.history.filter(h=>h.type!=='created').map(h=>`<div class="entry ${esc(h.by)}"><div class="row"><b>${h.type==='status'?'Status · '+esc(names[h.status]):h.type==='sla_escalated'?'SLA eskalasiyası':h.by==='admin'?'Cavab':'Əlavə məlumat'}</b><time>${date(h.at)}</time></div><p>${esc(h.text)}</p></div>`).join('')}`
}
async function refresh(first=false){
  if(busy||saving)return
  busy=true
  const revision=epoch
  try{
    if(!staff){staff=await api('/desk/me');$('staff-role').textContent=staff.id+' · '+({super_admin:'Super admin',admin:'Admin',department:'Şöbə'}[staff.role]||staff.role);$('staffTab').hidden=staff.role!=='super_admin'}
    const list=await api('/desk/list')
    if(epoch!==revision)return
    const changed=JSON.stringify(list.map(x=>x.updated_at))!==JSON.stringify(items.map(x=>x.updated_at))
    items=list
    logged(true)
    if(first||changed){
      dashboard()
      render()
      const next=items.find(x=>x.code===current?.code)
      if(current && next?.updated_at!==current.updated_at){
        if($('reply').value||$('status').value!==current.status)notice('Müraciət dəyişib. Mətni saxla və müraciəti yenidən aç.',true)
        else openItem(next)
      }
    }
    $('sync').textContent='● '+new Date().toLocaleTimeString('az')
    if(first)notice()
  }catch(e){if(!$('login').hidden&&first)notice();else notice(e.message,true)}
  finally{busy=false}
}
$('login').onsubmit=async e=>{
  e.preventDefault()
  try{await api('/desk/login',{username:$('username').value.trim(),password:$('password').value});$('password').value='';await refresh(true)}
  catch(e){notice(e.message,true)}
}
$('logout').onclick=async()=>{try{await api('/desk/logout',{});logged(false);notice()}catch(e){notice(e.message,true)}}
$('search').oninput=$('filter').onchange=$('sla-filter').onchange=render
$('stats').onclick=e=>{const b=e.target.closest('button');if(b){$('filter').value=b.dataset.filter;render()}}
function select(a){
  if($('reply').value&&!confirm('Yazılan cavab silinsin?'))return
  openItem(a)
  if(innerWidth<=850)window.scrollTo(0,0)
}
$('tickets').onclick=e=>{const b=e.target.closest('button');if(b)select(items.find(x=>x.code===b.dataset.code))}
$('back').onclick=()=>select(null)
$('reload').onclick=()=>refresh()
$('thread').onclick=async e=>{
  const i=e.target.dataset.file
  if(i===undefined)return
  const a=current
  try{
    const file=await api('/desk/file',{code:a.code,index:Number(i)})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(file)
    link.download=a.attachments[i].name
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch(e){notice(e.message,true)}
}
$('response').onsubmit=async e=>{
  e.preventDefault()
  const a=current
  const status=$('status').value,text=$('reply').value.trim()
  if(/\[(nəticəni|əsaslandırmanı) yazın\]/.test(text))return notice('Mötərizədəki sahəni tamamla.',true)
  const batch=$('batch')?.checked
  if(batch&&(!text||!confirm('Seçilmiş status və cavab '+groupMembers.length+' müraciətə tətbiq ediləcək. Şəxsi məlumatları çıxardığını təsdiqləyirsən?')))return
  await update(batch?groupMembers:[a],()=>({status,text}))
}
let saving=false,groupMembers=[]
async function update(rows,patch){
  if(saving||!rows.length)return
  saving=true
  const active=current, revision=++epoch
  $('mail').inert=true
  let count=0
  try{
    for(const a of rows){
      if(epoch!==revision)return
      const next=await api('/desk/update',{code:a.code,version:a.updated_at,status:a.status,...patch(a)})
      if(epoch!==revision)return
      count++
      items=[next,...items.filter(x=>x.code!==next.code)]
    }
    openItem(items.find(x=>x.code===active.code))
    dashboard()
    notice('Yadda saxlanıldı · '+count+' müraciət')
  }catch(e){
    notice(count+' / '+rows.length+' saxlanıldı. '+e.message,true)
    if(count&&epoch===revision){openItem(items.find(x=>x.code===active.code));dashboard()}
  }finally{saving=false;$('mail').inert=false;refresh()}
}
function groups(a){
  $('similar').replaceChildren()
  groupMembers=[]
  if(!a)return
  const candidates=related(a,items.filter(x=>!x.cluster&&active(x)))
  groupMembers=a.cluster?items.filter(x=>x.cluster===a.cluster):[]
  const peers=groupMembers.filter(x=>x!==a)
  $('similar').innerHTML=[
    a.block||a.floor?'<p>⌖ Korpus '+esc(a.block||'—')+' · Mərtəbə '+esc(a.floor||'—')+'</p>':'',
    a.rating?'<p>★ '+a.rating+'/5 · '+esc(a.feedback)+'</p>':'',
    a.cluster?'<button id="leave">Qrupdan çıxar</button>':'',
    peers.length?'<label><input type="checkbox" id="batch"> Qrupun hamısına göndər ('+groupMembers.length+')</label>'+peers.map(b=>'<p>'+esc(b.subject)+' · '+esc(names[b.status])+' · …'+esc(b.code.slice(-6))+'</p>').join(''):'',
    candidates.length&&active(a)?'<details><summary>Oxşar müraciətlər · '+candidates.length+'</summary>'+candidates.map(({b,score})=>'<label><input type="checkbox" value="'+esc(b.code)+'"> '+score+'% · '+esc(b.subject)+' · …'+esc(b.code.slice(-6))+'<br><small>'+esc(items.find(x=>x.code===b.code).description.slice(0,180))+'</small></label>').join('')+'<button id="join">Seçilənləri qruplaşdır</button></details>':''
  ].join('')
  if($('leave'))$('leave').onclick=()=>update([a],()=>({cluster:''}))
  if($('join'))$('join').onclick=()=>{
    const rows=[...$('similar').querySelectorAll('details input:checked')].map(el=>items.find(x=>x.code===el.value))
    if(!rows.length)return notice('Oxşar müraciət seç.',true)
    const cluster=a.cluster||crypto.randomUUID()
    update([a,...rows],()=>({cluster}))
  }
}
$('suggest').onclick=()=>{
  if($('reply').value&&!confirm('Mətni qaralama ilə əvəz edək?'))return
  $('reply').value=compose(current,$('status').value)
  $('reply').focus()
}
const active=a=>!['resolved','rejected'].includes(a.status)
function tab(show){
  $('admin-heading').textContent=show?'Analitika':'Müraciətlər'
  $('staff-panel').hidden=true
  $('staffTab').setAttribute('aria-pressed','false')
  $('report').hidden=!show
  $('mail').hidden=show
  $('queueTab').setAttribute('aria-pressed',!show)
  $('reportTab').setAttribute('aria-pressed',show)
  if(show)report(items,names,a=>{tab(false);select(a)})
}
function dashboard(){
  const pending=items.filter(active)
  const overdue=pending.filter(a=>a.sla_state==='overdue')
  const critical=pending.filter(a=>a.priority==='critical'||a.priority==='high')
  const pool=pending.filter(b=>!b.cluster)
  const collective=pool.find(a=>related(a,pool).length>=2)
  $('alerts').innerHTML=(overdue.length?'<button id="overdue">Gecikmiş · '+overdue.length+'</button>':'')+(critical.length?'<button id="danger">⚠ Təcili və yüksək prioritet · '+critical.length+'</button>':'')+(collective?'<button id="collective">✦ Təkrarlanan problem · '+esc(collective.categoryName)+'</button>':'')
  if($('overdue'))$('overdue').onclick=()=>{$('sla-filter').value='overdue';$('filter').value='';render()}
  if($('danger'))$('danger').onclick=()=>select(critical.find(x=>x.priority==='critical')||critical[0])
  if($('collective'))$('collective').onclick=()=>{select(collective);if(current===collective&&$('join'))$('join').parentElement.open=true}
  if(!$('report').hidden)tab(true)
}
$('queueTab').onclick=()=>tab(false)
$('reportTab').onclick=$('range').onchange=()=>tab(true)
$('theme').onclick=()=>{const d=document.documentElement.dataset;d.theme=d.theme==='dark'?'light':'dark';if(!$('report').hidden)tab(true)}
refresh(true)
setInterval(()=>{if(!document.hidden&&!$('inbox').hidden)refresh()},10000)

$('staffTab').onclick=async()=>{
 if(staff?.role!=='super_admin')return
 $('admin-heading').textContent='İdarəetmə'
 $('report').hidden=$('mail').hidden=true
 $('staff-panel').hidden=false
 for(const id of ['queueTab','reportTab'])$(id).setAttribute('aria-pressed','false')
 $('staffTab').setAttribute('aria-pressed','true')
 try{
   const roster=await api('/desk/staff')
   $('staff-list').innerHTML=roster.length?roster.map(a=>'<div class="staff-row"><strong>'+esc(a.id)+'</strong><span>'+esc(a.role)+'</span><small>'+esc(a.units.join(', ')||'Bütün bölmələr')+'</small></div>').join(''):'<p>Keçid rejimi: fərdi hesabları serverdə konfiqurasiya edin.</p>'
   const audit=items.flatMap(a=>(a.history||[]).filter(h=>h.actor_id).map(h=>({...h,code:a.code}))).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,100)
   $('audit-list').innerHTML=audit.length?audit.map(h=>'<div class="staff-row"><strong>'+esc(h.actor_id)+'</strong><span>'+esc(h.type)+' · '+esc(h.code)+'</span><small>'+esc(date(h.at))+'</small></div>').join(''):'<p>Hələ fərdi əməliyyat qeydi yoxdur.</p>'
 }catch(e){notice(e.message,true)}
}
