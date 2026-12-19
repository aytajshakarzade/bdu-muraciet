import test from 'node:test';
import assert from 'node:assert/strict';
import {quickReply,wantsAppeal} from '../../public/js/dialogue.js';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('Information requests and negative intent never open a draft',()=>{
  for(const question of ['BDU-da neçə fakültə var?', 'Fakültə sayı','Anonim müraciət mümkündür?', 'Müraciət yaratmaq istəmirəm', 'Portal işləmirsə nə etməliyəm?', 'Salam'])
    assert.equal(wantsAppeal(question),false,question);
});

test('Personal issues and explicit requests have an optional action',()=>{
  for(const q of ['Wi-Fi işləmir','Portala daxil ola bilmirəm','Müraciət yarat','Şikayət etmək istəyirəm'])
    assert.ok(quickReply(q).offer,q);
});

test('Faculty count, alternate spellings and follow-up work without an AI connection',async()=>{
  const kb=JSON.parse(readFileSync('public/kb.json'));
  const window={};
  runInNewContext(readFileSync('public/js/ai_engine.js','utf8'),{window,fetch:async url=>{
    assert.equal(url,'/kb.json');
    return {json:async()=>kb};
  }});
  for(const q of ['BDU-da neçə fakültə var?', 'bduda nece fakulte var','Fakültələrin ümumi sayını de']){
    const result=await window.BDU_AI_CHECK(q);
    assert.equal(result.topic,'faculties');
    assert.match(result.kb_answer.answer,/16 fakültə/);
    const follow=quickReply('Hansılardır?',result.topic);
    assert.match((await window.BDU_AI_CHECK(follow.lookup)).kb_answer.answer,/16\. Tətbiqi/);
  }
  assert.equal(quickReply('Hansılardır?'),null);
});

test('Tracking instructions require a private key and not just a reference code',()=>{
  for(const question of ['Müraciəti necə izləyim?', 'Anonim müraciət mümkündür?', 'Müraciəti necə göndərmək olar?']){
    const result=quickReply(question);
    assert.ok(result?.text,question);
    assert.match(result.text,/məxfi giriş açar/);
  }
});
