import { areBlocked, currentMatches, createMatches } from "./service.ts";
import { aiReady, suggestAttributes, draftRequest, guideRequest } from "./enrichment.ts";
import type { Db } from "../platform/db.ts";
import { validAttributes } from "./matching.ts";
import { prohibitedItem, prohibitedMessage } from "./prohibited.ts";

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const clean=(value:any,max:number)=>typeof value==="string"&&value.trim().length<=max?value.trim():null;
// The environment is passed through to the AI layer untouched; that layer owns its shape.
type MatchingEnvironment=Parameters<typeof aiReady>[0];
export async function communityApi(request:Request,parts:string[],userId:string,db:Db,env:MatchingEnvironment,data:any){
  const method=request.method;
  if(parts[0]==="matches"){
    if(method==="GET"&&parts.length===1){const matches=await currentMatches(db,userId);return json({matches,unread:matches.filter(m=>!m.read).length,delivery:"in-app",aiSuggestionsAvailable:aiReady(env)})}
    if(method==="POST"&&parts.length===1&&data.action==="refresh"){
      const needs=await db.prepare("SELECT id FROM needs WHERE user_id=? AND status='open'").bind(userId).all<{id:string}>();
      for(const need of needs.results)await createMatches(db,{needId:need.id});
      return json({ok:true});
    }
    if(method==="PATCH"&&parts.length===2){
      if(!["read","dismiss"].includes(data.action))return json({error:"Choose a supported alert action."},400);
      const field=data.action==="read"?"read_at":"dismissed_at";
      const result=await db.prepare(`UPDATE need_matches SET ${field}=? WHERE id=? AND recipient_id=?`).bind(Date.now(),parts[1],userId).run();
      return result.meta.changes?json({ok:true}):json({error:"This alert is not yours."},404);
    }
  }
  if(parts[0]==="needs"&&parts[1]&&method==="PATCH"&&data.action==="details"){
    const area=clean(data.area,60),description=clean(data.description,1500),attributes=validAttributes(data.attributes);
    if(!area||!description||!attributes)return json({error:"Add a neighborhood and description, and check the matching details."},400);
    const result=await db.prepare("UPDATE needs SET area=?,description=?,attributes=?,updated_at=? WHERE id=? AND user_id=? AND status='open'").bind(area,description,JSON.stringify(attributes),Date.now(),parts[1],userId).run();
    if(!result.meta.changes)return json({error:"Only your open need can be edited."},409);
    await createMatches(db,{needId:parts[1]});return json({ok:true});
  }
  if(parts[0]==="enrichment"&&method==="POST"){
    if(data.action==="request-conversation"){
      // Prohibited items are refused first, even when the AI is off, so set questions refuse them too.
      if(typeof data.answer==="string"&&prohibitedItem(data.answer)&&data.fields&&typeof data.fields==="object"){
        const kept=Object.fromEntries(["item","details","area","pickup","name"].map(k=>[k,typeof data.fields[k]==="string"?data.fields[k].trim().slice(0,1000):""]));
        if(prohibitedItem(kept.item))kept.item='',kept.details='';
        return json({available:true,refused:true,turn:{question:prohibitedMessage,ready:false,fields:kept},message:"This item can't be requested on Ayllo."});
      }
      if(!aiReady(env))return json({available:false,turn:null,message:"Live AI is off. Use the guided demo or type your request."});
      const answer=clean(data.answer||"",1000),question=clean(data.question||"",350),fields=data.fields;
      if(answer===null||question===null||data.consent!==true||!Number.isInteger(data.turn)||data.turn<0||data.turn>7||!fields)return json({error:"Choose a supported conversation turn and agree to send your answers for AI help."},400);
      const limits:Record<string,number>={item:90,details:1000,area:60,pickup:240,name:50};
      const history=data.history===undefined?[]:data.history;
      if(!Array.isArray(history)||history.length>14||history.some((h:any)=>!h||clean(h.q,350)===null||clean(h.a,1000)===null))return json({error:"The conversation history could not be read. Please start again."},400);
      for(const [key,max]of Object.entries(limits))if(clean(fields[key],max)===null)return json({error:"Some request details are too long. Please shorten them."},400);
      // Prohibited items are refused here, before the AI and before the daily allowance.
      if(prohibitedItem(answer)){
        const kept=Object.fromEntries(Object.keys(limits).map(k=>[k,fields[k].trim()]));
        if(prohibitedItem(kept.item))kept.item='',kept.details='';
        return json({available:true,refused:true,turn:{question:prohibitedMessage,ready:false,fields:kept},message:"This item can't be requested on Ayllo."});
      }
      const configuredLimit=Number(env.AYLLO_CONVERSATION_DAILY_LIMIT);
      const dailyLimit=Number.isInteger(configuredLimit)&&configuredLimit>=1&&configuredLimit<=100?configuredLimit:30;
      // Conversations have their own capped allowance, independent of photo tagging.
      const day=Math.floor(Date.now()/86400000),id="conversation:"+userId+":"+day;
      const quota=await db.prepare("INSERT INTO ai_usage(id,user_id,day,count) VALUES(?,?,?,1) ON CONFLICT(id) DO UPDATE SET count=ai_usage.count+1 WHERE ai_usage.count<?").bind(id,userId,day,dailyLimit).run();
      if(!quota.meta.changes)return json({error:"You’ve used today’s "+dailyLimit+" AI conversation replies. This allowance resets at 00:00 UTC. Your messages are still here; review and edit your request or choose guided questions."},429);
      const turn=await guideRequest(env,{answer,question,fields:Object.fromEntries(Object.keys(limits).map(k=>[k,fields[k].trim()])) as any,turn:data.turn,history:history.map((h:any)=>({q:h.q.trim(),a:h.a.trim()}))});
      return json({available:true,turn,message:turn?"Review what Ayllo understood before publishing.":"AI could not respond. Your answer is still here; try again, use the guided demo or switch to typing."});
    }
    if(data.action==="request-draft"){
      if(!aiReady(env))return json({available:false,draft:null,message:"AI writing is not connected yet. Your own description is ready to edit and publish."});
      const notes=clean(data.notes,1500);
      if(!notes||notes.length<5||data.consent!==true)return json({error:"Describe what you need and agree to send your text for an AI draft."},400);
      if(prohibitedItem(notes))return json({error:prohibitedMessage},400);
      const day=Math.floor(Date.now()/86400000),id=userId+":"+day;
      const quota=await db.prepare("INSERT INTO ai_usage(id,user_id,day,count) VALUES(?,?,?,1) ON CONFLICT(id) DO UPDATE SET count=ai_usage.count+1 WHERE ai_usage.count<10").bind(id,userId,day).run();
      if(!quota.meta.changes)return json({error:"AI draft limit reached for today. You can still publish your own description."},429);
      const draft=await draftRequest(env,notes);
      return json({available:true,draft,message:draft?"AI draft ready. Check the wording and details before publishing.":"AI writing is unavailable right now. Your original text is unchanged; you can edit and publish it yourself."});
    }
    if(!aiReady(env))return json({available:false,attributes:null,message:"AI suggestions are not connected. You can enter matching details yourself; text matching still works."});
    const title=clean(data.title,90),description=clean(data.description,1500);
    if(!title||!description||data.consent!==true)return json({error:"Add a title and description and agree to send them and your cover photo for AI suggestions."},400);
    if(data.photo&& (typeof data.photo!=="string"||data.photo.length>1_300_000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data.photo)))return json({error:"Choose a supported cover photo."},400);
    // Claim a daily slot before the external request; failures count toward the cap.
    const day=Math.floor(Date.now()/86400000),id=userId+":"+day;
    const result=await db.prepare("INSERT INTO ai_usage(id,user_id,day,count) VALUES(?,?,?,1) ON CONFLICT(id) DO UPDATE SET count=ai_usage.count+1 WHERE ai_usage.count<10").bind(id,userId,day).run();
    if(!result.meta.changes)return json({error:"AI suggestion limit reached for today. You can enter details yourself."},429);
    const attributes=await suggestAttributes(env,title,description,data.photo);
    return json({available:true,attributes,message:attributes?"Suggestions only. Check each detail before publishing.":"AI suggestions could not load. Enter the details yourself; text matching still works."});
  }
  if(parts[0]==="safety"){
    if(method==="GET"){
      const blocks=await db.prepare("SELECT id,label,created_at FROM user_blocks WHERE blocker_id=? ORDER BY created_at DESC").bind(userId).all();
      return json({blocks:blocks.results});
    }
    if(method==="PATCH"&&parts[1]){
      const result=await db.prepare("DELETE FROM user_blocks WHERE id=? AND blocker_id=?").bind(parts[1],userId).run();
      return result.meta.changes?json({ok:true}):json({error:"Block not found."},404);
    }
    if(method==="POST"){
      if(!["listing","request"].includes(data.targetType)||typeof data.targetId!=="string"||data.targetId.length>100)return json({error:"Choose a listing or request."},400);
      let target:any;
      if(data.targetType==="listing")target=await db.prepare("SELECT owner_id AS user_id,name AS label FROM listings WHERE id=? AND (status='available' OR owner_id=?)").bind(data.targetId,userId).first();
      else target=await db.prepare("SELECT CASE WHEN r.requester_id=? THEN l.owner_id ELSE r.requester_id END AS user_id,CASE WHEN r.requester_id=? THEN l.name ELSE r.name END AS label FROM requests r JOIN listings l ON l.id=r.listing_id WHERE r.id=? AND (r.requester_id=? OR l.owner_id=?)").bind(userId,userId,data.targetId,userId,userId).first();
      if(!target)return json({error:"This listing or request is not available to you."},404);
      if(data.action==="report"){
        const reason=clean(data.reason,40),details=clean(data.details||"",600);
        if(!reason||!["unsafe_item","misleading","harassment","spam","other"].includes(reason)||details===null)return json({error:"Choose a report reason and keep details under 600 characters."},400);
        const recent=await db.prepare("SELECT count(*) AS count FROM reports WHERE reporter_id=? AND created_at>?").bind(userId,Date.now()-86400000).first<any>();
        if(recent.count>=10)return json({error:"Report limit reached for today."},429);
        await db.prepare("INSERT INTO reports(id,reporter_id,target_type,target_id,reason,details,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING").bind(crypto.randomUUID(),userId,data.targetType,data.targetId,reason,details,Date.now()).run();
        return json({ok:true,message:"Report saved for the project team. This prototype has no staffed moderation service. Blocking is available separately."});
      }
      if(data.action!=="block"||target.user_id===userId)return json({error:"Choose another user to block."},400);
      const now=Date.now(),other=target.user_id;
      await db.batch([
        db.prepare("INSERT INTO user_blocks(id,blocker_id,blocked_id,label,created_at) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING").bind(crypto.randomUUID(),userId,other,target.label,now),
        db.prepare("UPDATE needs SET status='open',reserved_listing_id=NULL,updated_at=? WHERE status='reserved' AND reserved_listing_id IN (SELECT id FROM listings WHERE status='reserved' AND ((owner_id=? AND recipient_id=?) OR (owner_id=? AND recipient_id=?)))").bind(now,userId,other,other,userId),
        db.prepare("UPDATE listings SET status='available',recipient_id=NULL,recipient_need_id=NULL,handoff_notes=NULL,updated_at=? WHERE status='reserved' AND ((owner_id=? AND recipient_id=?) OR (owner_id=? AND recipient_id=?))").bind(now,userId,other,other,userId),
        db.prepare("UPDATE requests SET withdrawn=1 WHERE (requester_id=? AND listing_id IN (SELECT id FROM listings WHERE owner_id=?)) OR (requester_id=? AND listing_id IN (SELECT id FROM listings WHERE owner_id=?))").bind(userId,other,other,userId)
      ]);
      return json({ok:true});
    }
  }
  return json({error:"Not found."},404);
}
