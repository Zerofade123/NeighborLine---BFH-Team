
import { test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, type Db } from "../lib/platform/db.ts";
import { normalizePhone, seal, unseal, validWebhookAuthorization } from "../lib/voice/privacy.ts";
import { voiceConfig, type VoiceEnvironment } from "../lib/voice/config.ts";
import { rankedMatches } from "../lib/voice/matching.ts";
import { ProviderError, safeControlUrl, TwilioVerify, VapiProvider, type VoiceProvider, type CallInput } from "../lib/voice/provider.ts";
import { VoiceService } from "../lib/voice/service.ts";
import { voiceWebhook } from "../lib/voice/webhook.ts";
import { voiceApi } from "../lib/voice/api.ts";
import { callWorker } from "../lib/voice/worker.ts";
import { publishListing } from "../lib/community/publish.ts";

// Each fixture is a fresh in-memory Postgres (PGlite) with supabase/migrations applied.
class FakeProvider implements VoiceProvider {
 calls:CallInput[]=[];transfers:{id:string;number:string}[]=[];stops:string[]=[];failCreate=false;failTransfer=false;
 async createCall(input:CallInput){this.calls.push(input);if(this.failCreate)throw new ProviderError(true);return {id:"test-call-"+this.calls.length}}
 async transfer(id:string,number:string){this.transfers.push({id,number});if(this.failTransfer)throw new ProviderError(true)}
 async stop(id:string){this.stops.push(id)}
}
const key=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
const env:VoiceEnvironment={VOICE_CALLS_ENABLED:"true",VOICE_VERIFICATION_ENABLED:"true",VOICE_MODE:"test",VOICE_PUBLIC_URL:"https://ayllo.example",VOICE_TEST_NUMBERS:"+12125550101,+12125550102,+12125550103,+12125550104",PHONE_ENCRYPTION_KEY:key,VAPI_PUBLIC_KEY:"unit-test-public-key",VAPI_API_KEY:"unit-test-api-key",VAPI_ASSISTANT_ID:"unit-test-assistant",VAPI_PHONE_NUMBER_ID:"unit-test-number",VAPI_WEBHOOK_SECRET:"a-long-unit-test-webhook-secret-not-a-real-key",TWILIO_ACCOUNT_SID:"unit-test-account",TWILIO_AUTH_TOKEN:"unit-test-token",TWILIO_VERIFY_SERVICE_SID:"unit-test-service"};

async function fixture(extraRecipient=false){
 const local=await createTestDb(),db:Db=local,provider=new FakeProvider(),service=new VoiceService(db,env,provider);
 const now=Date.now();
 for(const [user,name,number]of [["giver","Gina","+12125550101"],["recipient","Maya","+12125550102"],...(extraRecipient?[["recipient-two","Alex","+12125550103"]]:[])]){
  await local.prepare("INSERT INTO phone_profiles(user_id,first_name,phone_cipher,verified_at,recipient_consent,giver_consent,paused,updated_at) VALUES(?,?,?,?,1,1,0,?)").bind(user,name,await seal(number,key),now,now).run();
 }
 await local.prepare("INSERT INTO listings(id,owner_id,name,title,description,category,kind,condition,area,pickup,photos,status,call_opt_in,created_at,updated_at) VALUES('chair','giver','Gina','Grey study chair','A compact grey chair','furniture','offer','Good','Maplewood','Weekend pickup','[]','available',1,?,?)").bind(now,now).run();
 await local.prepare("INSERT INTO needs(id,user_id,title,category,area,description,call_opt_in,status,created_at,updated_at) VALUES('need','recipient','One study chair','furniture','Maplewood','A compact chair',1,'open',?,?)").bind(now-1000,now).run();
 if(extraRecipient)await local.prepare("INSERT INTO needs(id,user_id,title,category,area,description,call_opt_in,status,created_at,updated_at) VALUES('need-two','recipient-two','A study chair','furniture','Maplewood','A compact chair',1,'open',?,?)").bind(now,now).run();
 return {local,db,provider,service};
}
async function started(extra=false){const f=await fixture(extra);await f.service.dispatch(1);const job=await f.local.prepare("SELECT * FROM call_jobs WHERE status IN ('starting','calling','ringing')").first<any>();assert.ok(job);return {...f,job}}
const workerSecret="unit-test-worker-secret-never-used-in-production";
const workerRequest=()=>new Request("https://ayllo.example/api/cron/calls",{headers:{Authorization:"Bearer "+workerSecret}});
const state=async(f:Awaited<ReturnType<typeof fixture>>)=>({item:await f.local.prepare("SELECT * FROM listings WHERE id='chair'").first<any>(),need:await f.local.prepare("SELECT * FROM needs WHERE id='need'").first<any>()});

