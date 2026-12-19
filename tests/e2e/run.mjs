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
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(origin);await page.locator('.public-hero h1').waitFor();await page.screenshot({path:out+'/home-desktop.png',fullPage:true})
 assert.equal(await page.getByRole('heading',{name:'Universitetlə əlaqə daha asandır.'}).count(),1);pass('public editorial home')
 assert.equal(await page.locator('#main-nav a').count(),4)
 assert.equal(await page.locator('.workspace-sidebar').count(),0)
 assert.equal(await page.locator('#site-header #main-nav').evaluate(el=>getComputedStyle(el).flexDirection),'row')
 assert.equal(await page.locator('.public-hero-media img').evaluate(el=>el.complete&&el.naturalWidth>0),true)
 assert.equal(await page.locator('#main-nav a[aria-current="page"]').getAttribute('href'),'/')
 pass('desktop navigation and current route')
 await page.locator('#quick-track-code').fill('BDU-2026-0123456789ABCDEF0123')
 await page.locator('#quick-track-form button').click()
 assert.equal(new URL(page.url()).pathname,'/track')
 assert.equal(new URL(page.url()).search,'')
 assert.equal(await page.locator('#track-code').inputValue(),'BDU-2026-0123456789ABCDEF0123')
 assert.equal(await page.locator('#track-access-key').inputValue(),'')
 assert.equal(await page.locator('#main-nav a[aria-current="page"]').getAttribute('href'),'/track')
 await page.locator('#main-nav a[href="/"]').click()
 pass('private quick tracking navigation')
 await page.locator('[data-apply-category="it"]').click()
 assert.equal(await page.locator('#f-category').inputValue(),'it')
 await page.locator('#f-category').selectOption('')
 await page.locator('#main-nav a[href="/"]').click()
 pass('direct service category routing')
 await page.locator('#lang-select').selectOption('en')
 await page.getByRole('heading',{name:'Connecting with your university, made easier.'}).waitFor()
 await page.locator('#lang-select').selectOption('az')
 await page.getByRole('heading',{name:'Universitetlə əlaqə daha asandır.'}).waitFor()
 pass('localized public portal')
 await page.locator('#steps-toggle').click();assert.equal(await page.locator('#steps').isVisible(),false)
 await page.locator('#steps-toggle').click();assert.equal(await page.locator('#steps').isVisible(),true)
 pass('request process toggle')
 await page.emulateMedia({reducedMotion:'reduce'})
 assert.equal(await page.locator('.request-panel').evaluate(el=>getComputedStyle(el).animationName),'none')
 await page.emulateMedia({reducedMotion:'no-preference'})
 pass('reduced-motion accessibility')
 await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:out+'/home-dark.png',fullPage:true});await page.locator('#theme-toggle').click();pass('dark/light theme')
 await page.locator('.hero-actions a[href="/apply"]').click()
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
 assert.equal(await admin.locator('.admin-sidebar').isVisible(),true);pass('admin workspace navigation')
 await admin.locator('#tickets button').first().click();await admin.locator('#status').selectOption('resolved');await admin.locator('#reply').fill('Lokal sınaq cavabı');await admin.locator('#save').click()
 await admin.getByText('Lokal sınaq cavabı',{exact:true}).waitFor();pass('admin login, record and response')
 await admin.locator('#staffTab').click();await admin.getByText('Əməkdaşlar və rollar').waitFor();await admin.screenshot({path:out+'/admin.png',fullPage:true});pass('super admin roster and audit')
 await page.locator('#track-exit-btn').click();await page.locator('#track-code').fill(code);await page.locator('#track-access-key').fill(key);await page.locator('#track-submit').click()
 await page.getByText('Lokal sınaq cavabı',{exact:true}).waitFor();pass('updated response visible on student portal')
 await page.goto(origin);await page.locator('#home-chat-btn').click();await page.getByText('BDU-da neçə fakültə var?',{exact:true}).first().click();await page.getByText('16 fakültə',{exact:true}).waitFor();pass('local AI retrieval')
 await page.setViewportSize({width:390,height:844});await page.goto(origin);await page.screenshot({path:out+'/home-mobile.png',fullPage:true})
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);pass('mobile home no horizontal overflow')
 assert.equal(await page.locator('#site-header').evaluate(el=>getComputedStyle(el).position),'sticky')
 assert.equal(await page.locator('#main-nav a:visible').count(),4)
 pass('mobile service navigation')
 for(const lang of ['az','en','ru','tr']){
   await page.locator('#lang-select').selectOption(lang)
   for(const width of [320,390,768,900,1024,1440]){
     await page.setViewportSize({width,height:900})
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`overflow at ${width}px in ${lang}`)
     assert.equal(await page.locator('#main-nav a:visible').count(),4)
     assert.equal(await page.locator('#site-header').evaluate(el=>{let r=el.querySelector('#main-nav').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}),true,`nav outside viewport at ${width}px in ${lang}`)
   }
 }
 await page.locator('#lang-select').selectOption('az')
 await page.setViewportSize({width:390,height:844})
 pass('all four languages at six responsive widths')
 await page.goto(origin+'/account');await page.locator('#account-content').waitFor();await page.screenshot({path:out+'/account-mobile.png',fullPage:true});pass('mobile account page')
 assert.deepEqual(errors,[]);pass('no uncaught JS exceptions')
 console.log('RESULT:',checks,'passed')
}catch(e){console.error('FAIL:',e);console.log('RESULT:',checks,'passed, 1 failed');process.exitCode=1}
finally{await browser?.close();backend?.close();site?.close()}
