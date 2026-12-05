import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {relevance,validAttributes} from "../lib/community/matching.ts";
import {milesBetween,placeKey} from "../lib/community/places.ts";
import {prohibitedItem} from "../lib/community/prohibited.ts";
import {createMatches,currentMatches,areBlocked} from "../lib/community/service.ts";
import {communityApi} from "../lib/community/api.ts";
import {suggestAttributes,draftRequest,guideRequest} from "../lib/community/enrichment.ts";
import {voiceApi} from "../lib/voice/api.ts";
import {TwilioVerify,VerificationError,verificationFailure} from "../lib/voice/provider.ts";
import {unseal} from "../lib/voice/privacy.ts";

class Statement {
  sqlite:DatabaseSync;sql:string;args:any[];
  constructor(sqlite:DatabaseSync,sql:string,args:any[]=[]){this.sqlite=sqlite;this.sql=sql;this.args=args}
  bind(...args:any[]){return new Statement(this.sqlite,this.sql,args)}
  runNow(){return {success:true,meta:{changes:Number(this.sqlite.prepare(this.sql).run(...this.args).changes)}}}
  async run(){return this.runNow()}
  async first<T=any>(){return (this.sqlite.prepare(this.sql).get(...this.args)||null) as T|null}
  async all<T=any>(){return {results:this.sqlite.prepare(this.sql).all(...this.args) as T[],success:true}}
}
class LocalDB {
  sqlite=new DatabaseSync(":memory:");
  constructor(){for(const f of readdirSync("drizzle").filter(f=>f.endsWith('.sql')).sort())this.sqlite.exec(readFileSync('drizzle/'+f,'utf8'))}
  prepare(sql:string){return new Statement(this.sqlite,sql)}
  async batch(statements:Statement[]){this.sqlite.exec('BEGIN');try{const r=statements.map(s=>s.runNow());this.sqlite.exec('COMMIT');return r}catch(e){this.sqlite.exec('ROLLBACK');throw e}}
}
const item:any={id:'item',owner_id:'giver',title:'Grey study chair',description:'Small chair with wooden legs',kind:'offer',category:'furniture',status:'available',area:'Maplewood',condition:'Good',call_opt_in:0};
const need:any={id:'need',user_id:'recipient',title:'One study chair',description:'A small chair',category:'furniture',area:' maplewood ',status:'open',call_opt_in:0};
const blank={objectType:'',size:'',color:'',material:'',condition:''};
async function fixture(){
  const local=new LocalDB(),db=local as unknown as D1Database,now=Date.now();
  await local.prepare("INSERT INTO listings(id,owner_id,name,title,description,category,kind,condition,area,pickup,photos,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,'[]','available',?,?)").bind(item.id,item.owner_id,'Gina',item.title,item.description,item.category,item.kind,item.condition,item.area,'Weekend at a public place',now,now).run();
  await local.prepare("INSERT INTO needs(id,user_id,title,category,area,description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,'open',?,?)").bind(need.id,need.user_id,need.title,need.category,need.area,need.description,now,now).run();
  return {local,db};
}
async function api(db:D1Database,user:string,path:string,method='GET',data:any={}){
  return communityApi(new Request('https://ayllo.example/api/'+path,{method}),path.split('/'),user,db,{},data);
}
test('relevance works without phone consent, rejects different items, areas and size conflicts',()=>{
  assert.equal(relevance(item,need)?.label,'Strong match');
  for(const other of [{...item,title:'Green sofa',description:'Large couch'},{...item,area:'Elsewhere'},{...item,status:'reserved'},{...item,owner_id:'recipient'},{...item,title:'Used phone',description:'An unlocked smartphone'},{...item,description:'A large chair'}])assert.equal(relevance(other,need),null);
  assert.equal(relevance(item,{...need,status:'fulfilled'}),null);
  assert.equal(validAttributes({...blank,color:'<script>'}),null);
  assert.equal(validAttributes({...blank,objectType:'weapon'}),null);
  assert.ok(relevance({...item,attributes:JSON.stringify({...blank,color:'grey'})},{...need,attributes:JSON.stringify({...blank,color:'grey'})})?.reason.includes('matching color: grey'));
});
test('matches persist, deduplicate, remain private and keep read state on recomputation',async()=>{
  const {db}=await fixture();await createMatches(db,{listingId:'item'});await createMatches(db,{needId:'need'});
  const matches=await currentMatches(db,'recipient');assert.equal(matches.length,1);assert.equal(matches[0].read,false);assert.ok(matches[0].reason.includes('same neighborhood'));
  assert.equal((await currentMatches(db,'stranger')).length,0);
  assert.equal((await api(db,'stranger','matches/'+matches[0].id,'PATCH',{action:'read'})).status,404);
  assert.equal((await api(db,'recipient','matches/'+matches[0].id,'PATCH',{action:'read'})).status,200);
  await createMatches(db,{listingId:'item'});assert.equal((await currentMatches(db,'recipient'))[0].read,true);
  const serialized=JSON.stringify(matches);for(const secret of ['giver_id','owner_id','recipient_id','phone_cipher'])assert.ok(!serialized.includes(secret));
});
test('stale availability, closed needs and edited details remove old alerts immediately',async()=>{
  const {local,db}=await fixture();await createMatches(db,{needId:'need'});
  await local.prepare("UPDATE listings SET status='reserved' WHERE id='item'").run();assert.equal((await currentMatches(db,'recipient')).length,0);
  await local.prepare("UPDATE listings SET status='available' WHERE id='item'").run();
  await local.prepare("UPDATE needs SET status='fulfilled' WHERE id='need'").run();assert.equal((await currentMatches(db,'recipient')).length,0);
  await local.prepare("UPDATE needs SET status='open',area='Elsewhere' WHERE id='need'").run();assert.equal((await currentMatches(db,'recipient')).length,0);
  await local.prepare("UPDATE needs SET area='Maplewood' WHERE id='need'").run();
  const match=(await currentMatches(db,'recipient'))[0];await api(db,'recipient','matches/'+match.id,'PATCH',{action:'dismiss'});await createMatches(db,{needId:'need'});assert.equal((await currentMatches(db,'recipient')).length,0);
});
test('blocking removes matches, releases a mutual reservation, clears private plans and withdraws requests',async()=>{
  const {local,db}=await fixture();await createMatches(db,{needId:'need'});
  await local.prepare("INSERT INTO requests(id,listing_id,requester_id,need_id,name,message,created_at,expires_at) VALUES('req','item','recipient','need','Maya','Saturday works',1,9999999999999)").run();
  await local.prepare("UPDATE listings SET status='reserved',recipient_id='recipient',recipient_need_id='need',handoff_notes='private address' WHERE id='item'").run();
  await local.prepare("UPDATE needs SET status='reserved',reserved_listing_id='item' WHERE id='need'").run();
  const result=await api(db,'giver','safety','POST',{action:'block',targetType:'request',targetId:'req'});assert.equal(result.status,200);
  assert.ok(await areBlocked(db,'giver','recipient'));assert.ok(await areBlocked(db,'recipient','giver'));
  assert.equal((await currentMatches(db,'recipient')).length,0);
  const listing=await local.prepare("SELECT * FROM listings WHERE id='item'").first<any>();assert.equal(listing.status,'available');assert.equal(listing.handoff_notes,null);assert.equal(listing.recipient_id,null);
  assert.equal((await local.prepare("SELECT status FROM needs WHERE id='need'").first<any>()).status,'open');
  assert.equal((await local.prepare("SELECT withdrawn FROM requests WHERE id='req'").first<any>()).withdrawn,1);
  const blocks:any=await (await api(db,'giver','safety')).json();assert.equal(blocks.blocks.length,1);assert.ok(!JSON.stringify(blocks).includes('blocked_id'));
  assert.equal((await api(db,'stranger','safety/'+blocks.blocks[0].id,'PATCH')).status,404);
  assert.equal((await api(db,'giver','safety/'+blocks.blocks[0].id,'PATCH')).status,200);assert.equal(await areBlocked(db,'giver','recipient'),false);
});
test('reports authorize the target and do not expose reports to other users',async()=>{
  const {db,local}=await fixture();
  assert.equal((await api(db,'stranger','safety','POST',{action:'report',targetType:'request',targetId:'missing',reason:'spam'})).status,404);
  for(let n=0;n<2;n++)assert.equal((await api(db,'recipient','safety','POST',{action:'report',targetType:'listing',targetId:'item',reason:'misleading',details:'Wrong dimensions'})).status,200);
  assert.equal((await local.prepare('SELECT count(*) AS count FROM reports').first<any>()).count,1);
  assert.deepEqual(await (await api(db,'stranger','safety')).json(),{blocks:[]});
});
test('provider suggestions are disabled by default and fail safely without making a fake success',async()=>{
  let calls=0;const fetcher:any=async()=>{calls++;return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({...blank,objectType:'chair',color:'grey'})}]}]})};
  assert.equal(await suggestAttributes({},'Chair','Grey chair',undefined,fetcher),null);assert.equal(calls,0);
  const env={AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:'unit-test-not-real'};
  assert.equal((await suggestAttributes(env,'Chair','Grey chair',undefined,fetcher))?.color,'grey');assert.equal(calls,1);
  assert.equal(await suggestAttributes(env,'Chair','Grey chair',undefined,(async()=>Response.json({error:'rate limited'},{status:429})) as any),null);
  assert.equal(await suggestAttributes(env,'Chair','Grey chair',undefined,(async()=>{throw new Error('timeout')}) as any),null);
  assert.equal(await suggestAttributes(env,'Chair','Grey chair',undefined,(async()=>Response.json({output:[{content:[{type:'output_text',text:'{"objectType":"weapon"}'}]}]})) as any),null);
});
test('AI endpoint defaults to unavailable; need detail updates enforce ownership and invalidate old matches',async()=>{
  const {db}=await fixture();assert.deepEqual(await (await api(db,'recipient','enrichment','POST',{})).json(),{available:false,attributes:null,message:'AI suggestions are not connected. You can enter matching details yourself; text matching still works.'});
  const data={action:'details',area:'Maplewood',description:'A small chair',attributes:{...blank,objectType:'chair'}};
  assert.equal((await api(db,'stranger','needs/need','PATCH',data)).status,409);
  assert.equal((await api(db,'recipient','needs/need','PATCH',data)).status,200);assert.equal((await currentMatches(db,'recipient')).length,1);
  await api(db,'recipient','needs/need','PATCH',{...data,area:'Elsewhere'});assert.equal((await currentMatches(db,'recipient')).length,0);
});
test('trial verification rejects other numbers before provider access, and only approved checks verify',async()=>{
  const {local,db}=await fixture();let sends=0;
  const key=Buffer.alloc(32,7).toString('base64');
  const env={VOICE_VERIFICATION_ENABLED:'true',VOICE_CALLS_ENABLED:'false',VOICE_MODE:'test',TWILIO_TRIAL_MODE:'true',VOICE_TEST_NUMBERS:'+12125550102,+12125550103',PHONE_ENCRYPTION_KEY:key,TWILIO_ACCOUNT_SID:'unit-account',TWILIO_AUTH_TOKEN:'unit-token',TWILIO_VERIFY_SERVICE_SID:'unit-service'};
  const user={userId:'recipient',displayName:'Maya',fullName:'Maya'};
  const provider={async start(number:string){sends++;assert.equal(number,'+12125550102')},async check(_number:string,code:string){return code==='123456'}};
  const invoke=(action:string,payload:any)=>voiceApi(new Request('https://ayllo.example/api/voice/'+action,{method:'POST'}),['voice',action],user,db,env,payload,provider);
  assert.equal((await invoke('verification',{phone:'+12125550999',firstName:'Maya',verificationConsent:true})).status,403);assert.equal(sends,0);
  assert.equal((await invoke('verification',{phone:'+12125550102',firstName:'Maya',verificationConsent:false})).status,400);assert.equal(sends,0);
  assert.equal((await invoke('verification',{phone:'+12125550102',firstName:'Maya',verificationConsent:true})).status,200);assert.equal(sends,1);
  assert.equal((await invoke('verification',{phone:'+12125550102',firstName:'Maya',verificationConsent:true})).status,429);assert.equal(sends,1);
  assert.equal((await invoke('verification-check',{code:'000000'})).status,400);
  assert.equal((await local.prepare("SELECT verified_at FROM phone_profiles WHERE user_id='recipient'").first<any>()).verified_at,null);
  assert.equal((await invoke('verification-check',{code:'123456'})).status,200);
  const profile=await local.prepare("SELECT * FROM phone_profiles WHERE user_id='recipient'").first<any>();assert.ok(profile.verified_at);assert.equal(profile.paused,1);assert.equal(await unseal(profile.phone_cipher,key),'+12125550102');
});
test('Twilio adapter uses the environment service and safe structured errors',async()=>{
  const env={VOICE_VERIFICATION_ENABLED:'true',PHONE_ENCRYPTION_KEY:'unit-key',TWILIO_ACCOUNT_SID:'unit-account',TWILIO_AUTH_TOKEN:'unit-token',TWILIO_VERIFY_SERVICE_SID:'VA-trial-service'};
  const captured:any[]=[];
  const twilio=new TwilioVerify(env,(async(url:any,options:any)=>{captured.push({url,options});return Response.json({status:url.endsWith('VerificationCheck')?'approved':'pending'})}) as any);
  await twilio.start('+12125550102');assert.ok(await twilio.check('+12125550102','123456'));
  assert.equal(captured[0].url,'https://verify.twilio.com/v2/Services/VA-trial-service/Verifications');
  assert.equal(captured[0].options.headers.Authorization,'Basic '+btoa('unit-account:unit-token'));
  assert.equal(captured[0].options.body.get('Channel'),'sms');assert.equal(captured[1].options.body.get('Code'),'123456');
  for(const [code,status,word] of [[21608,403,'trial'],[20003,503,'credentials'],[60203,429,'limit'],[20404,400,'expired']] as const){
    const failure=verificationFailure(new VerificationError(code,400),code===20404);assert.equal(failure.status,status);assert.ok(failure.message.includes(word));
  }
  const errorProvider=new TwilioVerify(env,(async()=>Response.json({code:21608,message:'Private provider response with a phone number'},{status:400})) as any);
  await assert.rejects(errorProvider.start('+12125550102'),e=>e instanceof VerificationError&&e.code===21608&&!e.message.includes('Private'));
});
test('request writing is text-only, disabled without configuration and validates its editable output',async()=>{
  let requests=0,captured:any;
  const fetcher:any=async(_url:any,options:any)=>{requests++;captured=JSON.parse(options.body);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({title:'Looking for a small desk',description:'I’m looking for a small desk for studying.'})}]}]})};
  assert.equal(await draftRequest({},'A small desk',fetcher),null);assert.equal(requests,0);
  const env={AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:'unit-test-not-real'};
  const draft=await draftRequest(env,'I need a small desk for studying.',fetcher);assert.equal(draft?.title,'Looking for a small desk');
  assert.equal(captured.store,false);assert.ok(!JSON.stringify(captured).includes('input_image'));assert.equal(JSON.parse(captured.input).notes,'I need a small desk for studying.');
  assert.equal(await draftRequest(env,'Small desk',(async()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({title:'x'.repeat(91),description:'Desk'})}]}]})) as any),null);
  assert.equal(await draftRequest(env,'Small desk',(async()=>{throw new Error('timeout')}) as any),null);
  const {db}=await fixture();const result=await api(db,'recipient','enrichment','POST',{action:'request-draft',notes:'A small desk',consent:true});
  const body:any=await result.json();assert.equal(body.available,false);assert.equal(body.draft,null);assert.ok(body.message.includes('edit and publish'));
});
test('live conversation stays off by default and validates facts before allowing a summary',async()=>{
  let requests=0,captured:any;
  const fields={item:'a small desk',details:'Flexible on color',area:'',pickup:'',name:'Maya'};
  const input={answer:'A small desk',question:'What item do you need?',fields,turn:1};
  const fetcher:any=async(_url:any,options:any)=>{requests++;captured=JSON.parse(options.body);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({question:'Which neighborhood should we look in?',ready:false,fields})}]}]})};
  assert.equal(await guideRequest({},input,fetcher),null);assert.equal(requests,0);
  const env={AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:'unit-test-not-real'};
  const response=await guideRequest(env,input,fetcher);assert.equal(response?.question,'Which neighborhood should we look in?');assert.equal(response?.ready,false);assert.equal(captured.store,false);assert.ok(!JSON.stringify(captured).includes('input_image'));
  const fakeOutput=(value:any)=>(async()=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]})) as any;
  assert.equal(await guideRequest(env,input,fakeOutput({question:'Ready',ready:true,fields})),null,'Missing neighborhood must block a summary');
  assert.equal(await guideRequest(env,input,fakeOutput({question:'Ready',ready:true,fields:{...fields,area:'Maplewood',item:'x'.repeat(91)}})),null);
  assert.equal((await guideRequest(env,input,fakeOutput({question:'Review your summary',ready:true,fields:{...fields,area:'Maplewood'}})))?.ready,true);
  assert.equal(await guideRequest(env,input,(async()=>{throw new Error('timeout')}) as any),null);
  const filled={item:'a small desk',details:'Narrow',area:'Maplewood',pickup:'Weekends',name:'Maya'};
  assert.equal((await guideRequest(env,input,fakeOutput({question:'Any drawers?',ready:false,fields:filled})))?.ready,true,'A complete summary must stop the conversation');
  const requiredOnly={...filled,details:'',pickup:''};
  assert.equal((await guideRequest(env,input,fakeOutput({question:'Any size preference?',ready:false,fields:requiredOnly})))?.ready,false,'Early turns may still ask optional questions');
  assert.equal((await guideRequest(env,{...input,turn:5},fakeOutput({question:'Any size preference?',ready:false,fields:requiredOnly})))?.ready,true,'Late turns finish once required facts exist');
  const {db}=await fixture();const result=await api(db,'recipient','enrichment','POST',{action:'request-conversation',...input,consent:true});const body:any=await result.json();assert.equal(body.available,false);assert.equal(body.turn,null);
});

