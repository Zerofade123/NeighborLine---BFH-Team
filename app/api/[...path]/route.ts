import { env } from "../../../lib/platform/env";
import { databaseMode, getDb, type Statement } from "../../../lib/platform/db";
import { getUser } from "../../../lib/platform/auth";
import * as storage from "../../../lib/platform/storage";
import { afterResponse } from "../../../lib/platform/background";
import { sameOrigin } from "../../../lib/platform/origin";
import { canUsePhone, voiceApi } from "../../../lib/voice/api";
import { VoiceService } from "../../../lib/voice/service";

import { communityApi } from "../../../lib/community/api";
import { aiReady } from "../../../lib/community/enrichment";
import { speechReady } from "../../../lib/speech";
import { areBlocked, createMatches } from "../../../lib/community/service";
import { validAttributes } from "../../../lib/community/matching";
import { knownPlaces, radiusChoices } from "../../../lib/community/places";
import { prohibitedItem } from "../../../lib/community/prohibited";

export const dynamic = "force-dynamic";
type Listing = Record<string, any>;
const categories = ["books","food","electronics","clothing","furniture","kitchen","kids","garden","other"];
const json = (data:unknown,status=200) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const firstNameOf=(user:{fullName:string|null;displayName:string})=>(user.fullName||user.displayName).split(" ")[0].slice(0,50)||"Neighbor";
const text = (v:unknown,max:number,min=1) => typeof v==="string" && v.trim().length>=min && v.trim().length<=max ? v.trim() : null;
function publicItem(row:Listing,userId?:string) {
 return {id:row.id,title:row.title,description:row.description,category:row.category,kind:row.kind,condition:row.condition,area:row.area,pickup:row.pickup,attributes:JSON.parse(row.attributes||"{}"),photos:JSON.parse(row.photos||"[]"),status:row.status,createdAt:row.created_at,mine:row.owner_id===userId,name:row.name,...(row.owner_id===userId?{handoff:row.handoff_notes||"",callOptIn:!!row.call_opt_in}:{})};
}
async function body(request:Request) {
 if(Number(request.headers.get("content-length")||0)>6_000_000) throw new Error("TOO_LARGE");
 const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>6_000_000)throw new Error("TOO_LARGE");
 try{return JSON.parse(raw)}catch{throw new Error("BAD_JSON")}
}
async function handle(request:Request, payload?:Record<string,any>) {
 const url=new URL(request.url);
 const parts=url.pathname.split("/").filter(Boolean).slice(1);
 const db=databaseMode()==="unavailable"?null:getDb();
 // Photos are public and cacheable: serve them before reading the session, so no cookie is ever attached.
 if(parts[0]==="photos" && request.method==="GET" && parts.length===2) {
  if(!db)return json({error:"Shared storage is being prepared. Please try again shortly."},503);
  if(!/^[a-f0-9-]{36}\.jpg$/.test(parts[1]))return json({error:"Photo not found."},404);
  const photo=await storage.get("photos/"+parts[1]);
  if(!photo)return json({error:"Photo not found."},404);
  return new Response(photo.bytes as BodyInit,{headers:{"Content-Type":"image/jpeg","Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff"}});
 }
 const user=await getUser();
 if(parts[0]==="session" && request.method==="GET") {
  const profile=user&&db?await db.prepare("SELECT area,radius_miles FROM profiles WHERE user_id=?").bind(user.userId).first<{area:string;radius_miles:number}>().catch(()=>null):null;
  return json({user:user?{name:firstNameOf(user),email:user.email,area:profile?.area||"",radius:profile?.radius_miles??0}:null,aiAvailable:aiReady(env),naturalVoiceAvailable:!!user&&speechReady(env),places:knownPlaces.map(p=>p.replace(/\b\w/g,c=>c.toUpperCase()))});
 }
 if(!db) return json({error:"Shared storage is being prepared. Please try again shortly."},503);
 if(parts[0]==="listings" && parts.length===1 && request.method==="GET") {
  const rows=await db.prepare("SELECT l.* FROM listings l WHERE l.status='available' AND l.id NOT LIKE 'qa-call-%' AND l.kind IN ('offer','request') AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=l.owner_id) OR (b.blocker_id=l.owner_id AND b.blocked_id=?)) AND NOT EXISTS(SELECT 1 FROM call_jobs j WHERE j.listing_id=l.id AND j.status IN ('starting','calling','ringing') AND j.hold_until>?) AND NOT EXISTS(SELECT 1 FROM needs n WHERE n.source_listing_id=l.id AND n.status<>'open') ORDER BY l.created_at DESC LIMIT 200").bind(user?.userId||"",user?.userId||"",Date.now()).all();
  return json({listings:rows.results.map(r=>publicItem(r as Listing,user?.userId))});
 }
 if(request.method!=="GET") {
  if(!sameOrigin(request))return json({error:"Please submit this action from Ayllo."},403);
  if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"Use JSON for this request."},415);
 }
 if(!user)return json({error:"Sign in to post, request an item, or manage your listings.",signIn:true},401);

 if(parts[0]==="profile" && parts.length===1 && request.method==="POST") {
  const area=text(payload?.area,60),radius=Number(payload?.radius);
  if(!area||!radiusChoices.includes(radius))return json({error:"Add your neighborhood (not your street address) and choose how far you can go."},400);
  await db.prepare("INSERT INTO profiles(user_id,area,radius_miles,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET area=excluded.area,radius_miles=excluded.radius_miles,updated_at=excluded.updated_at").bind(user.userId,area,radius,Date.now()).run();
  // A wider radius can reveal matches for requests that are already open.
  const open=await db.prepare("SELECT id FROM needs WHERE user_id=? AND status='open'").bind(user.userId).all<{id:string}>();
  for(const need of open.results)try{await createMatches(db,{needId:need.id})}catch{console.error("Ayllo matching could not refresh after a profile change")}
  return json({profile:{area,radius}});
 }

 if(["matches","safety","enrichment"].includes(parts[0]) || (parts[0]==="needs"&&payload?.action==="details"))return communityApi(request,parts,user.userId,db,env,payload);

 if(parts[0]==="voice")return voiceApi(request,parts,user,db,env,payload);

 if(parts[0]==="mine" && request.method==="GET") {
  const [owned,sent,incoming,funds,needs]=await Promise.all([
   db.prepare("SELECT * FROM listings WHERE owner_id=? ORDER BY created_at DESC LIMIT 100").bind(user.userId).all(),
   db.prepare("SELECT r.*,EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=l.owner_id AND b.blocked_id=r.requester_id) OR (b.blocker_id=r.requester_id AND b.blocked_id=l.owner_id)) AS is_blocked,l.title,l.status,l.recipient_id,l.recipient_need_id,l.kind,l.handoff_notes,n.status AS need_status,n.title AS need_title,n.reserved_listing_id FROM requests r JOIN listings l ON l.id=r.listing_id LEFT JOIN needs n ON n.id=r.need_id WHERE r.requester_id=? ORDER BY r.created_at DESC LIMIT 100").bind(user.userId).all(),
   db.prepare("SELECT r.*,EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=l.owner_id AND b.blocked_id=r.requester_id) OR (b.blocker_id=r.requester_id AND b.blocked_id=l.owner_id)) AS is_blocked,l.title,l.status,l.recipient_id,l.recipient_need_id,n.status AS need_status,n.title AS need_title,n.reserved_listing_id FROM requests r JOIN listings l ON l.id=r.listing_id LEFT JOIN needs n ON n.id=r.need_id WHERE l.owner_id=? ORDER BY r.created_at DESC LIMIT 200").bind(user.userId).all(),
   db.prepare("SELECT id,target,amount_cents,created_at FROM pledges WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(user.userId).all(),
   db.prepare("SELECT id,title,category,area,description,attributes,call_opt_in,status,reserved_listing_id FROM needs WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(user.userId).all()
  ]);
  function requestView(r:any) {
   const accepted=r.recipient_id===r.requester_id && (!r.need_id || r.recipient_need_id===r.need_id);
   let state="pending";
   if(r.is_blocked)state="blocked";
   else if(r.withdrawn)state="withdrawn";
   else if(accepted && r.status==="given")state="completed";
   else if(r.need_status==="fulfilled" || r.need_status==="cancelled")state="need_closed";
   else if(accepted && r.status==="reserved")state="accepted";
   else if(r.need_status==="reserved")state="covered";
   else if(r.expires_at<Date.now())state="expired";
   else if(r.status!=="available")state="unavailable";
   return {id:r.id,listingId:r.listing_id,title:r.title,name:r.name,message:r.message,status:r.status,accepted,state,needId:r.need_id,needTitle:r.need_title,expiresAt:r.expires_at,canApprove:state==="pending",handoff:accepted?r.handoff_notes||"":""};
  }
  return json({listings:owned.results.map(r=>publicItem(r as Listing,user.userId)),
   requests:sent.results.map(requestView),incoming:incoming.results.map(requestView),
   needs:needs.results.map((r:any)=>({id:r.id,title:r.title,category:r.category,area:r.area,description:r.description,attributes:JSON.parse(r.attributes||"{}"),callOptIn:!!r.call_opt_in,status:r.status,reservedListingId:r.reserved_listing_id})),
   pledges:funds.results.map((r:any)=>({id:r.id,target:r.target,amount:r.amount_cents/100,createdAt:r.created_at}))});
 }
 if(parts[0]==="listings" && parts.length===1 && request.method==="POST") {
  const data=payload!;
  const title=text(data.title,90),description=text(data.description,1500),name=text(data.name,50),area=text(data.area,60),pickup=text(data.pickup,240);
  if(!title||!description||!name||!area||!pickup||!categories.includes(data.category)||!["offer","request","time"].includes(data.kind)||!["Like new","Good","Well-loved","Not applicable"].includes(data.condition))return json({error:"Please complete the title, category, condition, description, name, neighborhood, and pickup details."},400);
  if(!["offer","request"].includes(data.kind))return json({error:"Choose to give an item or ask for one."},400);
  if(prohibitedItem(title+" "+description))return json({error:"Ayllo can't be used to give or ask for weapons, tasers, explosives, drugs, medication, alcohol or tobacco."},400);
  const attributes=data.attributes===undefined?{}:validAttributes(data.attributes);
  if(!attributes)return json({error:"Check the item matching details."},400);
  const callOptIn=data.callOptIn===true;
  if(callOptIn && !(await canUsePhone(db,user.userId,data.kind==="request"?"recipient":"giver")))return json({error:"Verify your phone and enable the matching call preference in Phone settings first."},400);
  const photos=data.photos;
  if(!Array.isArray(photos)||photos.length>4||(data.kind==="offer"&&photos.length===0))return json({error:"Add at least one photo for an item, and no more than four."},400);
  const decoded:Uint8Array[]=[];
  for(const photo of photos) {
   if(typeof photo!=="string"||photo.length>1_300_000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))return json({error:"Please use a valid item photograph."},400);
   let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(photo.split(",")[1]),c=>c.charCodeAt(0))}catch{return json({error:"A photo could not be read."},400)}
   if(bytes.length>1_500_000||bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return json({error:"A photo is too large or has an unsupported format."},400);
   decoded.push(bytes);
  }
  const limit=await db.prepare("SELECT count(*) AS count FROM listings WHERE owner_id=? AND created_at>?").bind(user.userId,Date.now()-86400000).first<{count:number}>();
  if(limit&&limit.count>=30)return json({error:"You have posted quite a few items today. Please come back tomorrow."},429);
  const keys:string[]=[];
  try {
   for(const bytes of decoded){const key="photos/"+crypto.randomUUID()+".jpg";keys.push(key);await storage.put(key,bytes,"image/jpeg")}
   const id=crypto.randomUUID(),now=Date.now();
   const writes=[db.prepare("INSERT INTO listings(id,owner_id,name,title,description,category,kind,condition,area,pickup,photos,status,call_opt_in,created_at,updated_at,attributes) VALUES(?,?,?,?,?,?,?,?,?,?,?,'available',?,?,?,?)").bind(id,user.userId,name,title,description,data.category,data.kind,data.condition,area,pickup,JSON.stringify(keys.map(k=>"/api/"+k)),Number(callOptIn),now,now,JSON.stringify(attributes))];
   const newNeedId=crypto.randomUUID();
   if(data.kind==="request")writes.push(db.prepare("INSERT INTO needs(id,user_id,title,category,area,description,call_opt_in,source_listing_id,status,created_at,updated_at,attributes) VALUES(?,?,?,?,?,?,?,?,'open',?,?,?)").bind(newNeedId,user.userId,title,data.category,area,description,Number(callOptIn),id,now,now,JSON.stringify(attributes)));
   await db.batch(writes);
   try{await createMatches(db,data.kind==="request"?{needId:newNeedId}:{listingId:id})}catch{console.error("Ayllo matching could not complete after publishing")}
   return json({listing:publicItem({id,owner_id:user.userId,name,title,description,category:data.category,kind:data.kind,condition:data.condition,area,pickup,attributes:JSON.stringify(attributes),photos:JSON.stringify(keys.map(k=>"/api/"+k)),call_opt_in:Number(callOptIn),status:"available",created_at:now},user.userId)},201);
  } catch(error) {await Promise.allSettled(keys.map(key=>storage.remove(key)));throw error}
 }

 if(parts[0]==="listings" && parts[1] && parts[2]==="requests" && request.method==="POST") {
  const listing=await db.prepare("SELECT * FROM listings WHERE id=?").bind(parts[1]).first<Listing>();
  if(!listing || listing.status!=="available")return json({error:"This item is no longer available. Refresh the board to see what is still available."},409);
  if(await areBlocked(db,user.userId,listing.owner_id))return json({error:"Requests between these accounts are blocked."},403);
  if(listing.owner_id===user.userId)return json({error:"This is your own listing. Manage it in My corner."},400);
  const data=payload!,name=text(data.name,50),message=text(data.message,600,5),now=Date.now();
  if(!name||!message)return json({error:"Add your first name and a short note about your interest or offer."},400);
  const callOptIn=data.callOptIn===true;
  if(callOptIn && !(await canUsePhone(db,user.userId,"recipient")))return json({error:"Verify your phone and enable calls about your needs in Phone settings first."},400);
  let needId:string|null=null;
  const statements:Statement[]=[];
  if(listing.kind!=="request") {
   if(data.needId && data.needId!=="new"){
    const need=await db.prepare("SELECT * FROM needs WHERE id=? AND user_id=?").bind(data.needId,user.userId).first<Listing>();
    if(!need || need.status!=="open")return json({error:"This need is already covered or closed. Reopen it in My corner before making another request."},409);
    needId=need.id;
   }else{
    const title=text(data.needTitle,100);
    if(!title)return json({error:"Give this need a name, such as 'One study chair', so related requests stay together."},400);
    needId=crypto.randomUUID();
    statements.push(db.prepare("INSERT INTO needs(id,user_id,title,category,area,description,call_opt_in,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'open',?,?)").bind(needId,user.userId,title,listing.category,listing.area,title,Number(callOptIn),now,now));
   }
  }
  if(typeof data.callOptIn==="boolean"&&needId&&data.needId&&data.needId!=="new")statements.push(db.prepare("UPDATE needs SET call_opt_in=?,area=CASE WHEN area='' THEN ? ELSE area END,updated_at=? WHERE id=? AND user_id=? AND status='open'").bind(Number(callOptIn),listing.area,now,needId,user.userId));
  const existing=await db.prepare("SELECT id,need_id FROM requests WHERE listing_id=? AND requester_id=?").bind(listing.id,user.userId).first<Listing>();
  if(existing && existing.need_id && existing.need_id!==needId){
   const previous=await db.prepare("SELECT status FROM needs WHERE id=?").bind(existing.need_id).first<Listing>();
   if(previous?.status==="reserved")return json({error:"Release the existing reservation before changing this request."},409);
  }
  statements.push(db.prepare("INSERT INTO requests(id,listing_id,requester_id,need_id,name,message,created_at,expires_at,withdrawn) SELECT ?,?,?,?,?,?,?,?,0 WHERE EXISTS(SELECT 1 FROM listings l WHERE l.id=? AND l.status='available' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=l.owner_id AND b.blocked_id=?) OR (b.blocker_id=? AND b.blocked_id=l.owner_id))) AND (?::text IS NULL OR EXISTS(SELECT 1 FROM needs WHERE id=? AND user_id=? AND status='open')) ON CONFLICT(listing_id,requester_id) DO UPDATE SET need_id=excluded.need_id,name=excluded.name,message=excluded.message,created_at=excluded.created_at,expires_at=excluded.expires_at,withdrawn=0")
   .bind(crypto.randomUUID(),listing.id,user.userId,needId,name,message,now,now+48*3600000,listing.id,user.userId,user.userId,needId,needId,user.userId));
  const results=await db.batch(statements);
  if(!results[results.length-1].meta.changes)return json({error:"The listing or your need has changed. Refresh before trying again."},409);
  if(needId)await createMatches(db,{needId});
  return json({ok:true,needId});
 }
 if(parts[0]==="requests" && parts[1] && request.method==="PATCH") {
  const req=await db.prepare("SELECT * FROM requests WHERE id=? AND requester_id=?").bind(parts[1],user.userId).first<Listing>();
  if(!req)return json({error:"Only the requester can withdraw this request."},403);
  if(payload!.action!=="withdraw")return json({error:"Choose a supported request action."},400);
  const now=Date.now();
  await db.batch([
   db.prepare("UPDATE needs SET status='open',reserved_listing_id=NULL,updated_at=? WHERE id=? AND user_id=? AND status='reserved' AND reserved_listing_id=?").bind(now,req.need_id,user.userId,req.listing_id),
   db.prepare("UPDATE listings SET status='available',recipient_id=NULL,recipient_need_id=NULL,handoff_notes=NULL,updated_at=? WHERE id=? AND status='reserved' AND recipient_id=? AND (recipient_need_id=? OR (?::text IS NULL AND recipient_need_id IS NULL))").bind(now,req.listing_id,user.userId,req.need_id,req.need_id),
   db.prepare("UPDATE requests SET withdrawn=1 WHERE id=? AND requester_id=?").bind(req.id,user.userId)
  ]);
  return json({ok:true});
 }
 if(parts[0]==="needs" && parts[1] && request.method==="PATCH") {
  const need=await db.prepare("SELECT * FROM needs WHERE id=? AND user_id=?").bind(parts[1],user.userId).first<Listing>();
  if(!need)return json({error:"Only the person who created this need can update it."},403);
  const action=payload!.action,now=Date.now();
  if(action==="phone-introductions"){
   if(typeof payload!.enabled!=="boolean")return json({error:"Choose whether to allow phone matching."},400);
   if(payload!.enabled && (need.status!=="open"||!(await canUsePhone(db,user.userId,"recipient"))))return json({error:"Open this need and verify your phone with recipient calls enabled first."},400);
   const area=text(payload!.area||need.area,60),description=text(payload!.description||need.description||need.title,1500);
   if(payload!.enabled && (!area||!description))return json({error:"Add your neighborhood and a few matching details."},400);
   await db.batch([db.prepare("UPDATE needs SET call_opt_in=?,area=?,description=?,updated_at=? WHERE id=? AND user_id=?").bind(Number(payload!.enabled),area||need.area,description||need.description,now,need.id,user.userId),db.prepare("UPDATE listings SET call_opt_in=?,updated_at=? WHERE id=? AND owner_id=? AND kind='request'").bind(Number(payload!.enabled),now,need.source_listing_id,user.userId)]);
   return json({ok:true});
  }
  if(action==="fulfilled"||action==="cancelled"){
   await db.batch([
    db.prepare("UPDATE listings SET status='available',recipient_id=NULL,recipient_need_id=NULL,handoff_notes=NULL,updated_at=? WHERE recipient_need_id=? AND recipient_id=? AND status='reserved'").bind(now,need.id,user.userId),
    db.prepare("UPDATE needs SET status=?,reserved_listing_id=NULL,updated_at=? WHERE id=? AND user_id=?").bind(action,now,need.id,user.userId)
   ]);
  }else if(action==="reopen"){
   if(need.status==="reserved")return json({error:"Withdraw the accepted request to release its reservation first."},409);
   await db.batch([
    db.prepare("UPDATE requests SET withdrawn=1 WHERE need_id=? AND requester_id=?").bind(need.id,user.userId),
    db.prepare("UPDATE needs SET status='open',reserved_listing_id=NULL,updated_at=? WHERE id=? AND user_id=?").bind(now,need.id,user.userId)
   ]);
  }else return json({error:"Choose a supported need action."},400);
  if(action==="reopen")await createMatches(db,{needId:need.id});
  return json({ok:true});
 }
 if(parts[0]==="listings" && parts[1] && request.method==="PATCH") {
  const data=payload!;
  const item=await db.prepare("SELECT * FROM listings WHERE id=? AND owner_id=?").bind(parts[1],user.userId).first<Listing>();
  if(!item)return json({error:"Only the person who posted this listing can change its status."},403);
  if(data.action==="phone-introductions"){
   if(typeof data.enabled!=="boolean")return json({error:"Choose whether to allow phone introductions."},400);
   if(data.enabled && !(await canUsePhone(db,user.userId,item.kind==="request"?"recipient":"giver")))return json({error:"Verify your phone and enable the matching call preference in Phone settings first."},400);
   await db.batch([db.prepare("UPDATE listings SET call_opt_in=?,updated_at=? WHERE id=? AND owner_id=?").bind(Number(data.enabled),Date.now(),item.id,user.userId),db.prepare("UPDATE needs SET call_opt_in=?,updated_at=? WHERE source_listing_id=? AND user_id=?").bind(Number(data.enabled),Date.now(),item.id,user.userId)]);
   return json({ok:true});
  }
  if(data.action==="handoff"){
   const notes=text(data.notes,800,1);if(!notes)return json({error:"Add the pickup time and place before saving."},400);
   const result=await db.prepare("UPDATE listings SET handoff_notes=?,updated_at=? WHERE id=? AND owner_id=? AND status='reserved'").bind(notes,Date.now(),item.id,user.userId).run();
   if(!result.meta.changes)return json({error:"A pickup plan can only be saved for a reserved item."},409);
   return json({ok:true});
  }

  if(data.status==="reserved"){
   const candidate=await db.prepare("SELECT r.*,n.status AS need_status FROM requests r LEFT JOIN needs n ON n.id=r.need_id WHERE r.id=? AND r.listing_id=?").bind(data.requestId||"",item.id).first<Listing>();
   if(!candidate)return json({error:"Choose an active request before reserving the item."},400);
   if(await areBlocked(db,user.userId,candidate.requester_id))return json({error:"This user is blocked. The request cannot be approved."},409);
   if(candidate.withdrawn || candidate.expires_at<Date.now() || (candidate.need_id && candidate.need_status!=="open"))return json({error:"This request is withdrawn, expired, or the neighbor has already covered this need. It can no longer be approved."},409);
   const now=Date.now();
   const statements:Statement[]=[];
   // Postgres runs requests side by side. Locking the need first makes two givers approving for the same
   // need wait for each other: the second one then sees the need already reserved and changes nothing.
   if(candidate.need_id)statements.push(db.prepare("SELECT id FROM needs WHERE id=? FOR UPDATE").bind(candidate.need_id));
   const reservation=statements.length;
   statements.push(
    db.prepare("UPDATE listings SET status='reserved',recipient_id=?,recipient_need_id=?,updated_at=? WHERE id=? AND owner_id=? AND status='available' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=listings.owner_id AND b.blocked_id=?) OR (b.blocker_id=? AND b.blocked_id=listings.owner_id)) AND NOT EXISTS(SELECT 1 FROM call_jobs j WHERE (j.listing_id=listings.id OR j.need_id=?) AND j.status IN ('starting','calling','ringing') AND j.hold_until>?) AND EXISTS(SELECT 1 FROM requests r WHERE r.id=? AND r.listing_id=? AND r.requester_id=? AND r.need_id IS NOT DISTINCT FROM ? AND r.withdrawn=0 AND r.expires_at>=? AND (r.need_id IS NULL OR EXISTS(SELECT 1 FROM needs n WHERE n.id=r.need_id AND n.user_id=r.requester_id AND n.status='open')))")
     .bind(candidate.requester_id,candidate.need_id,now,item.id,user.userId,candidate.requester_id,candidate.requester_id,candidate.need_id,now,candidate.id,item.id,candidate.requester_id,candidate.need_id,now)
   );
   if(candidate.need_id)statements.push(db.prepare("UPDATE needs SET status='reserved',reserved_listing_id=?,updated_at=? WHERE id=? AND user_id=? AND status='open' AND NOT EXISTS(SELECT 1 FROM call_jobs j WHERE j.need_id=needs.id AND j.status IN ('starting','calling','ringing') AND j.hold_until>?) AND EXISTS(SELECT 1 FROM listings WHERE id=? AND status='reserved' AND recipient_id=? AND recipient_need_id=?)").bind(item.id,now,candidate.need_id,candidate.requester_id,now,item.id,candidate.requester_id,candidate.need_id));
   const results=await db.batch(statements);
   if(!results[reservation].meta.changes)return json({error:"The listing or the recipient's need has already changed. This request cannot be approved."},409);
  }else if(data.status==="available"){
   const results=await db.batch([
    db.prepare("UPDATE needs SET status='open',reserved_listing_id=NULL,updated_at=? WHERE id=? AND status='reserved' AND reserved_listing_id=? AND EXISTS(SELECT 1 FROM listings WHERE id=? AND owner_id=? AND status='reserved')").bind(Date.now(),item.recipient_need_id,item.id,item.id,user.userId),
    db.prepare("UPDATE listings SET status='available',recipient_id=NULL,recipient_need_id=NULL,handoff_notes=NULL,updated_at=? WHERE id=? AND owner_id=? AND status='reserved'").bind(Date.now(),item.id,user.userId)
   ]);
   if(!results[1].meta.changes)return json({error:"Only a reserved listing can be made available again."},409);
   await createMatches(db,{listingId:item.id});
  }else if(data.status==="given"){
   const results=await db.batch([
    db.prepare("UPDATE listings SET status='given',updated_at=? WHERE id=? AND owner_id=? AND status IN ('available','reserved')").bind(Date.now(),item.id,user.userId),
    db.prepare("UPDATE needs SET status='fulfilled',updated_at=? WHERE id=? AND status='reserved' AND reserved_listing_id=? AND EXISTS(SELECT 1 FROM listings WHERE id=? AND owner_id=? AND status='given')").bind(Date.now(),item.recipient_need_id,item.id,item.id,user.userId)
   ]);
   if(!results[0].meta.changes)return json({error:"This listing has already been completed."},409);
   if(item.kind==="request")await db.prepare("UPDATE needs SET status='fulfilled',updated_at=? WHERE source_listing_id=? AND user_id=?").bind(Date.now(),item.id,user.userId).run();
  }else return json({error:"Choose a supported listing status."},400);
  return json({ok:true});
 }
 if(parts[0]==="pledges" && request.method==="POST"){
  const data=payload!;const amount=Math.round(Number(data.amount)*100);
  if(!["groceries","school"].includes(data.target)||!Number.isFinite(amount)||amount<100||amount>1000000)return json({error:"Choose a need and an amount from $1 to $10,000."},400);
  await db.prepare("INSERT INTO pledges(id,user_id,target,amount_cents,created_at) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(),user.userId,data.target,amount,Date.now()).run();
  return json({ok:true,noPaymentCollected:true},201);
 }
 return json({error:"Not found."},404);
}
// The call queue used to be advanced by the Worker after each response; it now runs with after().
function dispatchCalls(){
 if(databaseMode()==="unavailable")return;
 void afterResponse(()=>new VoiceService(getDb(),env).dispatch());
}
async function route(request:Request){try{const payload = ["POST","PATCH"].includes(request.method) ? await body(request) : undefined;const response=await handle(request,payload);if(response.ok&&request.method!=="GET"&&request.method!=="HEAD")dispatchCalls();return response}catch(error){const message=error instanceof Error?error.message:"";if(message==="TOO_LARGE")return json({error:"Those photos are too large. Try fewer or smaller photos."},413);if(message==="BAD_JSON")return json({error:"We could not read that request. Please try again."},400);console.error("Ayllo API failure",error instanceof Error?error.name:"unknown",String((error as {code?:unknown}|null)?.code||""));return json({error:"We could not save that change. Your item has not been confirmed. Please try again."},500)}}
export {route as GET,route as POST,route as PATCH};
