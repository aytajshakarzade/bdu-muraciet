const cacheName='bilik-static-8'
const shell=['/','/kb.json','/manifest.webmanifest','/img/bilik-192.png','/img/bilik-512.png','/img/buddy.webp','/img/scholar.webp','/img/logo.png','/img/note.webp','/img/lens.webp','/img/folder.webp','/css/all.min.css','/css/styles.css','/css/portal.css','/css/bilik.css','/css/campus-3d.css','/css/refine.css','/css/spatial.css','/css/polish.css']
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bilik-static-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url)
 if(r.method!=='GET'||u.origin!==location.origin||u.pathname==='/js/env.js'||u.search||!/^\/(?:$|apply\/?$|track\/?$|account\/?$|js\/|css\/|img\/|vendor\/|fonts\/|webfonts\/|kb\.json$|manifest\.webmanifest$)/.test(u.pathname))return
 event.respondWith((async()=>{
   const c=await caches.open(cacheName)
   try{
     const res=await fetch(r)
     if(res.ok && !res.redirected && res.type==='basic')await c.put(r,res.clone()).catch(()=>{})
     return res
   }catch{return (await c.match(r))||(r.mode==='navigate'?await c.match('/'):Response.error())}
 })())
})
self.addEventListener('push',e=>e.waitUntil(self.registration.showNotification('BİLİK AI',{body:'Müraciətində yenilik var. İzləmə səhifəsinə bax.',icon:'/img/bilik-192.png',tag:'bilik'})))
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.openWindow('/track'))})