test("blocked users cannot receive calls or approve a stale phone introduction",async()=>{
 const f=await started();
 await f.local.prepare("INSERT INTO user_blocks(id,blocker_id,blocked_id,label,created_at) VALUES('block','giver','recipient','Maya',?)").bind(Date.now()).run();
 assert.equal(await f.service.accept(f.job.id),false);
 await f.service.dispatch();assert.equal(f.provider.transfers.length,0);
 assert.equal((await state(f)).item.status,'available');
});

test("phone validation, authenticated encryption and webhook authentication",async()=>{
 assert.equal(normalizePhone("+1 (212) 555-0102"),"+12125550102");
 for(const value of ["2125550102","+0123456789","https://example.com","<script>",null])assert.equal(normalizePhone(value),null);
 const encrypted=await seal("+12125550102",key);assert.ok(!encrypted.includes("12125550102"));assert.equal(await unseal(encrypted,key),"+12125550102");
 assert.notEqual(await seal("+12125550102",key),encrypted);
 await assert.rejects(unseal(encrypted,Buffer.alloc(32,4).toString("base64")));
 assert.equal(await validWebhookAuthorization("Bearer "+env.VAPI_WEBHOOK_SECRET,env.VAPI_WEBHOOK_SECRET),true);
 assert.equal(await validWebhookAuthorization("Bearer bad",env.VAPI_WEBHOOK_SECRET),false);
 assert.equal(await validWebhookAuthorization(null,env.VAPI_WEBHOOK_SECRET),false);
 for(const url of ["http://api.vapi.ai/control","https://vapi.ai.attacker.example/control","https://127.0.0.1/control","https://user:pass@api.vapi.ai/control"])assert.throws(()=>safeControlUrl(url));
 assert.ok(safeControlUrl("https://api.vapi.ai/call/example/control").startsWith("https:"));
});
test("matching respects actual item type, neighborhood, consent and oldest need",()=>{
 const base:any={id:"l",owner_id:"giver",title:"Grey study chair",description:"A compact chair",category:"furniture",area:"Maplewood",kind:"offer",status:"available",call_opt_in:1,created_at:1};
 const need:any={id:"n",user_id:"recipient",title:"Study chair",description:"",category:"furniture",area:"maplewood",status:"open",call_opt_in:1,created_at:1};
 assert.equal(rankedMatches([base],[need]).length,1);
 assert.equal(rankedMatches([{...base,title:"Green sofa",description:"A large couch"}],[need]).length,0);
 assert.equal(rankedMatches([base],[{...need,area:"Elsewhere"}]).length,0);
 assert.equal(rankedMatches([base],[{...need,call_opt_in:0}]).length,0);
 assert.equal(rankedMatches([base],[{...need,user_id:"giver"}]).length,0);
 assert.equal(rankedMatches([base],[{...need,id:"later",created_at:10},need])[0].need.id,"n");
});
test("no calls or jobs when the live feature switch is off",async()=>{
 const f=await fixture();const off=new VoiceService(f.db,{...env,VOICE_CALLS_ENABLED:"false"},f.provider);await off.dispatch();
 assert.equal(f.provider.calls.length,0);assert.equal((await f.local.prepare("SELECT count(*) AS count FROM call_jobs").first<any>()).count,0);
 assert.equal(voiceConfig({}).enabled,false);
});
test("two dispatchers can only claim one recipient for an item",async()=>{
 const f=await fixture(true);await Promise.all([f.service.dispatch(2),f.service.dispatch(2)]);
 assert.equal(f.provider.calls.length,1);assert.equal(f.provider.calls[0].firstName,"Maya");
 const s=await state(f);assert.equal(s.item.status,"available");assert.equal(s.need.status,"open");
 const held=await f.local.prepare("SELECT count(*) AS count FROM call_jobs WHERE status='calling'").first<any>();assert.equal(held.count,1);
});
test("unclear or unconfirmed words do not reserve or transfer",async()=>{
 const f=await started();
 assert.equal((await f.service.decision(f.job.id,"unclear",false,"maybe")).status,"clarify");
 assert.equal((await f.service.decision(f.job.id,"yes",false,"yes")).status,"clarify");
 assert.equal((await f.service.decision(f.job.id,"yes",true,"yes but actually no")).status,"clarify");
 assert.equal((await state(f)).item.status,"available");assert.equal(f.provider.transfers.length,0);
});
test("decline keeps the need open and advances to the next suitable recipient",async()=>{
 const f=await started(true);assert.equal((await f.service.decision(f.job.id,"no",true,"no")).status,"declined");
 assert.equal((await state(f)).need.status,"open");await f.service.dispatch(1);
 assert.equal(f.provider.calls.length,2);assert.equal(f.provider.calls[1].firstName,"Alex");
 assert.equal(f.provider.transfers.length,0);
});
test("a clear yes reserves atomically and duplicate decisions transfer only once",async()=>{
 const f=await started();const result=await f.service.decision(f.job.id,"yes",true,"yes, please");
 assert.equal(result.status,"transferring");const s=await state(f);assert.equal(s.item.status,"reserved");assert.equal(s.need.status,"reserved");
 assert.equal(s.item.recipient_need_id,"need");assert.equal(f.provider.transfers[0].number,"+12125550101");
 await f.service.decision(f.job.id,"yes",true,"yes");assert.equal(f.provider.transfers.length,1);
 assert.equal((await f.local.prepare("SELECT count(*) AS count FROM requests WHERE need_id='need'").first<any>()).count,1);
 await f.service.ended(f.job.id,"assistant-forwarded-call");assert.equal((await f.service.job(f.job.id))!.status,"pickup_pending");assert.equal((await state(f)).item.status,"reserved");
});
test("fulfilled or withdrawn needs block old call approval",async()=>{
 const f=await started();await f.local.prepare("UPDATE needs SET status='fulfilled' WHERE id='need'").run();
 assert.equal((await f.service.decision(f.job.id,"yes",true,"yes")).status,"blocked");assert.equal(f.provider.transfers.length,0);assert.equal((await state(f)).item.status,"available");
 await f.service.reconcile();assert.equal((await f.service.job(f.job.id))!.status,"cancelled");assert.equal(f.provider.stops.length,1);
 const g=await started();await g.local.prepare("INSERT INTO requests(id,listing_id,requester_id,need_id,name,message,created_at,expires_at,withdrawn) VALUES('withdrawn','chair','recipient','need','Maya','Not needed',?,?,1)").bind(Date.now(),Date.now()+10000).run();
 assert.equal(await g.service.accept(g.job.id),false);assert.equal((await state(g)).item.status,"available");
});
test("expired call holds and paused consent cannot transfer",async()=>{
 const f=await started();await f.local.prepare("UPDATE call_jobs SET hold_until=0 WHERE id=?").bind(f.job.id).run();assert.equal(await f.service.accept(f.job.id),false);await f.service.reconcile();assert.equal((await f.service.job(f.job.id))!.status,"no_answer");
 const g=await started();await g.local.prepare("UPDATE phone_profiles SET paused=1 WHERE user_id='recipient'").run();assert.equal(await g.service.accept(g.job.id),false);await g.service.reconcile();assert.equal(g.provider.transfers.length,0);assert.equal(g.provider.stops.length,1);
});
test("transfer failure leaves pickup pending without duplicate transfer attempts",async()=>{
 const f=await started();f.provider.failTransfer=true;assert.equal((await f.service.decision(f.job.id,"yes",true,"yes")).status,"pickup_pending");
 assert.equal((await state(f)).item.status,"reserved");await f.service.decision(f.job.id,"yes",true,"yes");assert.equal(f.provider.transfers.length,1);
});
test("an uncertain outbound result never causes a blind duplicate call",async()=>{
 const f=await fixture();f.provider.failCreate=true;await f.service.dispatch();assert.equal(f.provider.calls.length,1);
 const job=await f.local.prepare("SELECT * FROM call_jobs LIMIT 1").first<any>();assert.equal(job.outcome,"provider_result_unknown");
 await f.service.dispatch();assert.equal(f.provider.calls.length,1);
 await f.local.prepare("UPDATE call_jobs SET hold_until=0 WHERE id=?").bind(job.id).run();await f.service.reconcile();
 assert.equal((await f.service.job(job.id))!.outcome,"provider_result_unknown");await assert.rejects(f.service.retry(job.id,"recipient"));assert.equal(f.provider.calls.length,1);
});
test("unverified and nonconsenting profiles cannot be called",async()=>{
 const f=await fixture();await f.local.prepare("UPDATE phone_profiles SET verified_at=NULL WHERE user_id='recipient'").run();await f.service.dispatch();assert.equal(f.provider.calls.length,0);
 const g=await fixture();await g.local.prepare("UPDATE phone_profiles SET giver_consent=0 WHERE user_id='giver'").run();await g.service.dispatch();assert.equal(g.provider.calls.length,0);
});
test("forged and repeated webhook events cannot cause extra transfers",async()=>{
 const f=await started();const payload={message:{type:"tool-calls",call:{id:f.job.provider_call_id},toolCallList:[{id:"decision-one",function:{name:"ayllo_match_decision",arguments:{decision:"yes",confirmedByRecipient:true,recipientReply:"yes",destination:"+19999999999"}}}]}};
 const request=(secret:string)=>new Request("https://ayllo.example/api/voice/webhook",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify(payload)});
 assert.equal((await voiceWebhook(request("wrong"),f.db,env,f.provider)).status,401);assert.equal(f.provider.transfers.length,0);
 const first=await voiceWebhook(request(env.VAPI_WEBHOOK_SECRET!),f.db,env,f.provider);assert.equal(first.status,200);
 await voiceWebhook(request(env.VAPI_WEBHOOK_SECRET!),f.db,env,f.provider);assert.equal(f.provider.transfers.length,1);assert.equal(f.provider.transfers[0].number,"+12125550101");
 payload.message.call.id="a-different-call";assert.equal((await voiceWebhook(request(env.VAPI_WEBHOOK_SECRET!),f.db,env,f.provider)).status,404);assert.equal(f.provider.transfers.length,1);
});
test("provider adapter keeps authenticated server configuration on the saved assistant",async()=>{
 const requests:{url:string;body:any}[]=[];
 const provider=new VapiProvider(env,(async(input:any,init:any)=>{requests.push({url:String(input),body:JSON.parse(init.body)});return Response.json({id:"provider-test",monitor:{controlUrl:"https://api.vapi.ai/call/provider-test/control"}})}) as typeof fetch);
 await provider.createCall({jobId:"job",attempt:1,recipientNumber:"+12125550102",firstName:"Maya",itemTitle:"Grey chair",description:"A chair",area:"Maplewood"});
 assert.equal(requests[0].body.assistantId,env.VAPI_ASSISTANT_ID);assert.equal(requests[0].body.server,undefined);assert.equal(requests[0].body.assistantOverrides.server,undefined);
 assert.equal(requests[0].body.assistantOverrides.variableValues.firstName,"Maya");assert.equal(requests[0].body.customer.number,"+12125550102");
 assert.equal(requests[0].body.metadata.aylloAttempt,1);
});
test("verification adapter uses the provider approval status, with no local bypass",async()=>{
 const seen:any[]=[];const verify=new TwilioVerify(env,(async(input:any,init:any)=>{seen.push({url:String(input),body:String(init.body)});return Response.json({status:seen.length===1?"pending":"approved"})}) as typeof fetch);
 await verify.start("+12125550102");assert.equal(await verify.check("+12125550102","123456"),true);
 assert.ok(seen[0].body.includes("Channel=sms"));assert.ok(seen[1].url.endsWith("/VerificationCheck"));
 const denied=new TwilioVerify(env,async()=>Response.json({status:"pending"}));assert.equal(await denied.check("+12125550102","000000"),false);
});

