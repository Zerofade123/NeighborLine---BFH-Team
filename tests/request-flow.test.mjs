import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={};vm.runInNewContext(readFileSync('frontend/request-flow.js','utf8'),{window});
const {buildDraft,questions}=window.aylloRequestFlow;
const answers={item:'a small desk',details:'A narrow desk would fit my room. Flexible on color.',area:'Maplewood',pickup:'',name:'Maya'};
test('guided questions produce a matching-ready text request without inventing preferences',()=>{
 const result=buildDraft(answers);assert.ok(result.draft);assert.equal(result.draft.kind,'request');assert.equal(result.draft.title,'Looking for a small desk');assert.equal(result.draft.area,'Maplewood');assert.equal(result.draft.name,'Maya');assert.equal(result.draft.photos.length,0);assert.equal(result.draft.callOptIn,false);assert.ok(result.draft.description.includes(answers.details));assert.equal(result.draft.pickup,'Pickup to be agreed privately.');
});
test('required details block summary generation and optional answers can stay blank',()=>{
 for(const key of ['item','area','name'])assert.ok(buildDraft({...answers,[key]:''}).error);
 assert.ok(buildDraft({...answers,details:'',pickup:''}).draft);
 for(const q of questions)assert.ok(buildDraft({...answers,[q.key]:'x'.repeat(q.max+1)}).error);
});
test('guided drafts preserve answers for editing and discard legacy request photographs',()=>{
 const base={photos:['old-photo'],title:'Old request',description:'old words'};
 const draft=buildDraft(answers,base).draft;assert.equal(draft.photos.length,0);assert.equal(draft.requestEntryMode,'guided');assert.equal(draft.requestAnswers.details,answers.details);assert.ok(!draft.description.includes('old words'));
 const edited=buildDraft({...draft.requestAnswers,area:'Brookside'},draft).draft;assert.equal(edited.area,'Brookside');assert.equal(edited.name,'Maya');
});
test('spoken answers become clean titles and skip words are recognized',()=>{
 const {skipWords}=window.aylloRequestFlow;
 assert.equal(buildDraft({...answers,item:'A reading lamp'}).draft.title,'Looking for a reading lamp');
 assert.equal(buildDraft({...answers,item:'I need a sofa.'}).draft.title,'Looking for a sofa');
 for(const word of ['skip','No','flexible','nothing.'])assert.ok(skipWords.test(word),word);
 assert.ok(!skipWords.test('Oak Park'));
});
test('a change of mind is recognized in set-question mode',()=>{
 const {changeOfMind,cleanItem}=window.aylloRequestFlow;
 for(const [said,item] of [['Actually I need a phone','a phone'],['No, actually a phone instead','a phone instead'],['wait, I changed my mind, a laptop','a laptop'],['Make it a winter coat','a winter coat']]){const m=said.match(changeOfMind);assert.ok(m,said);assert.equal(cleanItem(m[1]),item)}
 for(const said of ['Weekends','No','Harlem','Actually'])assert.ok(!(said.match(changeOfMind)?.[1]||'').trim(),said);
 assert.equal(buildDraft({...answers,item:'a phone instead'}).draft.title,'Looking for a phone');
 assert.equal(buildDraft(answers).draft.category,'other');
});
