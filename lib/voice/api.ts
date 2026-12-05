
import { voiceConfig, type VoiceEnvironment } from "./config.ts";
import { firstName, maskedPhone, normalizePhone, seal, unseal } from "./privacy.ts";
import { TwilioVerify, verificationFailure } from "./provider.ts";
import { VoiceService } from "./service.ts";
import type { Db } from "../platform/db.ts";

export type VoiceUser={userId:string;displayName:string;fullName:string|null};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
export async function canUsePhone(db:Db,userId:string,role:"giver"|"recipient"){
 const p=await db.prepare("SELECT * FROM phone_profiles WHERE user_id=?").bind(userId).first<Record<string,any>>();
 return !!p?.verified_at && !!p.phone_cipher && !p.paused && !!p[role+"_consent"];
}
export async function voiceApi(request:Request,parts:string[],user:VoiceUser,db:Db,env:VoiceEnvironment,payload:Record<string,any>={},verify:Pick<TwilioVerify,"start"|"check">=new TwilioVerify(env)){
 const config=voiceConfig(env),service=new VoiceService(db,env),action=parts[1]||"profile";
 if(action==="profile"&&request.method==="GET"){
  const p=await service.profile(user.userId);
  let phoneMasked="",pendingMasked="";
  try{if(p?.phone_cipher)phoneMasked=maskedPhone(await unseal(p.phone_cipher,env.PHONE_ENCRYPTION_KEY!));if(p?.pending_cipher)pendingMasked=maskedPhone(await unseal(p.pending_cipher,env.PHONE_ENCRYPTION_KEY!))}catch{/* Never expose encrypted values or failure details. */}
  return json({config:{enabled:config.enabled,verificationReady:config.verificationReady,demoVerification:config.demoVerification,mode:config.mode,trialMode:config.trialMode,message:config.message},
   profile:{firstName:p?.first_name||user.fullName?.split(" ")[0]||"",verified:!!p?.verified_at&&!!phoneMasked,phoneMasked,pendingMasked,hasPending:!!p?.pending_cipher,recipientConsent:!!p?.recipient_consent,giverConsent:!!p?.giver_consent,paused:p?!!p.paused:true}});
 }
 if(action==="profile"&&request.method==="PATCH"){
  const name=firstName(payload.firstName);
  if(!name||["recipientConsent","giverConsent","paused"].some(k=>typeof payload[k]!=="boolean"))return json({error:"Add your first name and choose your call preferences."},400);
  await db.prepare("INSERT INTO phone_profiles(user_id,first_name,recipient_consent,giver_consent,paused,consent_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,recipient_consent=excluded.recipient_consent,giver_consent=excluded.giver_consent,paused=excluded.paused,consent_at=excluded.consent_at,updated_at=excluded.updated_at")
   .bind(user.userId,name,Number(payload.recipientConsent),Number(payload.giverConsent),Number(payload.paused),Date.now(),Date.now()).run();
  return json({ok:true});
 }
 if(action==="verification"&&request.method==="POST"){
  if(!config.verificationReady)return json({error:"Phone verification is not connected yet. No text message has been sent."},503);
  const number=normalizePhone(payload.phone),name=firstName(payload.firstName);
  if(!number||!name||payload.verificationConsent!==true)return json({error:"Enter your first name and a phone number with country code, and agree to receive one verification text."},400);
  if((config.mode==="test"||config.trialMode)&&!config.testNumbers.includes(number))return json({error:"This test deployment only texts the two team-approved numbers. Your number must also be verified in the team's Twilio account before testing."},403);
  const now=Date.now(),day=Math.floor(now/86400000);
  await db.prepare("INSERT INTO phone_profiles(user_id,first_name,updated_at) VALUES(?,?,?) ON CONFLICT DO NOTHING").bind(user.userId,name,now).run();
  const encrypted=await seal(number,env.PHONE_ENCRYPTION_KEY!);
  if(config.demoVerification){
   // The number is on the team's test allowlist (checked above): trust it without sending a text. Calls stay paused.
   await db.prepare("UPDATE phone_profiles SET first_name=?,phone_cipher=?,verified_at=?,pending_cipher=NULL,verification_started_at=NULL,code_attempts=0,paused=1,updated_at=? WHERE user_id=?").bind(name,encrypted,now,now,user.userId).run();
   return json({ok:true,verified:true,phoneMasked:maskedPhone(number),message:"Test number confirmed without a text message (demo mode)."});
  }
  const quota=await db.prepare("UPDATE phone_profiles SET first_name=?,pending_cipher=?,verification_started_at=?,verification_count=CASE WHEN verification_day=? THEN verification_count+1 ELSE 1 END,verification_day=?,code_attempts=0,paused=1,updated_at=? WHERE user_id=? AND (verification_started_at IS NULL OR verification_started_at<?) AND (verification_day<>? OR verification_count<5)")
   .bind(name,encrypted,now,day,day,now,user.userId,now-60000,day).run();
  if(!quota.meta.changes)return json({error:"Please wait a minute before requesting another code. Verification texts are limited to five per day."},429);
  try{await verify.start(number)}
  catch(error){const failure=verificationFailure(error);return json({error:failure.message},failure.status)}
  return json({ok:true,phoneMasked:maskedPhone(number)});
 }
 if(action==="verification-check"&&request.method==="POST"){
  if(!config.verificationReady)return json({error:"Phone verification is not connected yet."},503);
  if(typeof payload.code!=="string"||!/^\d{4,10}$/.test(payload.code))return json({error:"Enter the verification code from your text message."},400);
  const p=await service.profile(user.userId);
  if(!p?.pending_cipher||!p.verification_started_at||p.verification_started_at<Date.now()-10*60000)return json({error:"Request a fresh verification code."},400);
  const quota=await db.prepare("UPDATE phone_profiles SET code_attempts=code_attempts+1 WHERE user_id=? AND pending_cipher=? AND code_attempts<5").bind(user.userId,p.pending_cipher).run();
  if(!quota.meta.changes)return json({error:"Too many code attempts. Request a new code."},429);
  let approved=false;
  try{approved=await verify.check(await unseal(p.pending_cipher,env.PHONE_ENCRYPTION_KEY!),payload.code)}catch(error){const failure=verificationFailure(error,true);return json({error:failure.message},failure.status)}
  if(!approved)return json({error:"That code was not approved. Please check the code and try again."},400);
  const result=await db.prepare("UPDATE phone_profiles SET phone_cipher=pending_cipher,verified_at=?,pending_cipher=NULL,paused=1,updated_at=? WHERE user_id=? AND pending_cipher=?").bind(Date.now(),Date.now(),user.userId,p.pending_cipher).run();
  if(!result.meta.changes)return json({error:"Your verification changed. Request a fresh code."},409);
  return json({ok:true,message:config.enabled?"Phone verified. Calls remain paused until you explicitly enable them.":"Phone verified. Automated calls are still off."});
 }
 if(action==="remove-number"&&request.method==="POST"){
  await db.prepare("UPDATE phone_profiles SET phone_cipher=NULL,pending_cipher=NULL,verified_at=NULL,recipient_consent=0,giver_consent=0,paused=1,updated_at=? WHERE user_id=?").bind(Date.now(),user.userId).run();
  return json({ok:true});
 }
 if(action==="jobs"&&request.method==="GET"){
  const rows=await db.prepare("SELECT j.id,j.listing_id,j.need_id,j.giver_id,j.recipient_id,j.status,j.score,j.match_reason,j.attempts,j.hold_until,j.outcome,j.updated_at,l.title,n.title AS need_title FROM call_jobs j JOIN listings l ON l.id=j.listing_id JOIN needs n ON n.id=j.need_id WHERE j.giver_id=? OR j.recipient_id=? ORDER BY j.updated_at DESC LIMIT 50").bind(user.userId,user.userId).all<Record<string,any>>();
  return json({config:{enabled:config.enabled,mode:config.mode,message:config.message},jobs:rows.results.map(r=>({id:r.id,listingId:r.listing_id,needId:r.need_id,title:r.title,needTitle:r.need_title,role:r.recipient_id===user.userId?"recipient":"giver",status:["starting","calling","ringing"].includes(r.status)&&r.hold_until<Date.now()?"no_answer":r.status,matchReason:r.match_reason,outcome:r.outcome,attempts:r.attempts,updatedAt:r.updated_at}))});
 }
 if(action==="retry"&&request.method==="POST"){
  if(!config.enabled)return json({error:config.message},503);
  try{await service.retry(String(payload.jobId||""),user.userId);return json({ok:true})}catch(error){return json({error:error instanceof Error?error.message:"This introduction cannot be retried."},409)}
 }
 return json({error:"Not found."},404);
}