test("demo mode trusts only the team test numbers, only in test mode and only without Twilio",async()=>{
 const demo:VoiceEnvironment={...env,TWILIO_ACCOUNT_SID:"",TWILIO_AUTH_TOKEN:"",TWILIO_VERIFY_SERVICE_SID:"",VOICE_TRUST_TEST_NUMBERS:"true"};
 assert.equal(voiceConfig(demo).demoVerification,true);assert.equal(voiceConfig(demo).verificationReady,true);
 assert.equal(voiceConfig({...demo,VOICE_MODE:"live"}).verificationReady,false,"Live mode always needs SMS");
 assert.equal(voiceConfig({...demo,VOICE_TRUST_TEST_NUMBERS:""}).verificationReady,false);
 assert.equal(voiceConfig(env).demoVerification,false,"Real Twilio Verify wins when configured");
 const local=await createTestDb(),db:Db=local;let texts=0;
 const verify={start:async()=>{texts++},check:async()=>true} as any;
 const user={userId:"judge",displayName:"Judge",fullName:"Judge"};
 const call=(phone:string)=>voiceApi(new Request("https://ayllo.example/api/voice/verification",{method:"POST"}),["voice","verification"],user,db,demo,{firstName:"Judge",phone,verificationConsent:true},verify);
 assert.equal((await call("+12125559999")).status,403,"A number outside the allowlist is refused");
 const ok=await call("+12125550102");const body:any=await ok.json();assert.equal(ok.status,200);assert.equal(body.verified,true);assert.equal(texts,0);
 const p=await local.prepare("SELECT * FROM phone_profiles WHERE user_id='judge'").first<any>();
 assert.ok(p.verified_at);assert.equal(p.paused,1,"Calls stay paused until the person enables them");assert.equal(await unseal(p.phone_cipher,key),"+12125550102");
});

