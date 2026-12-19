export function draft(question) {
  const q = question.toLocaleLowerCase('az')
  const rules = [
    [/cədvəl|növbə|dərs.*(saat|vaxt|\d:\d)|timetable/, 'tedris', 'Dərs cədvəlində uyğunsuzluq'],
    [/təqaüd|stipend/, 'teqaqud', 'Təqaüd məsələsi'],
    [/imtahan|apellyasiya/, 'imtahan', 'İmtahan məsələsi'],
    [/wi.fi|wifi|internet|portal|şifrə/, 'it', 'Texniki problem'],
    [/təhsil haqq|ödəniş/, 'tehsil-haqqi', 'Təhsil haqqı üzrə müraciət'],
    [/arayış|transkript|diplom/, 'akademik-senedler', 'Akademik sənəd sorğusu'],
    [/kitabxana/, 'kitabxana', 'Kitabxana xidməti']
  ]
  const [,category,subject] = rules.find(([pattern])=>pattern.test(q)) || [null,'diger',question.slice(0,100)]
  return {category, subject, description:question}
}

// TF-IDF cosine over word stems and character trigrams.
function features(text) {
  const words = text.toLocaleLowerCase('az').replace(/wi[- ]?fi|internet/g,'şəbəkə')
    .replace(/işləmir|açılmır|qoşulmur/g,'nasazlıq').match(/[\p{L}\d]{3,}|\d+:\d+/gu) || []
  const terms = new Set()
  for (const w of words) {
    if (/^(mən|üçün|ilə|bağlı|amma|bir|necə|olar|bilərəm|edirəm|bdu)$/.test(w)) continue
    terms.add('#'+w.slice(0,5))
    for(let i=0;i<=w.length-3;i++) terms.add(w.slice(i,i+3))
  }
  return terms
}
export function matches(a, list, threshold=42) {
  const docs = [a,...list.filter(b=>b.code!==a.code && !(a.cluster && a.cluster===b.cluster))]
  const sets = docs.map(b=>features(b.description || b.subject || ''))
  const df = new Map()
  for(const set of sets) for(const term of set) df.set(term,(df.get(term)||0)+1)
  const weight = t => (1+Math.log((docs.length+1)/(1+df.get(t))))**2
  const norm = set => Math.sqrt([...set].reduce((n,t)=>n+weight(t),0))
  const base = norm(sets[0])
  return docs.slice(1).map((b,i)=>{
    const set=sets[i+1]
    const dot=[...set].reduce((n,t)=>n+(sets[0].has(t)?weight(t):0),0)
    return {b,score:Math.round(100*dot/(base*norm(set)))}
  }).filter(x=>x.score>=threshold).sort((x,y)=>y.score-x.score)
}
export function metrics(list,unit) {
  const loads=new Map(), issues=new Map(), hours=[]
  for(const a of list) {
    const key=unit(a)
    loads.set(key,(loads.get(key)||0)+Number(!['resolved','rejected'].includes(a.status)))
    if(a.status==='resolved'){
      const event=a.history?.findLast(h=>h.type==='status' && h.status==='resolved')
      const duration=(Date.parse(event?.at)-Date.parse(a.created_at))/3600000
      if(duration>=0) hours.push(duration)
    }
    const id=a.cluster || 's:'+(a.subject||a.code).trim().toLocaleLowerCase('az')
    const row=issues.get(id)||[a.subject,0]
    row[1]++
    issues.set(id,row)
  }
  const desc=(a,b)=>b[1]-a[1]
  return {loads:[...loads].sort(desc),issues:[...issues.values()].sort(desc).slice(0,5),
    average:hours.length?(hours.reduce((a,b)=>a+b,0)/hours.length).toFixed(1):'—'}
}
