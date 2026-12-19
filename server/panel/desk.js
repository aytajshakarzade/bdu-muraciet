const $=id=>document.getElementById(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const names={new:'Yeni',in_review:'Baxılır',forwarded:'Yönləndirildi',resolved:'Həll olundu',rejected:'İmtina edildi'}
const options=Object.entries(names).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
$('status').innerHTML=options
$('filter').innerHTML='<option value="">Bütün statuslar</option>'+options
const date=t=>new Date(t).toLocaleString('az-AZ',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
const tag=a=>'<span class="tag '+esc(a.status)+'">'+esc(names[a.status])+'</span>'
const fold=s=>s.toLocaleLowerCase('az').replace(/[əıöüğşç]/g,c=>'eiougsc'['əıöüğşç'.indexOf(c)])
let items=[],current=null,busy=false,epoch=0,timer
function notice(text='',error=false){
  clearTimeout(timer)
  $('notice').textContent=text
  $('notice').dataset.error=String(error)
  if(text&&!error)timer=setTimeout(()=>notice(),3500)
}
function logged(ok){
  $('login').hidden=ok
  $('inbox').hidden=$('logout').hidden=!ok
  if(!ok){
    epoch++
    current=null
    items=[]
    for(const id of ['thread','tickets','stats'])$(id).replaceChildren()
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
  return path==='/api/file'?r.blob():r.json()
}
function render(){
  const status=$('filter').value
  const q=fold($('search').value.trim())
  const stats=[['','Hamısı','folder'],['new','Yeni','note'],['in_review','Baxılır','buddy'],['resolved','Həll olundu','lens']]
  $('stats').innerHTML=stats.map(([id,name,img])=>`<button data-filter="${id}" aria-pressed="${status===id}"><img src="/img/${img}.webp" alt=""><span>${name}<strong>${items.filter(a=>!id||a.status===id).length}</strong></span></button>`).join('')
  $('tickets').innerHTML=items.filter(a=>(!status||status===a.status)&&fold([a.subject,a.code,a.full_name,a.email,a.categoryName].join(' ')).includes(q)).map(a=>`
    <button data-code="${esc(a.code)}" aria-current="${a.code===current?.code}">
    <span class="row">${tag(a)}<time>${date(a.updated_at)}</time></span>
    <b>${esc(a.subject)}</b><small>${esc(a.anonymous?'Anonim':a.full_name)} · ${esc(a.categoryName)}</small>
    </button>`).join('')||'<p class="entry">Müraciət tapılmadı.</p>'
}
function openItem(a){
  current=a
  $('empty').hidden=!!a
  $('detail').hidden=!a
  $('reply').value=''
  render()
  if(!a)return
  $('status').value=a.status
  $('thread').innerHTML=`<div class="row"><small>${esc(a.code)}</small>${tag(a)}</div>
    <h2>${esc(a.subject)}</h2>
    <div class="meta">${esc(a.categoryName)} · ${esc(a.direction)}<br>
    ${esc(a.anonymous?'Anonim':[a.full_name,a.email,a.phone].filter(Boolean).join(' · '))}<br>
    ${esc([a.faculty,a.study_level,a.priority==='critical'?'Təcili':a.priority==='high'?'Yüksək prioritet':'',a.due_date].filter(Boolean).join(' · '))}</div>
    <div class="entry"><div class="row"><b>Müraciət</b><time>${date(a.created_at)}</time></div><p>${esc(a.description)}</p>
    ${a.attachments.map((f,i)=>`<button data-file="${i}">↓ ${esc(f.name)}</button>`).join('')}</div>
    ${a.history.filter(h=>h.type!=='created').map(h=>`<div class="entry ${esc(h.by)}"><div class="row"><b>${h.type==='status'?'Status · '+esc(names[h.status]):h.by==='admin'?'Cavab':'Əlavə məlumat'}</b><time>${date(h.at)}</time></div><p>${esc(h.text)}</p></div>`).join('')}`
}
async function refresh(first=false){
  if(busy)return
  busy=true
  const revision=epoch
  try{
    const list=await api('/desk/list')
    if(epoch!==revision)return
    const changed=JSON.stringify(list.map(x=>x.updated_at))!==JSON.stringify(items.map(x=>x.updated_at))
    items=list
    logged(true)
    if(first||changed){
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
  try{await api('/desk/login',{password:$('password').value});$('password').value='';await refresh(true)}
  catch(e){notice(e.message,true)}
}
$('logout').onclick=async()=>{try{await api('/desk/logout',{});logged(false);notice()}catch(e){notice(e.message,true)}}
$('search').oninput=$('filter').onchange=render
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
    const file=await api('/api/file',{code:a.code,index:Number(i)})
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
  $('reply').readOnly=true
  $('save').disabled=true
  try{
    const next=await api('/desk/update',{code:a.code,version:a.updated_at,status:$('status').value,text:$('reply').value})
    if($('inbox').hidden)return
    epoch++
    items=[next,...items.filter(x=>x.code!==next.code)]
    if(current?.code===a.code)openItem(next)
    else render()
    notice('Yadda saxlanıldı. Dəyişiklik izləmə səhifəsində görünür.')
  }catch(e){notice(e.message,true)}
  finally{$('save').disabled=false;$('reply').readOnly=false}
}
$('theme').onclick=()=>{const d=document.documentElement.dataset;d.theme=d.theme==='dark'?'light':'dark'}
refresh(true)
setInterval(()=>{if(!document.hidden&&!$('inbox').hidden)refresh()},10000)