test("stale callbacks from attempt one cannot bind to a new outbound attempt",async()=>{
 const f=await started();
 await f.service.ended(f.job.id,'customer-did-not-answer');
 await f.local.prepare("UPDATE phone_profiles SET last_called_at=0 WHERE user_id='recipient'").run();
 await f.service.retry(f.job.id,'recipient');
 assert.equal(await f.service.claim(f.job.id),true);
 const call={id:f.job.provider_call_id,metadata:{aylloJobId:f.job.id,aylloAttempt:1},assistantId:env.VAPI_ASSISTANT_ID,phoneNumberId:env.VAPI_PHONE_NUMBER_ID,customer:{number:'+12125550102'}};
 assert.equal(await f.service.bindCallback(call),null);
 assert.ok(await f.service.bindCallback({...call,id:'second-attempt-call',metadata:{...call.metadata,aylloAttempt:2}}));
});

test("an unconfirmed or contradictory no cannot decline a match; a confirmed no stops the call",async()=>{
 const f=await started();
 assert.equal((await f.service.decision(f.job.id,'no',false,'no')).status,'clarify');
 assert.equal((await f.service.decision(f.job.id,'no',true,'yes actually')).status,'clarify');
 assert.equal((await f.service.job(f.job.id))!.status,'calling');
 assert.equal((await f.service.decision(f.job.id,'no',true,'No, thanks.')).status,'declined');
 assert.deepEqual(f.provider.stops,[f.job.provider_call_id]);
 assert.equal((await state(f)).need.status,'open');
});

