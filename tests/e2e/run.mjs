// Never writes to the live portal: real backend + encrypted in-memory storage, local static origin.
import {createServer} from 'node:http'
import {readFile,stat,mkdir} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {scryptSync} from 'node:crypto'
process.env.NODE_ENV='test'
process.env.BDU_TEST_STORAGE='memory'
process.env.VAULT_KEY='2'.repeat(64)
const password='local-browser-test-password'
const salt='2'.repeat(32),password_hash=salt+':'+scryptSync(password,salt,64).toString('hex')
process.env.ADMIN_ACCOUNTS_JSON=JSON.stringify([{id:'owner',role:'super_admin',units:[],password_hash}])
const root=resolve('public')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'}
let backend,site,browser,api,origin
const listen=async server=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));return 'http://127.0.0.1:'+server.address().port}
const out=process.env.E2E_ARTIFACTS||'test-results'
let checks=0
const pass=label=>{checks++;console.log('PASS:',label)}
try{
 site=createServer(async(req,res)=>{
   try{
     const pathname=new URL(req.url,'http://localhost').pathname
     if(pathname==='/js/env.js'){res.setHeader('content-type','text/javascript');res.end('window.__BDU_ENV__='+JSON.stringify({API_BASE_URL:api,SUPABASE_URL:'http://127.0.0.1:1',SUPABASE_PUBLISHABLE_KEY:'test-only'}));return}
     const file=['/','/apply','/track','/account'].includes(pathname)?resolve(root,'index.html'):resolve(root,'.'+pathname)
     if(!file.startsWith(root+'/')||!(await stat(file)).isFile())throw Error('not found')
     res.setHeader('content-type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file))
   }catch{res.writeHead(404);res.end()}
 })
 origin=await listen(site);process.env.PORTAL_ORIGIN=origin
 const {app}=await import('../../server/index.mjs')
 backend=app.listen(0,'127.0.0.1');await new Promise(r=>backend.once('listening',r));api='http://127.0.0.1:'+backend.address().port
 await mkdir(out,{recursive:true})
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']})
 const ctx=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'})
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());return (u.origin===origin||u.origin===api||u.protocol==='data:'||u.protocol==='blob:')?route.continue():route.abort()})
 const page=await ctx.newPage();const errors=[],missing=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.request().method()==='GET'&&r.status()>=400)missing.push(r.url())})
 await page.goto(origin);await page.locator('.welcome h1').waitFor();await page.screenshot({path:out+'/home-desktop.png',fullPage:true})
 assert.equal(await page.getByRole('heading',{name:/Sənin müraciətin/}).count(),1);pass('desktop home and revised title')
 assert.equal(await page.locator('.platform-face').count(),6);assert.equal(await page.locator('.scene-tile').count(),3)
 const hero=await page.locator('.welcome').boundingBox()
 await page.mouse.move(hero.x+hero.width*.8,hero.y+hero.height*.3)
 await page.waitForFunction(()=>document.querySelector('.scene-world').style.getPropertyValue('--ry')!=='0deg'&&!!document.querySelector('.scene-world').style.getPropertyValue('--ry'))
 await page.mouse.move(5,5);await page.waitForFunction(()=>document.querySelector('.scene-world').style.getPropertyValue('--ry')==='0deg')
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.spatial-scene img')).every(img=>img.complete&&img.naturalWidth>0))
 assert.equal(await page.locator('.tile-note img').getAttribute('src'),'/img/note.webp')
 pass('3D geometry, pointer parallax and reset')
 await page.emulateMedia({reducedMotion:'reduce'})
 assert.equal(await page.locator('.scene-world').evaluate(el=>getComputedStyle(el).transform),'none')
 assert.equal(await page.locator('.scene-mascot').evaluate(el=>getComputedStyle(el).animationName),'none')
 await page.emulateMedia({reducedMotion:'no-preference'})
 pass('reduced-motion accessibility')
 await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await page.screenshot({path:out+'/home-dark.png',fullPage:true});await page.locator('#theme-toggle').click();pass('dark/light theme')
 const manifest=await (await page.request.get(origin+'/manifest.webmanifest')).json()
 for(const icon of manifest.icons)assert.equal((await page.request.get(origin+icon.src)).status(),200,icon.src)
 pass('PWA manifest icons available')
 const temporaryCode='BDU-2026-0123456789ABCDEF0123'
 await page.locator('#quick-lookup-code').fill(temporaryCode)
 await page.locator('#quick-lookup-form button').click()
 await page.waitForURL('**/track')
 assert.equal(await page.locator('#track-code').inputValue(),temporaryCode)
 assert.equal(await page.locator('#track-access-key').inputValue(),'')
 assert.equal(new URL(page.url()).search,'')
 pass('quick lookup transfers only the code without URL leakage')
 await page.locator('#track-tab-code').focus()
 await page.keyboard.press('ArrowRight')
 assert.equal(await page.locator('#track-tab-email').getAttribute('aria-selected'),'true')
 await page.keyboard.press('ArrowLeft')
 assert.equal(await page.locator('#track-tab-code').getAttribute('aria-selected'),'true')
 pass('keyboard navigation in tracking tabs')
 await page.goto(origin)
 await page.locator('[data-quick-category="it"]').click()
 await page.waitForURL('**/apply')
 assert.equal(await page.locator('#f-category').inputValue(),'it')
 await page.locator('#f-category').selectOption('')
 pass('category shortcut opens the correct form')

 await page.screenshot({path:out+'/apply-desktop.png',fullPage:true})
 await page.locator('[data-next="2"]').click()
 assert.ok((await page.locator('#f-category-error').textContent()).length);pass('form validation')
 await page.locator('#f-category').selectOption('kitabxana')
 await page.locator('#f-subject').fill('Lokal brauzer testi')
 await page.locator('#f-description').fill('Bu tamamilə lokal sınaq üçün hazırlanmış anonim müraciətdir.')
 await page.locator('[data-next="2"]').click()
 await page.locator('#f-type-anon').check()
 await page.locator('#f-consent').check()
 await page.locator('[data-next="3"]').click()
 await page.locator('#submit-appeal').click()
 await page.locator('#apply-success:not([hidden])').waitFor({timeout:15000})
 const code=await page.locator('#success-code').textContent(),key=await page.locator('#success-access-key').textContent()
 assert.match(code,/^BDU-\d{4}-[A-F0-9]{20}$/);assert.match(key,/^[A-F0-9]{32}$/);pass('anonymous submission, reference and private key')
 await page.locator('#success-track-btn').click();await page.locator('#track-result:not([hidden])').waitFor();await page.screenshot({path:out+'/tracking.png',fullPage:true});pass('private tracking')
 const admin=await ctx.newPage();admin.on('pageerror',e=>errors.push(e.message));await admin.goto(api)
 await admin.locator('#login:not([hidden])').waitFor()
 await admin.locator('#username').fill('owner');await admin.locator('#password').fill(password);await admin.locator('#login button').click()
 await admin.locator('#inbox:not([hidden])').waitFor()
 await admin.screenshot({path:out+'/admin-inbox.png',fullPage:true})
 await admin.locator('#tickets button').first().click();await admin.locator('#status').selectOption('resolved');await admin.locator('#reply').fill('Lokal sınaq cavabı');await admin.locator('#save').click()
 await admin.getByText('Lokal sınaq cavabı',{exact:true}).waitFor();pass('admin login, record and response')
 await admin.locator('#staffTab').click();await admin.getByText('Əməkdaşlar və rollar').waitFor();await admin.screenshot({path:out+'/admin.png',fullPage:true});pass('super admin roster and audit')
 await page.locator('#track-exit-btn').click();await page.locator('#track-code').fill(code);await page.locator('#track-access-key').fill(key);await page.locator('#track-submit').click()
 await page.getByText('Lokal sınaq cavabı',{exact:true}).waitFor();pass('updated response visible on student portal')
 await page.goto(origin);await page.locator('#home-chat-btn').click();await page.getByText('BDU-da neçə fakültə var?',{exact:true}).first().click();await page.getByText('16 fakültə',{exact:true}).waitFor();pass('local AI retrieval')
 await page.locator('#chat-input').fill('Wi-Fi işləmir, korpusda internet bağlantısı kəsilir.')
 await page.locator('#chat-send').click()
 const plan=page.locator('.chat-plan').last()
 await plan.locator('summary').click()
 await plan.locator('[type=checkbox]').check()
 await plan.locator('details button').click()
 const receipt=page.locator('.chat-receipt')
 await receipt.waitFor()
 const chatCode=await receipt.locator('[data-receipt-code]').textContent()
 const chatKey=await receipt.locator('[data-receipt-key]').textContent()
 assert.match(chatCode,/^BDU-\d{4}-[A-F0-9]{20}$/)
 assert.match(chatKey,/^[A-F0-9]{32}$/)
 assert.equal(await page.evaluate(key=>[JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(v=>v.includes(key)),chatKey),false)
 pass('AI anonymous receipt contains both credentials; key is not persisted')
 await receipt.locator('[data-track-receipt]').click()
 await page.locator('#track-result:not([hidden])').waitFor()
 await page.locator('#track-code').fill(chatCode)
 await page.locator('#track-access-key').fill('0'.repeat(32))
 await page.locator('#track-submit').click()
 await page.waitForFunction(()=>document.querySelector('#track-error').textContent.trim().length>0)
 assert.equal(await page.locator('#track-result').isVisible(),false)
 await page.locator('#track-access-key').fill(chatKey)
 await page.locator('#track-submit').click()
 await page.locator('#track-result:not([hidden])').waitFor()
 await page.locator('#track-exit-btn').click()
 assert.equal(await page.locator('#track-access-key').inputValue(),'')
 assert.equal(await page.locator('#track-subject').textContent(),'')
 assert.equal(await page.locator('#track-result').isVisible(),false)
 pass('wrong key hides old private data, correct key recovers, exit clears result')
 await page.goto(origin)
 for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:900})
   for(const lang of ['az','en','ru','tr']){
     await page.locator('#lang-select').selectOption(lang)
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,width+'px '+lang)
   }
 }
 await page.locator('#lang-select').selectOption('az')
 pass('20 responsive viewport-language combinations')
 await page.setViewportSize({width:390,height:844});await page.goto(origin);await page.screenshot({path:out+'/home-mobile.png',fullPage:true})
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);pass('mobile home no horizontal overflow')
 assert.equal(await page.locator('.spatial-scene').isVisible(),true)
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.spatial-scene img')).every(img=>img.complete&&img.naturalWidth>0))
 pass('mobile 3D scene and image loading')
 await page.goto(origin+'/account');await page.locator('#account-content').waitFor();await page.screenshot({path:out+'/account-mobile.png',fullPage:true});pass('mobile account page')
 assert.deepEqual(errors,[]);pass('no uncaught JS exceptions')
 assert.deepEqual(missing,[]);pass('no missing first-party static assets')
 console.log('RESULT:',checks,'passed')
}catch(e){console.error('FAIL:',e);console.log('RESULT:',checks,'passed, 1 failed');process.exitCode=1}
finally{await browser?.close();backend?.close();site?.close()}
