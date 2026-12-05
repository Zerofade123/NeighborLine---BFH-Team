import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../lib/platform/db.ts';
import { communityApi } from '../lib/community/api.ts';

test('conversation allowance is separate from enrichment and capped atomically', async () => {
 const db=await createTestDb();
 const day=Math.floor(Date.now()/86400000);
 await db.prepare('INSERT INTO ai_usage(id,user_id,day,count) VALUES(?,?,?,10)').bind('person:'+day,'person',day).run();
 const fields={item:'a book',details:'',area:'Harlem',pickup:'',name:'Maya'};
 let calls=0;
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{calls++;return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({intent:'request',question:'Check the draft.',ready:true,fields})}]}]});};
 try{
  const env={OPENAI_API_KEY:'fake-test-key',AYLLO_CONVERSATION_DAILY_LIMIT:'2'};
  const send=()=>communityApi(new Request('https://ayllo.test/api/enrichment',{method:'POST'}),['enrichment'],'person',db,env,{action:'request-conversation',answer:'a book',question:'What do you need?',fields,history:[],turn:0,consent:true});
  const replies=await Promise.all([send(),send(),send()]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,200,429]);
  assert.equal(calls,2,'blocked turns never reach the paid provider');
  const blocked=await replies.find(r=>r.status===429)!.json();
  assert.match(blocked.error,/2 AI conversation replies/);
  assert.match(blocked.error,/00:00 UTC/);
  assert.equal((await db.prepare('SELECT count FROM ai_usage WHERE id=?').bind('person:'+day).first<{count:number}>())!.count,10,'photo quota is unchanged');
 } finally {globalThis.fetch=original;await db.close();}
});