test("editing a need into a different item invalidates an existing call before acceptance",async()=>{
 const f=await started();
 await f.local.prepare("UPDATE needs SET title='A laptop',category='electronics',description='For essays' WHERE id='need'").run();
 assert.equal(await f.service.accept(f.job.id),false);
 assert.equal(f.provider.transfers.length,0);
 assert.equal((await state(f)).item.status,'available');
});

test("a transfer keeps the giver busy until the call actually ends",async()=>{
 const f=await started(true);
 await f.service.decision(f.job.id,'yes',true,'yes');
 const now=Date.now();
 await f.local.prepare("INSERT INTO listings(id,owner_id,name,title,description,category,kind,condition,area,pickup,photos,status,call_opt_in,created_at,updated_at) VALUES('chair-two','giver','Gina','Another study chair','A compact grey chair','furniture','offer','Good','Maplewood','Weekends','[]','available',1,?,?)").bind(now,now).run();
 await f.service.dispatch(2);
 assert.equal(f.provider.calls.length,1,'do not start a second introduction to a giver on a transferred call');
 await f.service.ended(f.job.id,'assistant-forwarded-call');
 await f.service.dispatch(2);
 assert.equal(f.provider.calls.length,2);
});

test("pausing during a transfer ends calling but keeps the accepted reservation",async()=>{
 const f=await started();
 await f.service.decision(f.job.id,'yes',true,'yes');
 assert.equal((await f.service.decision(f.job.id,'pause',true,'stop calling')).status,'pickup_pending');
 assert.equal((await f.service.profile('recipient'))!.paused,1);
 assert.equal((await state(f)).item.status,'reserved');
 assert.equal(f.provider.stops.length,1);
});

