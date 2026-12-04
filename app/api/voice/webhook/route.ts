import { env } from "cloudflare:workers";
import { voiceWebhook } from "../../../../lib/voice/webhook";
export const dynamic="force-dynamic";
export async function POST(request:Request) {
 try{return await voiceWebhook(request,env.DB,env)}
 catch{return Response.json({error:"The call event could not be processed."},{status:500,headers:{"Cache-Control":"no-store"}})}
}
