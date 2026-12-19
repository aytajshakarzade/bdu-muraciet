import test from 'node:test'
import assert from 'node:assert/strict'
import {draft,metrics,matches} from '../../public/js/workflow.js'
const q='BDU-da günorta növbəsində oxuyuram, amma müəllim dərsi saat 11:50-yə təyin edib. Bununla bağlı nə edə bilərəm?'
test('schedule draft',()=>assert.deepEqual(draft(q),{category:'tedris',subject:'Dərs cədvəlində uyğunsuzluq',description:q}))
const a={code:'A',description:'Kitabxanada internet işləmir',subject:'İnternet',cluster:'1'}
const b={code:'B',description:'Kitabxanada Wi-Fi işləmir',subject:'Şəbəkə'}
test('related issues',()=>assert.deepEqual(matches(a,[a,b,{code:'C',description:q}]).map(x=>x.b.code),['B']))
test('exclude linked',()=>assert.equal(matches(a,[{...b,cluster:'1'}]).length,0))
test('dashboard',()=>assert.deepEqual(metrics([a,{...b,cluster:'1',status:'resolved',created_at:'2026-02-01T10:00Z',history:[{type:'status',status:'resolved',at:'2026-02-01T12:00Z'}]}],()=> 'IT'),{average:'2.0',loads:[['IT',1]],issues:[['İnternet',2]]}))