test("the daily cap counts immutable attempts, including retries",async()=>{
 const f=await fixture();
 await f.service.queueMatches();
 const job=(await f.local.prepare('SELECT * FROM call_jobs LIMIT 1').first<any>())!;
 for(let attempt=1;attempt<=5;attempt++)await f.local.prepare('INSERT INTO call_attempts(job_id,attempt,recipient_id,created_at) VALUES(?,?,?,?)').bind(job.id,attempt,'recipient',Date.now()-1000).run();
 assert.equal(await f.service.claim(job.id),false);
 assert.equal(f.provider.calls.length,0);
 await f.local.prepare('DELETE FROM call_attempts WHERE attempt=5').run();
 // Existing records used attempts 1..4; use a fresh job to claim the fifth actual call.
 await f.local.prepare('DELETE FROM call_attempts').run();
 assert.equal(await f.service.claim(job.id),true);
 const attempt=await f.local.prepare('SELECT * FROM call_attempts WHERE job_id=?').bind(job.id).first<any>();
 assert.equal(attempt.attempt,1);
 await f.local.prepare("UPDATE call_jobs SET updated_at=updated_at+100000 WHERE id=?").bind(job.id).run();
 assert.equal((await f.local.prepare('SELECT created_at FROM call_attempts WHERE job_id=?').bind(job.id).first<any>()).created_at,attempt.created_at);
});

test("phone matches reject a laptop when the request is for a phone even if both are blue",()=>{
 const item:any={id:'l',owner_id:'giver',title:'Blue laptop',description:'Blue electronics',category:'electronics',area:'Harlem',kind:'offer',status:'available',call_opt_in:1,created_at:1};
 const need:any={id:'n',user_id:'recipient',title:'Blue phone',description:'Blue electronics',category:'electronics',area:'Harlem',status:'open',call_opt_in:1,created_at:1};
 assert.equal(rankedMatches([item],[need]).length,0);
});

test("a late connection after opting out is stopped and cannot restart the job",async()=>{
 const f=await started();
 await f.local.prepare("UPDATE phone_profiles SET paused=1 WHERE user_id='recipient'").run();
 await f.service.reconcile();
 const before=f.provider.stops.length;
 const request=new Request('https://ayllo.example/api/voice/webhook',{method:'POST',headers:{Authorization:'Bearer '+env.VAPI_WEBHOOK_SECRET,'Content-Type':'application/json'},body:JSON.stringify({message:{type:'status-update',status:'in-progress',call:{id:f.job.provider_call_id}}})});
 assert.equal((await voiceWebhook(request,f.db,env,f.provider)).status,200);
 assert.equal(f.provider.stops.length,before+1);
 assert.equal((await f.service.job(f.job.id))!.status,'cancelled');
});

test("explicit retries report the cooldown instead of promising an immediate call",async()=>{
 const f=await started();
 await f.service.ended(f.job.id,'customer-did-not-answer');
 await assert.rejects(f.service.retry(f.job.id,'recipient'),/15 minutes/);
 assert.equal((await f.service.job(f.job.id))!.status,'no_answer');
});