test('any item can be matched, across categories, and phones never match chairs',()=>{
  const phone={...item,title:'Used phone',description:'An unlocked smartphone',category:'electronics'};
  assert.ok(relevance(phone,{...need,title:'Looking for a phone',description:'Any phone that works',category:'other'}));
  assert.equal(relevance(phone,need),null);
});
test('the travel radius from My area widens matches only for neighborhoods Ayllo can place',()=>{
  const harlem={...need,area:'Harlem'},nearby={...item,area:'East Harlem'},far={...item,area:'Bay Ridge'};
  assert.equal(placeKey('Harlem, Manhattan'),'harlem');assert.equal(placeKey('Bed-Stuy'),'bed stuy');assert.equal(placeKey('Downtown Brooklyn'),'downtown brooklyn');
  assert.ok((milesBetween('Harlem','East Harlem')||0)<2);
  assert.equal(relevance(nearby,harlem),null,'Radius 0 means my neighborhood only');
  const match=relevance(nearby,{...harlem,radius:3});assert.ok(match?.reason.includes('within 3 mi'));
  assert.equal(relevance(far,{...harlem,radius:5}),null);
  assert.ok(relevance({...item,area:'Harlem, Manhattan'},harlem)?.reason.includes('same neighborhood'));
  assert.equal(relevance({...item,area:'Maplewood'},{...need,area:'Oak Park',radius:10}),null,'Unknown neighborhoods only match by name');
});
test('weapons, tasers, drugs and similar items are refused, ordinary tools are not',async()=>{
  for(const t of ['I need a taser','a stun gun','a Glock','pepper spray','an AR-15','some weed','a phone and a gun','brass knuckles'])assert.equal(prohibitedItem(t),true,t);
  for(const t of ['a phone','a hot glue gun','kitchen knives','a weed trimmer','wine glasses','a bullet journal','a toy gun'])assert.equal(prohibitedItem(t),false,t);
  const {db}=await fixture();let calls=0;
  const env={AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:'unit-test-not-real'};
  const fields={item:'a chair',details:'',area:'Harlem',pickup:'',name:'Maya'};
  const realFetch=globalThis.fetch;globalThis.fetch=(async()=>{calls++;throw new Error('must not call the AI')}) as any;
  try{
    const result=await communityApi(new Request('https://ayllo.test/api/enrichment',{method:'POST'}),['enrichment'],'recipient',db,env,{action:'request-conversation',answer:'Actually I need a taser',question:'Any pickup preferences?',fields,turn:2,consent:true});
    const body:any=await result.json();assert.equal(calls,0);assert.ok(body.turn.question.includes('weapons'));assert.equal(body.turn.ready,false);assert.equal(body.turn.fields.item,'a chair');
  }finally{globalThis.fetch=realFetch}
});
test('the conversation sends its history and keeps the profile neighborhood even if the model drops it',async()=>{
  let captured:any;const env={AI_MATCHING_ENABLED:'true',OPENAI_API_KEY:'unit-test-not-real'};
  const fields={item:'a chair',details:'',area:'Harlem',pickup:'',name:'Maya'};
  const fetcher:any=async(_u:any,o:any)=>{captured=JSON.parse(o.body);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify({question:'Got it, a phone instead. Any model or size?',ready:false,fields:{...fields,item:'a phone',area:''}})}]}]})};
  const history=[{q:'How can I help you today?',a:'A chair'}];
  const reply=await guideRequest(env,{answer:'phone',question:'Any color?',fields,turn:1,history},fetcher);
  assert.deepEqual(JSON.parse(captured.input).history,history);assert.ok(captured.instructions.includes('change their mind'));
  assert.equal(reply?.fields.item,'a phone');assert.equal(reply?.fields.area,'Harlem');
});

