
export interface VoiceEnvironment {
 VOICE_CALLS_ENABLED?:string; VOICE_VERIFICATION_ENABLED?:string; VOICE_MODE?:string;
 VOICE_PUBLIC_URL?:string; VOICE_TEST_NUMBERS?:string; PHONE_ENCRYPTION_KEY?:string;
 VAPI_PUBLIC_KEY?:string; VAPI_API_KEY?:string; VAPI_ASSISTANT_ID?:string; VAPI_PHONE_NUMBER_ID?:string;
 VAPI_WEBHOOK_SECRET?:string; TWILIO_ACCOUNT_SID?:string; TWILIO_AUTH_TOKEN?:string; TWILIO_VERIFY_SERVICE_SID?:string; TWILIO_TRIAL_MODE?:string;
}
export const HOLD_MS=4*60*1000;
export const MAX_CALL_ATTEMPTS=2;
export function voiceConfig(env:VoiceEnvironment) {
 const verificationReady=env.VOICE_VERIFICATION_ENABLED==="true" && !!env.PHONE_ENCRYPTION_KEY && !!env.TWILIO_ACCOUNT_SID && !!env.TWILIO_AUTH_TOKEN && !!env.TWILIO_VERIFY_SERVICE_SID;
 let origin="";try{const url=new URL(env.VOICE_PUBLIC_URL||"");if(url.protocol==="https:"&&!url.username&&!url.password)origin=url.origin}catch{}
 const testNumbers=(env.VOICE_TEST_NUMBERS||"").split(",").map(x=>x.trim()).filter(Boolean);
 const mode=env.VOICE_MODE==="live"?"live":"test";
 const configured=!!origin && !!env.PHONE_ENCRYPTION_KEY && !!env.VAPI_API_KEY && !!env.VAPI_PUBLIC_KEY && !!env.VAPI_ASSISTANT_ID && !!env.VAPI_PHONE_NUMBER_ID && !!env.VAPI_WEBHOOK_SECRET;
 const enabled=env.VOICE_CALLS_ENABLED==="true" && configured && verificationReady && (mode==="live"||testNumbers.length>=2);
 return {enabled,configured,verificationReady,mode,origin,testNumbers,trialMode:env.TWILIO_TRIAL_MODE==="true",
  message:enabled?(mode==="test"?"Phone introductions are enabled for agreed test numbers only.":"Phone introductions are enabled for verified, opted-in neighbors."):"Phone introductions are being connected. No automated calls are being placed.",
 };
}
export function allowedNumber(number:string,env:VoiceEnvironment) {
 const c=voiceConfig(env);return c.enabled && (c.mode==="live"||c.testNumbers.includes(number));
}
