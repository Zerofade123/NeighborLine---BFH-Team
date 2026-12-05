import { env } from "../../../../lib/platform/env";
import { databaseMode, getDb } from "../../../../lib/platform/db";
import { afterResponse } from "../../../../lib/platform/background";
import { voiceWebhook } from "../../../../lib/voice/webhook";
import { VoiceService } from "../../../../lib/voice/service";
import { voiceConfig } from "../../../../lib/voice/config";
import { validWebhookAuthorization } from "../../../../lib/voice/privacy";
export const dynamic="force-dynamic";
// Private operational readiness: no credentials, full phone numbers or personal profiles.
export async function GET(request:Request) {
 if(!(await validWebhookAuthorization(request.headers.get("authorization"),env.VAPI_WEBHOOK_SECRET)))return Response.json({error:"Unauthorized."},{status:401,headers:{"Cache-Control":"no-store"}});
 const config=voiceConfig(env);
 return Response.json({enabled:config.enabled,configured:config.configured,verificationReady:config.verificationReady,demoVerification:config.demoVerification,mode:config.mode,testNumberEndings:config.testNumbers.map(number=>number.slice(-4)),databaseReady:databaseMode()!=="unavailable"},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:Request) {
 try{
  const db=databaseMode()==="unavailable"?undefined:getDb();
  const response=await voiceWebhook(request,db,env);
  // A decline or a finished call frees the next person in the queue.
  if(db&&response.ok)void afterResponse(()=>new VoiceService(db,env).dispatch());
  return response;
 }
 catch{return Response.json({error:"The call event could not be processed."},{status:500,headers:{"Cache-Control":"no-store"}})}
}
