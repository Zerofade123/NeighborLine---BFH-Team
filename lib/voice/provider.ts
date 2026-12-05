
import type { VoiceEnvironment } from "./config.ts";
import { voiceConfig } from "./config.ts";
export type CallInput={jobId:string;attempt:number;recipientNumber:string;firstName:string;itemTitle:string;description:string;area:string};
export type CreatedCall={id:string;controlUrl?:string};
export interface VoiceProvider {
 createCall(input:CallInput):Promise<CreatedCall>;
 transfer(callId:string,number:string):Promise<void>;
 stop(callId:string):Promise<void>;
}
export class ProviderError extends Error { uncertain:boolean; constructor(uncertain=false){super("The phone service could not confirm the action.");this.uncertain=uncertain} }
export function safeControlUrl(value:unknown){
 if(typeof value!=="string")throw new ProviderError();
 let url:URL;try{url=new URL(value)}catch{throw new ProviderError()}
 if(url.protocol!=="https:"||url.username||url.password||!(url.hostname==="api.vapi.ai"||url.hostname.endsWith(".vapi.ai")))throw new ProviderError();
 return url.href;
}
export class VapiProvider implements VoiceProvider {
 env:VoiceEnvironment;fetcher:typeof fetch;
 constructor(env:VoiceEnvironment,fetcher:typeof fetch=fetch){this.env=env;this.fetcher=fetcher}
 async request(path:string,body?:unknown){
  let result:Response;
  try{result=await this.fetcher("https://api.vapi.ai"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+this.env.VAPI_API_KEY,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(7000),redirect:"manual"})}
  catch{throw new ProviderError(true)}
  if(!result.ok)throw new ProviderError(result.status>=500);
  try{return await result.json() as any}catch{throw new ProviderError(true)}
 }
 async createCall(input:CallInput):Promise<CreatedCall>{
  if(!voiceConfig(this.env).enabled)throw new ProviderError();
  // The server URL and authenticated credentials belong to the saved assistant.
  // Never override the server in this per-call payload: Vapi withholds credentials on that path.
  const call=await this.request("/call",{
   assistantId:this.env.VAPI_ASSISTANT_ID,phoneNumberId:this.env.VAPI_PHONE_NUMBER_ID,
   customer:{number:input.recipientNumber,name:input.firstName},
   metadata:{aylloJobId:input.jobId,aylloAttempt:input.attempt},
   assistantOverrides:{variableValues:{firstName:input.firstName,itemTitle:input.itemTitle,itemDescription:input.description.slice(0,500),neighborhood:input.area}}
  });
  if(typeof call.id!=="string")throw new ProviderError(true);
  return {id:call.id,...(call.monitor?.controlUrl?{controlUrl:safeControlUrl(call.monitor.controlUrl)}:{})};
 }
 async control(callId:string,body:unknown){
  // Fetch the control capability from the provider, not from user/tool arguments.
  const call=await this.request("/call/"+encodeURIComponent(callId));
  if(call.id!==callId||call.status!=="in-progress")throw new ProviderError();
  const controlUrl=safeControlUrl(call.monitor?.controlUrl);
  let response:Response;try{response=await this.fetcher(controlUrl,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+this.env.VAPI_PUBLIC_KEY},body:JSON.stringify(body),signal:AbortSignal.timeout(7000),redirect:"manual"})}catch{throw new ProviderError(true)}
  if(!response.ok)throw new ProviderError(response.status>=500);
 }
 async transfer(callId:string,number:string){await this.control(callId,{type:"transfer",destination:{type:"number",number},content:"Connecting you with the giver now."})}
 async stop(callId:string){await this.control(callId,{type:"end-call"})}
}
export class VerificationError extends ProviderError {
 code:number;httpStatus:number;
 constructor(code=0,httpStatus=502){super(httpStatus>=500);this.code=code;this.httpStatus=httpStatus}
}
// Provider error text can contain phone numbers or account details. Never forward it.
export function verificationFailure(error:unknown,checking=false){
 const code=error instanceof VerificationError?error.code:0;
 if(code===21608)return {status:403,message:"Twilio trial can only text numbers verified in the team's Twilio account. Ask the team to add your test number there first."};
 if(code===60200)return {status:400,message:checking?"Check the code and try again.":"Enter a valid phone number with country code, such as +1 followed by the US number."};
 if(code===60203||code===60202||code===20429||(error instanceof VerificationError&&error.httpStatus===429))return {status:429,message:"Twilio's verification attempt limit was reached. Wait for the current code to expire before requesting another."};
 if(code===20404&&checking)return {status:400,message:"That verification has expired or was already completed. Request a fresh code."};
 if(code===20003||code===20404)return {status:503,message:"Phone verification is temporarily unavailable. Ask the project team to check the Twilio account credentials and Verify Service SID."};
 return {status:502,message:checking?"The verification check could not be completed. Please try again.":"The service could not confirm sending a code. Do not request another immediately; if a text arrives, use the latest code."};
}
export class TwilioVerify {
 env:VoiceEnvironment;fetcher:typeof fetch;
 constructor(env:VoiceEnvironment,fetcher:typeof fetch=fetch){this.env=env;this.fetcher=fetcher}
 async request(path:string,params:Record<string,string>){
  if(!voiceConfig(this.env).verificationReady)throw new ProviderError();
  let result:Response;try{result=await this.fetcher("https://verify.twilio.com/v2/Services/"+encodeURIComponent(this.env.TWILIO_VERIFY_SERVICE_SID!)+"/"+path,{method:"POST",headers:{Authorization:"Basic "+btoa(this.env.TWILIO_ACCOUNT_SID+":"+this.env.TWILIO_AUTH_TOKEN),"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params),signal:AbortSignal.timeout(7000),redirect:"manual"})}catch{throw new ProviderError(true)}
  let data:any;try{data=await result.json()}catch{throw new VerificationError(0,502)}
  if(!result.ok)throw new VerificationError(typeof data.code==="number"?data.code:0,result.status);
  return data as {status?:string};
 }
 async start(number:string){const result=await this.request("Verifications",{To:number,Channel:"sms"});if(result.status!=="pending")throw new VerificationError()}
 async check(number:string,code:string){return (await this.request("VerificationCheck",{To:number,Code:code})).status==="approved"}
}
