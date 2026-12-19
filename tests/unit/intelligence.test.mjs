import test from 'node:test'
import assert from 'node:assert/strict'
import {analyse,related,forecast,compose} from '../../public/js/intelligence.js'
test('location and urgency from Azerbaijani speech',()=>{
 const d=analyse('2-ci korpus 3-cü mərtəbədə Wi-Fi işləmir')
 assert.deepEqual([d.block,d.floor,d.category],['2','3','it'])
 assert.equal(analyse('Təhlükəsizlik qaydaları nədir?').hazard,false)
 assert.equal(analyse('Yanğın yoxdur').hazard,false)
 assert.equal(analyse('Qaz sızması var').priority,'critical')
})
test('exclude other buildings and strip formal boilerplate',()=>{
 const a={code:'A',...analyse('Wi-Fi işləmir'),block:'1'}
 const b={code:'B',...analyse('İnternet yoxdur'),block:'1'}
 assert.deepEqual(related(a,[a,b,{...b,code:'C',block:'2'}]).map(x=>x.b.code),['B'])
})
test('forecasts require three completions and use the median',()=>{
 const cases=[1,2,4,90].map(h=>({category:'it',status:'resolved',created_at:new Date(0).toISOString(),history:[{at:new Date(h*3600000).toISOString(),status:'resolved'}]}))
 assert.equal(forecast(cases[0],cases.slice(0,2)),null)
 assert.deepEqual(forecast(cases[0],cases),{count:4,hours:3})
})
test('group draft never repeats the subject or student text',()=>{
 const text=compose({subject:'private',description:'private',category:'it',direction:'IT'},'resolved')
 assert.ok(!text.includes('private')&&text.includes('[nəticəni yazın]'))
})