test("CUNY campuses work as an area, with common spellings", async () => {
  const { milesBetween, placeKey } = await import("../lib/community/places.ts");
  assert.equal(placeKey("Borough of Manhattan Community College"), "bmcc");
  assert.equal(placeKey("Hunter"), "hunter college");
  assert.equal(milesBetween("BMCC", "Borough of Manhattan Community College"), 0);
  const near = milesBetween("BMCC", "Tribeca");
  assert.ok(near !== null && near < 1);
});

test("a textbook request matches a textbook on the same campus, food matches groceries", () => {
  const offer = (title: string, description: string, area: string) => ({ kind: "offer", status: "available", owner_id: "giver", title, description, area, condition: "Good" } as any);
  const ask = (title: string, description: string, area: string, radius: number) => ({ status: "open", user_id: "student", title, description, area, radius } as any);
  const book = relevance(offer("Calculus textbook", "Stewart 8th edition", "Hunter College"), ask("Need a calculus book", "for MAT 201", "hunter", 0));
  assert.ok(book && book.reason.includes("same campus"), JSON.stringify(book));
  assert.equal(book?.label, "Strong match");
  const food = relevance(offer("Sealed pantry box", "rice, pasta and canned beans", "BMCC"), ask("Groceries for the week", "any food helps", "Tribeca", 1));
  assert.ok(food, "food should match groceries within 1 mi");
  assert.equal(relevance(offer("Graphing calculator", "TI-84", "BMCC"), ask("Need food", "groceries", "BMCC", 0)), null);
});