test("a late connection after hold expiry is stopped even when both profiles remain eligible",async()=>{
 const f=await started();
 await f.local.prepare('UPDATE call_jobs SET hold_until=0 WHERE id=?').bind(f.job.id).run();
 const request=new Request('https://ayllo.example/api/voice/webhook',{method:'POST',headers:{Authorization:'Bearer '+env.VAPI_WEBHOOK_SECRET,'Content-Type':'application/json'},body:JSON.stringify({message:{type:'status-update',status:'in-progress',call:{id:f.job.provider_call_id}}})});
 assert.equal((await voiceWebhook(request,f.db,env,f.provider)).status,200);
 assert.equal(f.provider.stops.length,1);
 assert.equal((await f.service.job(f.job.id))!.status,'cancelled');
 assert.equal((await state(f)).item.status,'available');
});

test("the scheduled worker refuses missing/wrong credentials before any work and reports failures safely",async()=>{
 let runs=0;
 const dispatch=async()=>{runs++;return {enabled:true,attempted:0}};
 const credentials: [string|null,string|undefined][]=[[null,workerSecret],["Bearer wrong",workerSecret],["Bearer "+workerSecret,undefined]];
 for(const [header,secret] of credentials){
  const request=new Request("https://ayllo.example/api/cron/calls",{headers:header?{Authorization:header}:{}});
  assert.equal((await callWorker(request,secret,dispatch)).status,401);
 }
 assert.equal(runs,0);
 const failed=await callWorker(workerRequest(),workerSecret,async()=>{throw new Error("private phone and token must not escape")});
 assert.equal(failed.status,503);assert.ok(!(await failed.text()).includes("private phone"));
});

for(const first of ["request","offer"] as const)test(`normal publishing (${first} first) creates a match and the worker calls exactly once`,async(t)=>{
 const f=await fixture();t.after(()=>f.local.close());
 await f.db.batch([f.db.prepare("DELETE FROM listings"),f.db.prepare("DELETE FROM needs")]);
 const post={name:"Maya",title:"Study chair",description:"A compact study chair",category:"furniture",condition:"Good",area:"Maplewood",pickup:"Weekend pickup",photos:[],callOptIn:true,attributes:{}};
 const order=first==="request"?["request","offer"] as const:["offer","request"] as const;
 let needId:string|null=null;
 for(const kind of order){
  const saved=await publishListing(f.db,{...post,kind,ownerId:kind==="request"?"recipient":"giver"});
  if(saved.needId)needId=saved.needId;
  if(kind===order[0]){await f.service.dispatch();assert.equal(f.provider.calls.length,0)}
 }
 const need=await f.db.prepare("SELECT n.*,l.call_opt_in AS public_opt_in FROM needs n JOIN listings l ON l.id=n.source_listing_id WHERE n.id=?").bind(needId).first<any>();
 assert.equal(need.call_opt_in,1);assert.equal(need.public_opt_in,1);
 assert.equal((await f.db.prepare("SELECT count(*) AS count FROM need_matches").first<any>()).count,1);
 await Promise.all([callWorker(workerRequest(),workerSecret,()=>f.service.dispatch()),callWorker(workerRequest(),workerSecret,()=>f.service.dispatch())]);
 assert.equal(f.provider.calls.length,1,"overlapping scheduled runs cannot duplicate the call");
 const job=await f.db.prepare("SELECT * FROM call_jobs").first<any>();
 assert.equal((await f.service.decision(job.id,"yes",true,"yes")).status,"transferring");
 assert.equal(f.provider.transfers.length,1);
 assert.equal((await f.db.prepare("SELECT status FROM needs WHERE id=?").bind(needId).first<any>()).status,"reserved");
});

test("a later worker run resumes a cooldown without another app mutation",async(t)=>{
 const f=await fixture();t.after(()=>f.local.close());
 const originalNow=Date.now;const now=originalNow();
 await f.db.prepare("UPDATE phone_profiles SET last_called_at=? WHERE user_id='recipient'").bind(now).run();
 await callWorker(workerRequest(),workerSecret,()=>f.service.dispatch());
 assert.equal(f.provider.calls.length,0);
 try{
  Date.now=()=>now+16*60000;
  await callWorker(workerRequest(),workerSecret,()=>f.service.dispatch());
  assert.equal(f.provider.calls.length,1);
 }finally{Date.now=originalNow}
});

