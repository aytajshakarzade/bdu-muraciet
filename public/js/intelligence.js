import {draft,matches} from './workflow.js'
export const plain=text=>text.toLocaleLowerCase('az').replace(/[əıöüğşç]/g,c=>'eiougsc'['əıöüğşç'.indexOf(c)]).replace(/[-‐‑–]/g,' ')
const prototypes=Object.entries({
 it:'wifi internet portal şifrə kompüter proyektor sayt şəbəkə xəta sistem giriş hesab',
 'ders-cedveli':'dərs cədvəl növbə saat mühazirə seminar',
 tedris:'tədris müəllim davamiyyət kredit fənn dərs qayıb',
 imtahan:'imtahan apellyasiya bal qiymət nəticə kollokvium',
 teqaqud:'təqaüd stipendiya köçürülmə',
 'tehsil-haqqi':'təhsil haqqı ödəniş qəbz maliyyə müqavilə',
 'akademik-senedler':'arayış transkript diplom sənəd',
 kitabxana:'kitab kitabxana oxu zalı',
 psixoloji:'psixoloji stress depressiya konsultasiya',
 idman:'idman futbol voleybol məşq',
 karyera:'karyera təcrübə vakansiya işəgötürən',
 'telebe-heyati':'yataqxana klub könüllü tələbə təşkilatı',
 beynelxalq:'mübadilə erasmus xaric beynəlxalq',
 sikayet:'şikayət narazı işləmir sınıb nasaz təhlükə sızma yanğın',
 teklif:'təklif tövsiyə təşəbbüs layihə'
}).map(([category,description])=>({code:category,category,description:plain(description)}))
const labels={it:'Texniki dəstək',tedris:'Tədrisin təşkili',teqaqud:'Təqaüd məsələsi',imtahan:'İmtahan məsələsi','ders-cedveli':'Dərs cədvəli','tehsil-haqqi':'Təhsil haqqı',kitabxana:'Kitabxana xidməti','akademik-senedler':'Akademik sənəd',sikayet:'Şikayət'}
export function analyse(input){
 const text=input.trim(),q=plain(text)
 const base=draft(text)
 const ranked=matches({code:'q',description:q},prototypes,0)
 const tokens=q.match(/[a-z]{3,}/g)||[]
 // Combine character TF-IDF with domain stems for inflected words.
 const ranks=ranked.map(({b,score})=>({category:b.category,score:score+30*b.description.split(' ').filter(w=>tokens.some(t=>t.startsWith(w))).length})).sort((a,b)=>b.score-a.score)
 const risk=q.replace(/(tehluke|yangin|tustu|qaz sizmasi) (yoxdur|deyil)/g,'')
 const hazard=/(qaz siz|elektrik vur|husunu itir|yaralan|yangin basla|tustu cixir)/.test(risk)||
   (!/(qaydalari|haqqinda melumat|nedir|telimi)/.test(risk)&&/(yangin|tustu|tehluke(?!siz)|zorakiliq|silah|tehdid)/.test(risk))
 const priority=hazard?'critical':/tecili|son muddet|sabah imtahan|son gun|təcili/.test(q)?'high':'normal'
 const category=/wi\s*fi|internet|proyektor|komputer|sebeke|portal/.test(q)?'it':base.category!=='diger'?base.category:ranks[0]?.score>=28?ranks[0].category:'diger'
 const block=q.match(/\b([1-9]\d?)\s*(?:ci|cu|inci|uncu)?\s*korpus/)?.[1]||q.match(/korpus\s*([1-9]\d?)/)?.[1]||''
 const floor=q.match(/\b([1-9]\d?)\s*(?:ci|cu|inci|uncu)?\s*mertebe/)?.[1]||''
 const subject=(category===base.category&&category!=='diger'?base.subject:labels[category]||text.slice(0,92))||'Müraciət'
 const description='Hörmətli universitet rəhbərliyi,\n\n'+text+'\n\nMəsələnin araşdırılmasını və nəticə barədə məlumat verilməsini xahiş edirəm.'
 return {subject,description,category,priority,block,floor,hazard}
}
export function forecast(a,list){
 const sample=list.filter(b=>b.category===a.category&&b.status==='resolved').map(b=>(Date.parse(b.history.findLast(h=>h.status==='resolved')?.at)-Date.parse(b.created_at))/3600000).filter(h=>h>0).sort((a,b)=>a-b)
 if(sample.length<3)return null
 return {hours:Math.max(1,Math.round((sample[Math.floor((sample.length-1)/2)]+sample[Math.floor(sample.length/2)])/2)),count:sample.length}
}
export function related(a,items){
 const normalize=b=>({...b,description:plain(b.description.split('Hörmətli universitet rəhbərliyi,').pop().split('Məsələnin araşdırılmasını')[0]).replace(/wi\s*fi|internet|sebeke/g,'wifi').replace(/islemir|qosulmur|acilmir|yoxdur/g,'nasaz')})
 return matches(normalize(a),items.filter(b=>a.category===b.category&&(!a.block||!b.block||a.block===b.block)).map(normalize)).slice(0,12)
}
export function compose(a,status){
 const intro='Hörmətli müraciətçi,\n\n'
 const need={it:'Xətanın saatını, cihazın növünü və xəta mesajını bildirin. Şifrənizi paylaşmayın.',tedris:'Qrupunuzu və dərsin rəsmi cədvəldəki vaxtını dəqiqləşdirin.',imtahan:'Fənnin adını və imtahan tarixini qeyd edin.',kitabxana:'Nəşrin adını və müəllifini qeyd edin.'}
 const topic='Müraciətiniz'
 const main={resolved:' üzrə iş tamamlanıb. Görülən tədbir: [nəticəni yazın].',rejected:' təmin edilməyib. Səbəb: [əsaslandırmanı yazın].',forwarded:' aidiyyəti üzrə bu bölməyə yönləndirilib: '+a.direction+'.',new:' qeydə alınıb.',in_review:' araşdırılır.'}
 return intro+topic+main[status]+(['new','in_review'].includes(status)&&need[a.category]?' '+need[a.category]:'')+'\n\nHörmətlə,\n'+a.direction
}
