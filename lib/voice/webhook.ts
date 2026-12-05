
import { validWebhookAuthorization } from "./privacy.ts";
import { voiceConfig, type VoiceEnvironment } from "./config.ts";
import { VoiceService } from "./service.ts";
import type { VoiceProvider } from "./provider.ts";
import type { Db } from "../platform/db.ts";
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function voiceWebhook(request:Request,db:Db|undefined,env:VoiceEnvironment,provider?:VoiceProvider){
 if(!(await validWebhookAuthorization(request.headers.get("authorization"),env.VAPI_WEBHOOK_SECRET)))return json({error:"Unauthorized."},401);
 if(!db)return json({error:"Phone service unavailable."},503);
 if(Number(request.headers.get("content-length")||0)>262144)return json({error:"Request too large."},413);
 const raw=await request.text();if(raw.length>262144)return json({error:"Request too large."},413);
 let body:any;try{body=JSON.parse(raw)}catch{return json({error:"Invalid request."},400)}
 const message=body?.message;
 if(!message||typeof message.type!=="string")return json({error:"Invalid event."},400);
 const service=new VoiceService(db,env,provider);
 const job=await service.bindCallback(message.call);
 if(!job)return json({error:"Unknown call."},404);
 // A cancellation while ringing may precede a late provider connection.
 // Recheck at connection time so that answering cannot revive an opted-out call.
 const active=["starting","calling","ringing","accepted","transferring"].includes(job.status)&&(["accepted","transferring"].includes(job.status)||job.hold_until>Date.now());
 if(message.type==="status-update"&&message.status==="in-progress"&&(!active||(!(await service.eligible(job))&&!(await service.eligible(job,true))))){
  await service.stop(job);
  await service.finish(job.id,"cancelled","no_longer_eligible");
  return json({ok:true});
 }
 if(message.type==="transfer-destination-request")return json({error:"Ayllo only allows transfers initiated by its verified decision handler."});
 if(message.type==="tool-calls"){
  const tools=Array.isArray(message.toolCallList)?message.toolCallList:message.toolWithToolCallList?.map((x:any)=>x.toolCall)||[];
  const results=[];
  for(const tool of tools.slice(0,5)){
   const name=tool.function?.name,id=tool.id;
   if(typeof id!=="string")continue;
   if(name!=="ayllo_match_decision"){results.push({toolCallId:id,name,result:JSON.stringify({status:"blocked",message:"Unknown action."})});continue}
   let args=tool.function.arguments;
   if(typeof args==="string")try{args=JSON.parse(args)}catch{args={}}
   if(!voiceConfig(env).enabled){await service.stop(job);await service.finish(job.id,"cancelled","calling_disabled");results.push({toolCallId:id,name,result:JSON.stringify({status:"blocked",message:"Automated calling is disabled. End the call."})});continue}
   const result=await service.decision(job.id,String(args?.decision||""),args?.confirmedByRecipient===true,String(args?.recipientReply||"").slice(0,160));
   results.push({toolCallId:id,name,result:JSON.stringify(result)});
  }
  return json({results});
 }
 if(message.type==="status-update"){
  if(message.status==="ringing")await db.prepare("UPDATE call_jobs SET status='ringing',updated_at=? WHERE id=? AND status IN ('starting','calling') AND outcome IS DISTINCT FROM 'call_in_progress'").bind(Date.now(),job.id).run();
  if(message.status==="in-progress")await db.prepare("UPDATE call_jobs SET status='calling',outcome='call_in_progress',updated_at=? WHERE id=? AND status IN ('starting','ringing','calling')").bind(Date.now(),job.id).run();
  if(message.status==="ended")await service.ended(job.id,String(message.endedReason||message.call?.endedReason||""));
 }else if(message.type==="end-of-call-report")await service.ended(job.id,String(message.endedReason||message.call?.endedReason||""));
 return json({ok:true});
}
