import { relevance, type MatchRecord } from "./matching.ts";
import type { Db } from "../platform/db.ts";

export const blockedSql = "NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=l.owner_id AND b.blocked_id=n.user_id) OR (b.blocker_id=n.user_id AND b.blocked_id=l.owner_id))";
export async function areBlocked(db:Db,a:string,b:string){
  return !!(await db.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1").bind(a,b,b,a).first());
}
// Called by the mutation that creates/reopens a need or publishes/releases an item.
// Persisting here means the match does not require the recipient's browser to be open.
export async function createMatches(db:Db,target:{listingId?:string;needId?:string}){
  if(!target.listingId&&!target.needId)return;
  const filter=target.listingId?"l.id=?":"n.id=?";
  const rows=await db.prepare(`SELECT l.*,n.id AS need_id,n.user_id AS need_user_id,n.title AS need_title,n.description AS need_description,n.area AS need_area,n.category AS need_category,n.status AS need_status,n.attributes AS need_attributes,COALESCE(p.radius_miles,0) AS need_radius FROM listings l CROSS JOIN needs n LEFT JOIN profiles p ON p.user_id=n.user_id WHERE ${filter} AND l.kind='offer' AND l.status='available' AND n.status='open' AND l.owner_id<>n.user_id AND ${blockedSql}`).bind(target.listingId||target.needId||"").all<MatchRecord>();
  const writes=[];
  for(const row of rows.results){
    const match=relevance(row,{id:row.need_id,user_id:row.need_user_id,title:row.need_title,description:row.need_description,area:row.need_area,radius:row.need_radius,category:row.need_category,status:row.need_status,attributes:row.need_attributes});
    if(!match)continue;
    const now=Date.now();
    writes.push(db.prepare("INSERT INTO need_matches(id,listing_id,need_id,recipient_id,score,reason,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(listing_id,need_id) DO UPDATE SET score=excluded.score,reason=excluded.reason,updated_at=excluded.updated_at").bind(crypto.randomUUID(),row.id,row.need_id,row.need_user_id,match.score,match.reason,now,now));
  }
  for(let i=0;i<writes.length;i+=50)await db.batch(writes.slice(i,i+50));
}
export async function currentMatches(db:Db,userId:string){
  const rows=await db.prepare(`SELECT m.*,n.title AS need_title,n.description AS need_description,n.area AS need_area,n.attributes AS need_attributes,n.user_id AS need_user_id,n.category AS need_category,n.status AS need_status,COALESCE(p.radius_miles,0) AS need_radius,l.owner_id,l.attributes,l.title,l.description,l.category,l.kind,l.condition,l.area,l.pickup,l.photos,l.status,l.created_at AS listing_created_at,l.name FROM need_matches m JOIN listings l ON l.id=m.listing_id JOIN needs n ON n.id=m.need_id LEFT JOIN profiles p ON p.user_id=n.user_id WHERE m.recipient_id=? AND n.user_id=? AND n.status='open' AND l.status='available' AND l.kind='offer' AND m.dismissed_at IS NULL AND ${blockedSql} AND NOT EXISTS(SELECT 1 FROM call_jobs j WHERE j.listing_id=l.id AND j.status IN ('starting','calling','ringing') AND j.hold_until>?) ORDER BY m.score DESC,m.created_at DESC LIMIT 100`).bind(userId,userId,Date.now()).all<MatchRecord>();
  return rows.results.filter(r=>relevance(r,{title:r.need_title,description:r.need_description,area:r.need_area,radius:r.need_radius,attributes:r.need_attributes,user_id:r.need_user_id,category:r.need_category,status:r.need_status})).map(r=>({id:r.id,needId:r.need_id,needTitle:r.need_title,score:r.score,label:r.score>=75?"Strong match":"Possible match",reason:r.reason,read:!!r.read_at,createdAt:r.created_at,item:{id:r.listing_id,title:r.title,description:r.description,category:r.category,kind:r.kind,condition:r.condition,area:r.area,pickup:r.pickup,photos:JSON.parse(r.photos),status:r.status,createdAt:r.listing_created_at,name:r.name,mine:false}}));
}
