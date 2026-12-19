import {sendNotification} from 'web-push'
const {VAPID_PRIVATE:privateKey,VAPID_PUBLIC:publicKey}=process.env
export const pushKey=publicKey||''
export function validSubscription(s){
  try{
    const u=new URL(s.endpoint)
    const destination=/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)$/
    return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&destination.test(u.hostname)
      &&s.endpoint.length<2048&&/^[\w-]{87}$/.test(s.keys.p256dh)&&/^[\w-]{22}$/.test(s.keys.auth)
  }catch{return false}
}
export function notify(a){
  if(!publicKey||!privateKey)return
  for(const sub of a.subscriptions||[]){
    if(validSubscription(sub))sendNotification(sub,JSON.stringify({title:'BİLİK AI',body:'Müraciətində yenilik var. İzləmə səhifəsinə bax.'}),{
      vapidDetails:{subject:'https://bdu-muraciet-fsjm.onrender.com',publicKey,privateKey},TTL:3600,timeout:5000
    }).catch(()=>{})
  }
}