test("withdrawn requests stay blocked, while an unattempted paused match can recover after explicit unpause",async(t)=>{
 const f=await fixture();t.after(()=>f.local.close());
 await f.service.queueMatches();
 await f.db.prepare("UPDATE phone_profiles SET paused=1 WHERE user_id='recipient'").run();
 await f.service.dispatch();
 assert.equal((await f.db.prepare("SELECT status FROM call_jobs").first<any>()).status,"cancelled");
 await f.db.prepare("UPDATE phone_profiles SET paused=0 WHERE user_id='recipient'").run();
 await f.service.dispatch();assert.equal(f.provider.calls.length,1);
 await f.service.ended((await f.db.prepare("SELECT id FROM call_jobs").first<any>()).id,"customer-did-not-answer");
 await f.db.prepare("UPDATE phone_profiles SET last_called_at=0 WHERE user_id='recipient'").run();
 await f.service.dispatch();assert.equal(f.provider.calls.length,1,"attempted calls never silently restart");
 await f.db.prepare("DELETE FROM call_jobs").run();
 await f.db.prepare("INSERT INTO requests(id,listing_id,requester_id,need_id,name,message,created_at,expires_at,withdrawn) VALUES('withdrawn','chair','recipient','need','Maya','No longer wanted',?,?,1)").bind(Date.now(),Date.now()+60000).run();
 await f.service.dispatch();assert.equal(f.provider.calls.length,1);
 assert.equal((await f.db.prepare("SELECT count(*) AS count FROM call_jobs").first<any>()).count,0);
 await f.service.dispatch();assert.equal(f.provider.calls.length,1);
});

test("processed pairs cannot consume all queue slots ahead of an uncontacted neighbor",async(t)=>{
 const f=await fixture(true);t.after(()=>f.local.close());
 await f.service.queueMatches();
 await f.db.prepare("UPDATE call_jobs SET status='declined',attempts=1 WHERE recipient_id='recipient'").run();
 await f.db.prepare("DELETE FROM call_jobs WHERE recipient_id='recipient-two'").run();
 for(let i=0;i<101;i++){
  const id="declined-"+i;
  await f.db.prepare("INSERT INTO needs(id,user_id,title,category,area,description,call_opt_in,status,created_at,updated_at) VALUES(?,'recipient','Grey study chair','furniture','Maplewood','A compact grey chair',1,'open',0,0)").bind(id).run();
  await f.db.prepare("INSERT INTO call_jobs(id,listing_id,need_id,giver_id,recipient_id,score,match_reason,status,attempts,created_at,updated_at) VALUES(?,'chair',?,'giver','recipient',100,'Already declined','declined',1,0,0)").bind(id,id).run();
 }
 await f.service.dispatch(1);
 assert.equal(f.provider.calls.length,1);assert.equal(f.provider.calls[0].recipientNumber,"+12125550103");
});

test("cooldown-blocked high-ranked jobs cannot crowd a ready recipient out of the worker batch",async(t)=>{
 const f=await fixture(true);t.after(()=>f.local.close());
 await f.service.queueMatches();
 const base=(await f.db.prepare("SELECT * FROM call_jobs WHERE recipient_id='recipient'").first<any>())!;
 await f.db.prepare("UPDATE phone_profiles SET last_called_at=? WHERE user_id='recipient'").bind(Date.now()).run();
 for(let i=0;i<35;i++){
  const needId="waiting-"+i;
  await f.db.prepare("INSERT INTO needs(id,user_id,title,category,area,description,call_opt_in,status,created_at,updated_at) VALUES(?,'recipient','Study chair','furniture','Maplewood','A chair',1,'open',?,?)").bind(needId,Date.now(),Date.now()).run();
  await f.db.prepare("INSERT INTO call_jobs(id,listing_id,need_id,giver_id,recipient_id,score,match_reason,status,created_at,updated_at) VALUES(?,'chair',?,'giver','recipient',100,'Waiting','queued',?,?)").bind("waiting-job-"+i,needId,Date.now(),Date.now()).run();
 }
 await f.db.prepare("UPDATE call_jobs SET score=1 WHERE recipient_id='recipient-two'").run();
 await f.service.dispatch(1);
 assert.equal(f.provider.calls.length,1);assert.equal(f.provider.calls[0].recipientNumber,"+12125550103");
 assert.equal((await f.service.job(base.id))!.attempts,0);
});
