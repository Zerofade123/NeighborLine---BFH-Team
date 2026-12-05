
export interface VoiceEnvironment {
 VOICE_CALLS_ENABLED?:string; VOICE_VERIFICATION_ENABLED?:string; VOICE_MODE?:string;
 VOICE_PUBLIC_URL?:string; APP_URL?:string; VOICE_TEST_NUMBERS?:string; PHONE_ENCRYPTION_KEY?:string;
 VAPI_PUBLIC_KEY?:string; VAPI_API_KEY?:string; VAPI_ASSISTANT_ID?:string; VAPI_PHONE_NUMBER_ID?:string;
 VAPI_WEBHOOK_SECRET?:string; TWILIO_ACCOUNT_SID?:string; TWILIO_AUTH_TOKEN?:string; TWILIO_VERIFY_SERVICE_SID?:string; TWILIO_TRIAL_MODE?:string; VOICE_TRUST_TEST_NUMBERS?:string;
}
export const HOLD_MS=4*60*1000;
export const MAX_CALL_ATTEMPTS=2;
export function voiceConfig(env:VoiceEnvironment) {
 const smsReady=env.VOICE_VERIFICATION_ENABLED==="true" && !!env.PHONE_ENCRYPTION_KEY && !!env.TWILIO_ACCOUNT_SID && !!env.TWILIO_AUTH_TOKEN && !!env.TWILIO_VERIFY_SERVICE_SID;
 // The provider calls back on the public origin: VOICE_PUBLIC_URL, or APP_URL when it is not set.
 let origin="";try{const url=new URL(env.VOICE_PUBLIC_URL||env.APP_URL||"");if(url.protocol==="https:"&&!url.username&&!url.password)origin=url.origin}catch{}
 const testNumbers=(env.VOICE_TEST_NUMBERS||"").split(",").map(x=>x.trim()).filter(Boolean);
 const mode=env.VOICE_MODE==="live"?"live":"test";
 // Demo without SMS: in test mode only, the team's own allowlisted numbers are trusted without a text message.
 // Every other number is still refused, and live mode always needs real SMS verification.
 const demoVerification=!smsReady && env.VOICE_TRUST_TEST_NUMBERS==="true" && mode==="test" && !!env.PHONE_ENCRYPTION_KEY && testNumbers.length>=2;
 const verificationReady=smsReady||demoVerification;
 const configured=!!origin && !!env.PHONE_ENCRYPTION_KEY && !!env.VAPI_API_KEY && !!env.VAPI_PUBLIC_KEY && !!env.VAPI_ASSISTANT_ID && !!env.VAPI_PHONE_NUMBER_ID && !!env.VAPI_WEBHOOK_SECRET;
 const enabled=env.VOICE_CALLS_ENABLED==="true" && configured && verificationReady && (mode==="live"||testNumbers.length>=2);
 return {enabled,configured,verificationReady,demoVerification,mode,origin,testNumbers,trialMode:env.TWILIO_TRIAL_MODE==="true",
  message:enabled?(mode==="test"?"Phone introductions are enabled for agreed test numbers only.":"Phone introductions are enabled for verified, opted-in neighbors."):"Phone introductions are being connected. No automated calls are being placed.",
 };
}
export function allowedNumber(number:string,env:VoiceEnvironment) {
 const c=voiceConfig(env);return c.enabled && (c.mode==="live"||c.testNumbers.includes(number));
}
