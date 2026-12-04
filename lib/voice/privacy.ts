
const encoder=new TextEncoder();
function base64(bytes:Uint8Array){let text="";for(const byte of bytes)text+=String.fromCharCode(byte);return btoa(text)}
function fromBase64(text:string){return Uint8Array.from(atob(text),c=>c.charCodeAt(0))}
async function key(secret:string){const bytes=fromBase64(secret);if(bytes.length!==32)throw new Error("Phone encryption is not configured.");return crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["encrypt","decrypt"])}
export function normalizePhone(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const number=value.trim().replace(/[ ()-]/g,"");
 return /^\+[1-9]\d{7,14}$/.test(number)?number:null;
}
export function firstName(value:unknown):string|null{
 if(typeof value!=="string")return null;const name=value.trim();
 return name.length>=1&&name.length<=50&&!/[\r\n<>]/.test(name)?name:null;
}
export async function seal(value:string,secret:string){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(secret),encoder.encode(value));
 return "v1."+base64(iv)+"."+base64(new Uint8Array(ciphertext));
}
export async function unseal(value:string,secret:string){
 const [version,iv,body]=value.split(".");
 if(version!=="v1"||!iv||!body)throw new Error("Phone details could not be read.");
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:fromBase64(iv)},await key(secret),fromBase64(body)));
}
export const maskedPhone=(number:string)=>"••• ••• "+number.slice(-4);
export async function validWebhookAuthorization(header:string|null,secret:string|undefined){
 if(!secret||!header?.startsWith("Bearer "))return false;
 const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(header.slice(7))),crypto.subtle.digest("SHA-256",encoder.encode(secret))]);
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=0;
 for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];return diff===0;
}
