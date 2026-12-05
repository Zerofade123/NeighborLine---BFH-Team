import { env } from "../../../../lib/platform/env";
import { databaseMode, getDb } from "../../../../lib/platform/db";
import { afterResponse } from "../../../../lib/platform/background";
import { voiceWebhook } from "../../../../lib/voice/webhook";
import { VoiceService } from "../../../../lib/voice/service";
export const dynamic="force-dynamic";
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
