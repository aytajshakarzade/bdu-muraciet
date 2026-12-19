import { KNOWLEDGE_BASE } from './knowledge.js';

function plain(text) {
  return text.toLocaleLowerCase('az').replace(/[əıöüğşç]/g, c => 'eiougsc'['əıöüğşç'.indexOf(c)])
    .replace(/[^a-z0-9]+/g,' ').trim();
}

export function wantsAppeal(text) {
  const q = plain(text);
  if (/istemirem|yaratma( |$)|gonderme( |$)|sikayetim yoxdur|problem yoxdur|muraciet etmeden/.test(q)) return false;
  return /(?:muraciet|sikayet|erize) (?:yarat|gonder|yaz|et)(?:maq isteyirem|mek isteyirem|irem|iram)?$/.test(q)
    || /saat.*(teyin|uygun deyil)|xarab olub|sinib|sizir|duzgun deyil|gecikir|islemir( |$)|acilmir( |$)|qosulmur( |$)|daxil ola bilmirem|odenilmir|kocurulmeyib|teqaud.*(almamisam|yatmayib|gecikir)|sikayetim var|sikayet etmek isteyirem|problem yasayiram|uygunsuzluq var|novbe.*amma.*ders/.test(q);
}

export function quickReply(question, previousTopic) {
  const q = plain(question);
  if (/^(salam|salamlar|salam necesen|hello|hi)$/.test(q)) return {text:'Salam! 👋 BDU haqqında nə öyrənmək istəyirsən?'};
  if (/^(cox )?(sag ol|sagol|tesekkur(ler| edirem)?|thanks)$/.test(q)) return {text:'Buyur! Başqa sualın olsa, buradayam.'};
  if (previousTopic === 'faculties' && /^(bes )?(hansilardir|hansilardi|siyahi(ni)?( goster)?|adlarini( yaz| de| sadala)?|sadala|hansilar)$/.test(q))
    return {lookup:'BDU-da hansı fakültələr var?'};
  if (wantsAppeal(question)) {
    let text='Müraciətdə hadisənin vaxtını, yeri və gözlədiyin nəticəni qeyd et. Göndərməzdən əvvəl mətni redaktə edə bilərsən.';
    if (/wifi|wi fi|internet/.test(q)) text='Əvvəlcə şəbəkəni unudub yenidən qoşul. Başqa cihazda da internet yoxdursa, korpusu, mərtəbəni və problemin başladığı vaxtı qeyd et.';
    else if (/cedvel|novbe/.test(q)) text='Rəsmi cədvəllə dərsin elan olunan saatını müqayisə et. Fərq varsa, qrup nömrəni və hər iki saatı göstərərək dekanlığa bildir.';
    else if (/portal|daxil ola/.test(q)) text='Giriş ünvanını yoxla və gizli brauzer pəncərəsində yenidən sına. Xəta qalarsa, ekrandakı xəta mətnini qeyd et. Şifrəni paylaşma.';
    return {text,offer:true};
  }
  const id = /kitabxana.*(fond|nece kitab)|nece kitab.*kitabxana/.test(q) ? 'library-fund'
    : /anonim.*muraciet|muraciet.*anonim/.test(q) ? 'appeals-anonymous'
    : /muraciet.*statuslar/.test(q) ? 'appeals-statuses'
    : /muraciet.*(izle|status|yoxla)/.test(q) ? 'appeals-tracking'
    : /muraciet.*nece.*(gonder|etmek|yarat)/.test(q) ? 'appeals-howto' : null;
  if (id) {
    const item=KNOWLEDGE_BASE.find(x=>x.id===id);
    const answers={
      'library-fund':'Elmi Kitabxananın fondunda **2 132 017 nüsxə** ədəbiyyat var. Kitabxana 20 mindən çox oxucuya xidmət göstərir.',
      'appeals-howto':'**Yeni müraciət** bölməsini aç.\n1. Kateqoriyanı seç, mövzunu və məsələni yaz.\n2. Əlaqə məlumatlarını əlavə et və ya mümkündürsə anonim seçimi et.\n3. Mətni yoxla, göndər və izləmə kodunu və məxfi giriş açarını saxla.',
      'appeals-anonymous':'**Bəli, uyğun kateqoriyalarda.** İkinci addımda “Anonim” seç. Ad və əlaqə məlumatları tələb olunmur. Cavabı izləmək üçün həm kodu, həm də məxfi giriş açarını saxla.'
    };
    return {text: answers[id] || item.content.replaceAll('; ','.\n'), sources:[{title:item.source,url:item.url,excerpt:item.content}]};
  }
  if (/^(bdu (ile )?)?(elaqe )?unvani( nedir)?$/.test(q)) return {lookup:'BDU harada yerləşir?'};
  return null;
}
