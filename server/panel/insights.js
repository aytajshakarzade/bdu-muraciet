import {metrics} from '/workflow.js'
const $=id=>document.getElementById(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const day=86400000
const date=t=>new Date(+new Date(t)+4*3600000).toISOString().slice(0,10)
const mean=arr=>arr.length?Number((arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(1)):'—'
const count=(list,key)=>{
  const map=new Map()
  for(const a of list){const k=key(a)||'Qeyd edilməyib';map.set(k,(map.get(k)||0)+1)}
  return [...map].sort((a,b)=>b[1]-a[1])
}
let charts=[]
export function clearReport(){
  charts.forEach(c=>c.destroy())
  charts=[]
  $('excel').onclick=null
  $('graphs').onclick=null
}
export function report(items,names,open){
  clearReport()
  const range=+$('range').value, today=date(Date.now())
  const from=range?date(Date.now()-(range-1)*day):items.map(a=>date(a.created_at)).sort()[0]||today
  const list=items.filter(a=>date(a.created_at)>=from)
  const prev=items.filter(a=>date(a.created_at)<from&&date(a.created_at)>=date(Date.now()-(2*range-1)*day))
  const late=list.filter(a=>a.due_date&&a.due_date<today&&!['resolved','rejected'].includes(a.status))
  const stats=metrics(list,x=>x.direction)
  const departments=stats.loads.map(([unit,n])=>{
    const hours=list.filter(a=>a.direction===unit).map(a=>(Date.parse(a.history.find(h=>h.type==='reply')?.at)-Date.parse(a.created_at))/36e5).filter(x=>x>=0)
    return [unit,n,mean(hours)]
  })
  const faculty=count(list,a=>a.faculty),issues=count(list,a=>a.categoryName)
  const votes=list.filter(a=>a.rating)
  const statuses=Object.keys(names).map(k=>[names[k],list.filter(a=>a.status===k).length])
  const days=[], byDay=new Map(count(list,a=>date(a.created_at)))
  for(let t=Date.parse(from);t<=Date.parse(today);t+=day)days.push([date(t),byDay.get(date(t))||0])
  const buildings=count(list.filter(a=>a.block),a=>a.block)
  const floors=buildings.flatMap(([block])=>count(list.filter(a=>a.block===block),a=>a.floor||'—').sort(([a],[b])=>Number(b)-Number(a)).map(([f,n])=>[block,f,n]))
  const summary=[['Müraciət',list.length],['Gecikən',late.length],['Orta həll müddəti (saat)',stats.average],['Məmnunluq / 5',mean(votes.map(a=>a.rating))],['Rəy',votes.length]]
  const scores=[5,4,3,2,1].map(k=>[k+' ★',votes.filter(a=>a.rating===k).length])
  const trend=range?'Əvvəlki '+range+' günlə müqayisədə '+(list.length-prev.length>0?'+':'')+(list.length-prev.length)+' müraciət. ':''
  const lead=issues[0]
  const shifts=issues.map(([k,n])=>[k,n-prev.filter(a=>a.categoryName===k).length]).sort((a,b)=>b[1]-a[1])
  const rise=range&&shifts[0]?.[1]>0?' Ən böyük artım · '+esc(shifts[0][0])+' (+'+shifts[0][1]+'). ':''
  const tip=late.length?'Vaxtı keçmiş müraciətləri yoxlayın.':votes.some(a=>a.rating<3)?'Aşağı qiymət alan cavabları nəzərdən keçirin.':lead?.[1]>1?'Bu mövzu üçün ümumi təlimat hazırlayın.':''
  const bars=rows=>rows.map(([label,n])=>'<div class="metric"><span>'+esc(label)+'</span><strong>'+n+'</strong><progress max="'+Math.max(1,...rows.map(x=>x[1]))+'" value="'+n+'"></progress></div>').join('')||'Məlumat yoxdur'
  const card=(title,body,wide='')=>'<article class="'+wide+'"><h2>'+title+'</h2>'+body+'</article>'
  $('graphs').innerHTML=card('BİLİK AI · '+from+' — '+today,'<div class="numbers">'+summary.map(([k,n])=>'<span><strong>'+n+'</strong>'+k+'</span>').join('')+'</div><p>'+trend+rise+(lead?'Ən çox müraciət alan mövzu · '+esc(lead[0])+' ('+lead[1]+'). ':'')+tip+'</p>','wide intro')+
    card('Statuslar','<div class="plot"><canvas id="ring"></canvas></div><small>'+statuses.map(([s,n])=>s+' '+n).join(' · ')+'</small>')+
    card('Gündəlik müraciətlər','<div class="plot"><canvas id="daily"></canvas></div>')+
    card('Kampus · korpus və mərtəbə','<small>Müraciətlərdə qeyd edilən yerlərin sxemi. Mərtəbəni seçərək müraciətləri aç.</small><div class="towers">'+(buildings.map(([b,n])=>'<div><strong>'+esc(b)+'-ci korpus · '+n+'</strong>'+floors.map(([block,f,total],i)=>block===b?'<button data-floor="'+i+'" style="--load:'+Math.round(15+70*total/n)+'%">'+esc(f)+' mərtəbə · '+total+'</button>':'').join('')+'</div>').join('')||'Hələ korpus qeyd edilməyib.')+'</div><div id="places"></div>','wide')+
    card('Fakültələr',bars(faculty))+card('Mövzular',bars(issues))+
    card('Bölmə · açıq işlər · ilk cavaba qədər orta vaxt',departments.map(([d,n,h])=>'<p class="row"><b>'+esc(d)+'</b><span>'+n+' açıq · '+h+' saat</span></p>').join('')||'Məlumat yoxdur','wide')+
    card('Qiymətlər',bars(scores))+card('Diqqət tələb edən işlər','<div id="attention"></div><div class="private">'+votes.filter(a=>a.feedback).map(a=>'<p>'+a.rating+' ★ · '+esc(a.feedback)+'</p>').join('')+'</div>')
  const links=rows=>rows.map(a=>'<button class="private" data-open="'+esc(a.code)+'">'+esc(a.subject)+' · '+esc(a.due_date||'')+(a.rating?' ★ '+a.rating:'')+'</button>').join('')||'Yoxdur'
  $('attention').innerHTML=links([...new Set([...late,...votes.filter(a=>a.rating<3)])])
  $('graphs').onclick=e=>{
    const {floor,open:code}=e.target.dataset
    if(floor!==undefined){
      const [b,f]=floors[floor]
      $('places').innerHTML=links(list.filter(a=>a.block===b&&(a.floor||'—')===f))
    }
    if(code)open(list.find(a=>a.code===code))
  }
  $('pdf').onclick=()=>window.print()
  $('excel').onclick=async()=>{
    const button=$('excel')
    button.disabled=true
    try{
      if(!window.ExcelJS)await new Promise((ok,fail)=>{const s=document.createElement('script');s.src='/lib/exceljs.min.js';s.onload=ok;s.onerror=fail;document.head.append(s)})
      const book=new ExcelJS.Workbook()
      for(const [title,columns,rows] of [
        ['İcmal',['Göstərici',from+' — '+today],summary],['Status',['Status','Say'],statuses],['Gün',['Tarix','Say'],days],['Mövzu',['Kateqoriya','Say'],issues],['Fakültə',['Fakültə','Say'],faculty],['Bölmə',['Bölmə','Açıq','İlk cavab (saat)'],departments],['Kampus',['Korpus','Mərtəbə','Say'],floors],['Qiymət',['Qiymət','Say'],scores]
      ]){
        const sheet=book.addWorksheet(title)
        sheet.addRows([columns,...rows])
        sheet.columns.forEach((c,i)=>c.width=i?28:50)
        sheet.getRow(1).font={bold:true,color:{argb:'FF6247AC'}}
      }
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]))
      a.download='BILIK-'+from+'-'+today+'.xlsx';a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }catch{alert('Excel faylı hazırlanmadı. Yenidən yoxla.')}finally{button.disabled=false}
  }
  if(!window.Chart)return
  Chart.defaults.color=getComputedStyle(document.body).color
  for(const [id,type,rows] of [['daily','line',days],['ring','doughnut',statuses]]){
    charts.push(new Chart($(id),{type,data:{labels:rows.map(x=>x[0]),datasets:[{label:'Müraciət',data:rows.map(x=>x[1]),backgroundColor:id==='daily'?'#8262ed25':['#8774ef','#f7ae53','#6299f6','#2db99b','#ee7991'],borderColor:id==='daily'?'#8972ee':'transparent',fill:true,tension:.25}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false}},...(id==='daily'?{scales:{y:{beginAtZero:true,ticks:{precision:0}},x:{ticks:{maxTicksLimit:6}}}}:{cutout:'72%'})}}))
  }
}
