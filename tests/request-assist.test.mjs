import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('frontend/request-assist.js','utf8');
function fixture(){
  const window={navigator:{language:'en-US'}};
  vm.runInNewContext(source,{window,setTimeout,clearTimeout});
  const output={texts:[],statuses:[],states:[]};
  class Recognition {
    static instances=[];
    constructor(){Recognition.instances.push(this);this.aborted=false}
    start(){this.onstart?.()}
    stop(){this.onend?.()}
    abort(){this.aborted=true}
    result(text){this.onresult?.({results:[Object.assign([{transcript:text}],{isFinal:true})]})}
  }
  const create=options=>window.aylloRequestAssist.createDictation({Recognition,onText:x=>output.texts.push(x),onStatus:x=>output.statuses.push(x),onState:x=>output.states.push(x),...options});
  return {Recognition,output,create};
}
test('dictation preserves existing text and does not duplicate repeated final results',()=>{
  const {Recognition,output,create}=fixture();const session=create();session.start('A small desk');
  const recognizer=Recognition.instances[0];recognizer.result('Preferably narrow.');recognizer.result('Preferably narrow.');
  assert.equal(output.texts.at(-1),'A small desk\nPreferably narrow.');assert.equal(output.states.at(-1),true);
  session.stop();assert.equal(output.states.at(-1),false);assert.ok(recognizer.aborted);
});
test('navigation disposal prevents late speech results from changing another form',()=>{
  const {Recognition,output,create}=fixture();let current=true;const session=create({isCurrent:()=>current});session.start();
  const recognizer=Recognition.instances[0],late=recognizer.onresult;current=false;session.dispose();late({results:[Object.assign([{transcript:'Late words'}],{isFinal:true})]});
  assert.equal(output.texts.length,0);assert.ok(recognizer.aborted);
});
test('permission errors retain text and reset listening controls',()=>{
  const {Recognition,output,create}=fixture();const session=create();session.start('My original description');
  Recognition.instances[0].onerror({error:'not-allowed'});assert.equal(output.texts.length,0);assert.equal(output.states.at(-1),false);assert.ok(output.statuses.at(-1).includes('permission'));
});
test('unsupported dictation and constructor failures leave typing available',()=>{
  const {output,create}=fixture();create({Recognition:null}).start();assert.ok(output.statuses.at(-1).includes('not supported'));
  create({Recognition:class {constructor(){throw new Error('not allowed')}}}).start();assert.ok(output.statuses.at(-1).includes('type'));
});
test('dictation respects the description limit and stops after its time limit',async()=>{
  const {Recognition,output,create}=fixture();const session=create({maxLength:20});session.start();Recognition.instances[0].result('x'.repeat(50));assert.equal(output.texts[0].length,20);assert.ok(Recognition.instances[0].aborted);
  const timed=create({timeout:10});timed.start();await new Promise(resolve=>setTimeout(resolve,25));assert.ok(Recognition.instances[1].aborted);assert.equal(output.states.at(-1),false);
});
