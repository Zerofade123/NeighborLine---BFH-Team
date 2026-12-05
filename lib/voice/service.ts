import {areBlocked} from "../community/service.ts";

import { HOLD_MS, MAX_CALL_ATTEMPTS, allowedNumber, voiceConfig, type VoiceEnvironment } from "./config.ts";
import { firstName, normalizePhone, seal, unseal } from "./privacy.ts";
import { rankedMatches, scoreMatch, type MatchItem, type MatchNeed } from "./matching.ts";
import { ProviderError, VapiProvider, type VoiceProvider } from "./provider.ts";
import type { Db } from "../platform/db.ts";

// Postgres runs concurrent requests side by side. Claims take this transaction-scoped lock so two
// dispatchers can never both see "nobody else is calling about this item" and place two calls.
const CLAIM_LOCK=4211001;

export type Job=Record<string,any>;
export class VoiceService {
 db:Db;env:VoiceEnvironment;provider:VoiceProvider;
 constructor(db:Db,env:VoiceEnvironment,provider:VoiceProvider=new VapiProvider(env)){this.db=db;this.env=env;this.provider=provider}
 async job(id:string){return this.db.prepare("SELECT * FROM call_jobs WHERE id=?").bind(id).first<Job>()}
 async profile(userId:string){return this.db.prepare("SELECT * FROM phone_profiles WHERE user_id=?").bind(userId).first<Job>()}
 async eligible(job:Job,reserved=false){
  if(!voiceConfig(this.env).enabled||await areBlocked(this.db,job.giver_id,job.recipient_id))return null;
  if(await this.db.prepare("SELECT 1 FROM requests WHERE listing_id=? AND need_id=? AND requester_id=? AND withdrawn=1").bind(job.listing_id,job.need_id,job.recipient_id).first())return null;
  const [item,need,giver,recipient]=await Promise.all([
   this.db.prepare("SELECT * FROM listings WHERE id=?").bind(job.listing_id).first<Job>(),
   this.db.prepare("SELECT * FROM needs WHERE id=?").bind(job.need_id).first<Job>(),
   this.profile(job.giver_id),this.profile(job.recipient_id)
  ]);
  if(!item||!need||!giver||!recipient||item.owner_id!==job.giver_id||need.user_id!==job.recipient_id||!item.call_opt_in||!need.call_opt_in||!giver.giver_consent||!recipient.recipient_consent||giver.paused||recipient.paused||!giver.verified_at||!recipient.verified_at||!giver.phone_cipher||!recipient.phone_cipher)return null;
  if(reserved){if(item.status!=="reserved"||need.status!=="reserved"||item.recipient_id!==need.user_id||item.recipient_need_id!==need.id||need.reserved_listing_id!==item.id)return null}
  else if(item.status!=="available"||need.status!=="open"||!scoreMatch(item as MatchItem,need as MatchNeed))return null;
  try{
   const recipientNumber=normalizePhone(await unseal(recipient.phone_cipher,this.env.PHONE_ENCRYPTION_KEY!));
   const giverNumber=normalizePhone(await unseal(giver.phone_cipher,this.env.PHONE_ENCRYPTION_KEY!));
   if(!recipientNumber||!giverNumber||recipientNumber===giverNumber||!allowedNumber(recipientNumber,this.env)||!allowedNumber(giverNumber,this.env))return null;
   return {item,need,giver,recipient,recipientNumber,giverNumber};
  }catch{return null}
 }
 async finish(id:string,status:string,outcome:string){
  await this.db.prepare("UPDATE call_jobs SET status=?,outcome=?,hold_until=NULL,ended_at=?,updated_at=? WHERE id=? AND status IN ('queued','starting','calling','ringing')").bind(status,outcome,Date.now(),Date.now(),id).run();
 }
 async stop(job:Job){if(job.provider_call_id)try{await this.provider.stop(job.provider_call_id)}catch{/* No blind retry of an uncertain provider action. */}}
 async reconcile(){
  const rows=await this.db.prepare("SELECT * FROM call_jobs WHERE status IN ('starting','calling','ringing','accepted','transferring','pickup_pending') ORDER BY updated_at ASC LIMIT 100").all<Job>();
  for(const job of rows.results){
   const item=await this.db.prepare("SELECT status,recipient_id,recipient_need_id FROM listings WHERE id=?").bind(job.listing_id).first<Job>();
   const ownsReservation=item?.recipient_id===job.recipient_id&&item?.recipient_need_id===job.need_id;
   if(item?.status==="given"){
    await this.stop(job);
    await this.db.prepare("UPDATE call_jobs SET status=?,outcome=?,hold_until=NULL,updated_at=? WHERE id=?").bind(ownsReservation?"completed":"cancelled",ownsReservation?"handoff_confirmed":"item_given_elsewhere",Date.now(),job.id).run();
    continue;
   }
   if(["accepted","transferring","pickup_pending"].includes(job.status)){
    if(!ownsReservation||item?.status!=="reserved"){
     await this.stop(job);
     await this.db.prepare("UPDATE call_jobs SET status='cancelled',outcome='reservation_released',hold_until=NULL,updated_at=? WHERE id=?").bind(Date.now(),job.id).run();
    }else if(job.status!=="pickup_pending"&&!(await this.eligible(job,true))){
     await this.stop(job);
     await this.db.prepare("UPDATE call_jobs SET status='pickup_pending',outcome='calls_paused',hold_until=NULL,updated_at=? WHERE id=?").bind(Date.now(),job.id).run();
    }
   }else if(!job.hold_until||job.hold_until<=Date.now()||!(await this.eligible(job))){
    await this.finish(job.id,job.hold_until<=Date.now()?"no_answer":"cancelled",job.outcome==="provider_result_unknown"?"provider_result_unknown":job.hold_until<=Date.now()?"hold_expired":"no_longer_eligible");
    await this.stop(job);
   }
  }
 }
 async queueMatches(){
  if(!voiceConfig(this.env).enabled)return;
  const [offers,needs,existing,withdrawn,blocks]=await Promise.all([
   this.db.prepare("SELECT l.* FROM listings l JOIN phone_profiles p ON p.user_id=l.owner_id WHERE l.kind='offer' AND l.status='available' AND l.call_opt_in=1 AND p.giver_consent=1 AND p.paused=0 AND p.verified_at IS NOT NULL ORDER BY l.created_at ASC LIMIT 100").all<MatchItem>(),
   this.db.prepare("SELECT n.* FROM needs n JOIN phone_profiles p ON p.user_id=n.user_id WHERE n.status='open' AND n.call_opt_in=1 AND p.recipient_consent=1 AND p.paused=0 AND p.verified_at IS NOT NULL AND (p.last_called_at IS NULL OR p.last_called_at<?) AND (SELECT count(*) FROM call_attempts recent WHERE recent.recipient_id=n.user_id AND recent.created_at>?)<5 ORDER BY n.created_at ASC LIMIT 200").bind(Date.now()-15*60000,Date.now()-86400000).all<MatchNeed>(),
   this.db.prepare("SELECT j.listing_id,j.need_id FROM call_jobs j JOIN listings l ON l.id=j.listing_id JOIN needs n ON n.id=j.need_id WHERE l.status='available' AND n.status='open' AND NOT (j.status='cancelled' AND j.attempts=0 AND j.provider_call_id IS NULL AND COALESCE(j.outcome,'') IN ('no_longer_eligible','consent_or_availability_changed','calling_disabled'))").all<{listing_id:string;need_id:string}>(),
   this.db.prepare("SELECT r.listing_id,r.need_id FROM requests r JOIN listings l ON l.id=r.listing_id JOIN needs n ON n.id=r.need_id WHERE r.withdrawn=1 AND l.status='available' AND n.status='open'").all<{listing_id:string;need_id:string}>(),
   this.db.prepare("SELECT blocker_id,blocked_id FROM user_blocks").all<{blocker_id:string;blocked_id:string}>()
  ]);
  const pair=(a:string,b:string)=>JSON.stringify([a,b]);
  const excluded=new Set([...existing.results,...withdrawn.results].map(row=>pair(row.listing_id,row.need_id)));
  const blocked=new Set(blocks.results.flatMap(row=>[pair(row.blocker_id,row.blocked_id),pair(row.blocked_id,row.blocker_id)]));
  // Previously processed/withdrawn pairs must not consume the next 100 queue slots forever.
  const matches=rankedMatches(offers.results,needs.results).filter(m=>!excluded.has(pair(m.item.id,m.need.id))&&!blocked.has(pair(m.item.owner_id,m.need.user_id))).slice(0,100);
  if(!matches.length)return;
  const now=Date.now();
  await this.db.batch(matches.map(m=>this.db.prepare("INSERT INTO call_jobs(id,listing_id,need_id,giver_id,recipient_id,score,match_reason,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'queued',?,?) ON CONFLICT(listing_id,need_id) DO UPDATE SET status='queued',score=excluded.score,match_reason=excluded.match_reason,outcome=NULL,ended_at=NULL,updated_at=excluded.updated_at WHERE call_jobs.status='cancelled' AND call_jobs.attempts=0 AND call_jobs.provider_call_id IS NULL AND call_jobs.outcome IN ('no_longer_eligible','consent_or_availability_changed','calling_disabled') AND NOT EXISTS(SELECT 1 FROM requests r WHERE r.listing_id=excluded.listing_id AND r.need_id=excluded.need_id AND r.requester_id=excluded.recipient_id AND r.withdrawn=1)").bind(crypto.randomUUID(),m.item.id,m.need.id,m.item.owner_id,m.need.user_id,m.score,m.reason,now,now)));
 }
 async claim(id:string){
  const now=Date.now();
  const results=await this.db.batch([this.db.prepare("SELECT pg_advisory_xact_lock(?)").bind(CLAIM_LOCK),this.db.prepare("UPDATE call_jobs SET status='starting',attempts=attempts+1,hold_until=?,updated_at=? WHERE id=? AND status='queued' AND attempts<? AND EXISTS(SELECT 1 FROM listings l WHERE l.id=call_jobs.listing_id AND l.owner_id=call_jobs.giver_id AND l.status='available' AND l.call_opt_in=1) AND EXISTS(SELECT 1 FROM needs n WHERE n.id=call_jobs.need_id AND n.user_id=call_jobs.recipient_id AND n.status='open' AND n.call_opt_in=1) AND NOT EXISTS(SELECT 1 FROM requests r WHERE r.listing_id=call_jobs.listing_id AND r.need_id=call_jobs.need_id AND r.requester_id=call_jobs.recipient_id AND r.withdrawn=1) AND EXISTS(SELECT 1 FROM phone_profiles p WHERE p.user_id=call_jobs.recipient_id AND (p.last_called_at IS NULL OR p.last_called_at<?)) AND (SELECT count(*) FROM call_attempts recent WHERE recent.recipient_id=call_jobs.recipient_id AND recent.created_at>?)<5 AND NOT EXISTS(SELECT 1 FROM call_jobs other WHERE other.id<>call_jobs.id AND ((other.status IN ('starting','calling','ringing') AND other.hold_until>?) OR (other.status IN ('accepted','transferring','pickup_pending') AND other.ended_at IS NULL AND COALESCE(other.transfer_started_at,other.updated_at)>?)) AND (other.listing_id=call_jobs.listing_id OR other.need_id=call_jobs.need_id OR other.recipient_id IN (call_jobs.recipient_id,call_jobs.giver_id) OR other.giver_id IN (call_jobs.recipient_id,call_jobs.giver_id)))")
   .bind(now+HOLD_MS,now,id,MAX_CALL_ATTEMPTS,now-15*60000,now-86400000,now,now-HOLD_MS),
   this.db.prepare("INSERT INTO call_attempts(job_id,attempt,recipient_id,created_at) SELECT id,attempts,recipient_id,? FROM call_jobs WHERE id=? AND status='starting' AND updated_at=? ON CONFLICT DO NOTHING").bind(now,id,now)]);
  return !!results[1].meta.changes;
 }
 async dispatch(limit=3){
  await this.reconcile();
  if(!voiceConfig(this.env).enabled)return {enabled:false,attempted:0};
  await this.queueMatches();
  // Filter temporary cooldowns before LIMIT so one recipient's waiting matches cannot
  // starve a ready neighbor. claim() repeats these checks under its transaction lock.
  const now=Date.now();
  const rows=await this.db.prepare("SELECT j.* FROM call_jobs j JOIN needs n ON n.id=j.need_id JOIN phone_profiles p ON p.user_id=j.recipient_id WHERE j.status='queued' AND (p.last_called_at IS NULL OR p.last_called_at<?) AND (SELECT count(*) FROM call_attempts recent WHERE recent.recipient_id=j.recipient_id AND recent.created_at>?)<5 ORDER BY j.score DESC,n.created_at ASC,j.created_at ASC,j.id ASC LIMIT 30").bind(now-15*60000,now-86400000).all<Job>();
  let count=0;
  for(const queued of rows.results){
   if(count>=limit)break;
   const match=await this.eligible(queued);
   if(!match){await this.finish(queued.id,"cancelled","no_longer_eligible");continue}
   if(!(await this.claim(queued.id)))continue;
   count++;
   await this.db.prepare("UPDATE phone_profiles SET last_called_at=? WHERE user_id=?").bind(Date.now(),queued.recipient_id).run();
   const claimed=(await this.job(queued.id))!;
   const current=await this.eligible(claimed);
   if(!current){await this.finish(claimed.id,"cancelled","consent_or_availability_changed");continue}
   try{
   const call=await this.provider.createCall({jobId:claimed.id,attempt:claimed.attempts,recipientNumber:current.recipientNumber,firstName:current.recipient.first_name,itemTitle:current.item.title,description:current.item.description,area:current.item.area});
    const saved=await this.db.prepare("UPDATE call_jobs SET provider_call_id=COALESCE(provider_call_id,?),status=CASE WHEN status='starting' THEN 'calling' ELSE status END,updated_at=? WHERE id=? AND (provider_call_id IS NULL OR provider_call_id=?)").bind(call.id,Date.now(),claimed.id,call.id).run();
    if(!saved.meta.changes){await this.provider.stop(call.id);continue}
    const after=(await this.job(claimed.id))!;
    if(!["starting","calling","ringing","accepted","transferring"].includes(after.status)||(!(await this.eligible(after))&&!(await this.eligible(after,true))))await this.provider.stop(call.id);
   }catch(error){
    if(error instanceof ProviderError&&error.uncertain){
     // A timeout can occur after Vapi accepted the call. Hold until expiry; never create a second call blindly.
     await this.db.prepare("UPDATE call_jobs SET outcome='provider_result_unknown',updated_at=? WHERE id=? AND status='starting'").bind(Date.now(),claimed.id).run();
    }else await this.finish(claimed.id,"failed","provider_rejected");
   }
  }
  return {enabled:true,attempted:count};
 }
 async bindCallback(call:any){
  if(!call||typeof call.id!=="string")return null;
  let job=await this.db.prepare("SELECT * FROM call_jobs WHERE provider_call_id=?").bind(call.id).first<Job>();
  if(job)return job;
  const id=call.metadata?.aylloJobId;
  if(typeof id!=="string")return null;
  job=await this.job(id);
  if(!job||job.provider_call_id||job.status!=="starting"||call.metadata?.aylloAttempt!==job.attempts||call.assistantId!==this.env.VAPI_ASSISTANT_ID||call.phoneNumberId!==this.env.VAPI_PHONE_NUMBER_ID)return null;
  const match=await this.eligible(job);
  if(!match||call.customer?.number!==match.recipientNumber)return null;
  await this.db.prepare("UPDATE call_jobs SET provider_call_id=? WHERE id=? AND provider_call_id IS NULL AND status='starting'").bind(call.id,id).run();
  return this.db.prepare("SELECT * FROM call_jobs WHERE id=? AND provider_call_id=?").bind(id,call.id).first<Job>();
 }
 async accept(id:string){
  const job=await this.job(id);
  if(!job)return false;
  if(["accepted","transferring","pickup_pending"].includes(job.status))return !!(await this.eligible(job,true));
  if(!["starting","calling","ringing"].includes(job.status)||!job.hold_until||job.hold_until<=Date.now()||!(await this.eligible(job)))return false;
  const now=Date.now();
  const results=await this.db.batch([
   // Lock the need first: two givers accepting for the same need wait for each other, and the second sees it reserved.
   this.db.prepare("SELECT id FROM needs WHERE id=? FOR UPDATE").bind(job.need_id),
   this.db.prepare("UPDATE listings SET status='reserved',recipient_id=?,recipient_need_id=?,updated_at=? WHERE id=? AND owner_id=? AND status='available' AND call_opt_in=1 AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=listings.owner_id AND b.blocked_id=?) OR (b.blocker_id=? AND b.blocked_id=listings.owner_id)) AND EXISTS(SELECT 1 FROM needs WHERE id=? AND user_id=? AND status='open' AND call_opt_in=1) AND EXISTS(SELECT 1 FROM call_jobs WHERE id=? AND status IN ('starting','calling','ringing') AND hold_until>?) AND EXISTS(SELECT 1 FROM phone_profiles WHERE user_id=? AND recipient_consent=1 AND paused=0 AND verified_at IS NOT NULL) AND EXISTS(SELECT 1 FROM phone_profiles WHERE user_id=? AND giver_consent=1 AND paused=0 AND verified_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM requests WHERE listing_id=? AND need_id=? AND requester_id=? AND withdrawn=1)")
    .bind(job.recipient_id,job.need_id,now,job.listing_id,job.giver_id,job.recipient_id,job.recipient_id,job.need_id,job.recipient_id,job.id,now,job.recipient_id,job.giver_id,job.listing_id,job.need_id,job.recipient_id),
   this.db.prepare("UPDATE needs SET status='reserved',reserved_listing_id=?,updated_at=? WHERE id=? AND user_id=? AND status='open' AND EXISTS(SELECT 1 FROM listings WHERE id=? AND status='reserved' AND recipient_id=? AND recipient_need_id=?)")
    .bind(job.listing_id,now,job.need_id,job.recipient_id,job.listing_id,job.recipient_id,job.need_id),
   this.db.prepare("INSERT INTO requests(id,listing_id,requester_id,need_id,name,message,created_at,expires_at,withdrawn) SELECT ?,?,?,?,?,?,?,?,0 WHERE EXISTS(SELECT 1 FROM listings WHERE id=? AND status='reserved' AND recipient_id=? AND recipient_need_id=?) AND EXISTS(SELECT 1 FROM needs WHERE id=? AND status='reserved' AND reserved_listing_id=?) ON CONFLICT(listing_id,requester_id) DO UPDATE SET need_id=excluded.need_id,name=excluded.name,message=excluded.message,created_at=excluded.created_at,expires_at=excluded.expires_at,withdrawn=0")
    .bind(crypto.randomUUID(),job.listing_id,job.recipient_id,job.need_id,(await this.profile(job.recipient_id))!.first_name,"Accepted an Ayllo phone introduction.",now,now+48*3600000,job.listing_id,job.recipient_id,job.need_id,job.need_id,job.listing_id),
   this.db.prepare("UPDATE call_jobs SET status='accepted',decision='yes',hold_until=NULL,updated_at=? WHERE id=? AND status IN ('starting','calling','ringing') AND EXISTS(SELECT 1 FROM listings WHERE id=? AND status='reserved' AND recipient_id=? AND recipient_need_id=?) AND EXISTS(SELECT 1 FROM needs WHERE id=? AND status='reserved' AND reserved_listing_id=?)")
    .bind(now,job.id,job.listing_id,job.recipient_id,job.need_id,job.need_id,job.listing_id)
  ]);
  return !!results[1].meta.changes && !!results[4].meta.changes;
 }
 async decision(id:string,decision:string,confirmed:boolean,reply:string){
  let job=await this.job(id);if(!job)return {status:"blocked",message:"This match is no longer available."};
  if(decision==="unclear")return {status:"clarify",message:"Please ask whether the recipient wants to be connected. Do not reserve anything yet."};
  if(decision==="yes"){
   const affirmative=/^(yes|yeah|yep|sure|okay|ok|please do|connect me)([,.! ]*(please|connect me|do|that sounds good|i am interested|i'm interested|thank you))*[.! ]*$/i.test(reply.trim());
   if(!confirmed||!affirmative)return {status:"clarify",message:"A clear yes from the recipient is required. Please clarify."};
   if(!(await this.accept(id)))return {status:"blocked",message:"This item or need has already changed. No connection can be made."};
   const transfer=await this.db.prepare("UPDATE call_jobs SET status='transferring',transfer_started_at=?,updated_at=? WHERE id=? AND status='accepted' AND transfer_started_at IS NULL").bind(Date.now(),Date.now(),id).run();
   if(!transfer.meta.changes)return {status:(await this.job(id))!.status,message:"The approved introduction has already been processed. Do not repeat the transfer."};
   job=(await this.job(id))!;
   const match=await this.eligible(job,true);
   if(!match||!job.provider_call_id){
    await this.db.prepare("UPDATE call_jobs SET status='pickup_pending',outcome='transfer_blocked',updated_at=? WHERE id=?").bind(Date.now(),id).run();
    await this.stop(job);return {status:"blocked",message:"The connection could not be made. Check My corner for the reservation."};
   }
   try{await this.provider.transfer(job.provider_call_id,match.giverNumber);return {status:"transferring",message:"The server has requested a connection to the giver. This is not a confirmed pickup."}}
   catch{
    await this.db.prepare("UPDATE call_jobs SET status='pickup_pending',outcome='transfer_not_confirmed',updated_at=? WHERE id=? AND status='transferring'").bind(Date.now(),id).run();
    return {status:"pickup_pending",message:"We could not confirm the phone connection. The item remains reserved. Use My corner to arrange pickup or release it."};
   }
  }
  if(decision!=="no"&&decision!=="pause")return {status:"clarify",message:"Please ask for a clear yes or no."};
  if(decision==="pause"&&["accepted","transferring"].includes(job.status)&&!job.ended_at){
   const now=Date.now();
   const paused=await this.db.batch([
    this.db.prepare("UPDATE phone_profiles SET paused=1,updated_at=? WHERE user_id=? AND EXISTS(SELECT 1 FROM call_jobs WHERE id=? AND status IN ('accepted','transferring') AND ended_at IS NULL)").bind(now,job.recipient_id,job.id),
    this.db.prepare("UPDATE call_jobs SET status='pickup_pending',outcome='calls_paused',ended_at=?,updated_at=? WHERE id=? AND status IN ('accepted','transferring') AND ended_at IS NULL").bind(now,now,id)
   ]);
   if(paused[1].meta.changes)await this.stop(job);
   return {status:"pickup_pending",message:"Automated calls are paused. The reservation remains available in My activity; pickup is not confirmed."};
  }
  const negative=/^(?:no(?: thanks| thank you| not now| not interested| i(?: am|'m) not interested)?|nope|not (?:now|interested)|i(?: am|'m) not interested|i (?:don[’']t|do not) (?:want|need) (?:it|that)|not this (?:one|item))$/i.test(reply.replace(/[,!.]+/g," ").replace(/\s+/g," ").trim());
  if(decision==="no"&&(!confirmed||!negative))return {status:"clarify",message:"A clear no from the recipient is required. Please clarify instead of recording a decline."};
  if(!["starting","calling","ringing"].includes(job.status))return {status:job.status,message:"This decision has already been processed."};
  const result=await this.db.prepare("UPDATE call_jobs SET status='declined',decision=?,outcome=?,hold_until=NULL,ended_at=?,updated_at=? WHERE id=? AND status IN ('starting','calling','ringing')").bind(decision,decision==="pause"?"calls_paused":"recipient_declined",Date.now(),Date.now(),id).run();
  if(result.meta.changes&&decision==="pause")await this.db.prepare("UPDATE phone_profiles SET paused=1,updated_at=? WHERE user_id=?").bind(Date.now(),job.recipient_id).run();
  if(result.meta.changes)await this.stop(job);
  return {status:"declined",message:decision==="pause"?"Automated calls are paused. Thank the recipient and end the call.":"This item was declined. The need stays open for a different item. Thank the recipient and end the call."};
 }
 async ended(id:string,reason:string){
  const job=await this.job(id);if(!job)return;
  if(["accepted","transferring"].includes(job.status)){
   await this.db.prepare("UPDATE call_jobs SET status='pickup_pending',outcome='call_ended_pickup_unconfirmed',ended_at=?,updated_at=? WHERE id=? AND status IN ('accepted','transferring')").bind(Date.now(),Date.now(),id).run();
  }else if(["starting","calling","ringing"].includes(job.status))await this.finish(id,/no-answer|did-not-answer|busy|voicemail/i.test(reason)?"no_answer":"failed",/no-answer|busy|voicemail/i.test(reason)?"recipient_unavailable":"ended_without_decision");
 }
 async retry(id:string,userId:string){
  const job=await this.job(id);
  if(!job||![job.giver_id,job.recipient_id].includes(userId))throw new Error("Only participants can retry this introduction.");
  if(!["failed","no_answer"].includes(job.status)||job.outcome==="provider_result_unknown"||job.attempts>=MAX_CALL_ATTEMPTS||!(await this.eligible(job)))throw new Error("This introduction cannot be retried. Check the listing, need, and call settings.");
  const recipient=await this.profile(job.recipient_id);
  if(recipient?.last_called_at&&recipient.last_called_at>Date.now()-15*60000)throw new Error("Please wait 15 minutes between call attempts, then choose Try again. Your need remains open.");
  const result=await this.db.prepare("UPDATE call_jobs SET status='queued',provider_call_id=NULL,decision=NULL,outcome=NULL,hold_until=NULL,transfer_started_at=NULL,ended_at=NULL,updated_at=? WHERE id=? AND status IN ('failed','no_answer') AND attempts<?").bind(Date.now(),id,MAX_CALL_ATTEMPTS).run();
  if(!result.meta.changes)throw new Error("This introduction has already changed.");
 }
}
