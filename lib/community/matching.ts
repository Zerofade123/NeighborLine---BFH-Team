// These are relevance scores, not probabilities. Phones never affect relevance.
import { cunyCampuses, milesBetween, placeKey } from "./places.ts";
export type Attributes = {objectType:string;size:string;color:string;material:string;condition:string};
export type MatchRecord = Record<string, any>;
export const normalize = (value:string) => value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N} ]/gu," ").replace(/\s+/g," ").trim();
const groups:Record<string,string[]> = {
  chair:["chair","chairs","seat","seats"], sofa:["sofa","sofas","couch","couches","loveseat"],
  desk:["desk","desks"], table:["table","tables"], bed:["bed","beds","bedframe","mattress"],
  shelf:["shelf","shelves","bookcase","bookshelf"], dresser:["dresser","drawers"],
  lamp:["lamp","lamps"], rug:["rug","rugs","carpet"], mirror:["mirror","mirrors"],
  cabinet:["cabinet","cupboard"], cookware:["cookware","pan","pans","pot","pots"],
  dishes:["dishes","plates","bowls"], vacuum:["vacuum","hoover"], fan:["fan","fans"],
  phone:["phone","phones","smartphone","smartphones","iphone","cellphone"], laptop:["laptop","laptops","macbook","chromebook"],
  tablet:["tablet","tablets","ipad"], tv:["tv","tvs","television"], monitor:["monitor","monitors"],
  bike:["bike","bikes","bicycle","bicycles"], stroller:["stroller","strollers","pram"], crib:["crib","cribs","bassinet"],
  coat:["coat","coats","jacket","jackets"], shoes:["shoes","sneakers","boots"], backpack:["backpack","backpacks","schoolbag"],
  microwave:["microwave","microwaves"], book:["book","books","textbook","textbooks"],
  food:["food","foods","groceries","grocery","pantry","rice","pasta","cereal","canned","snacks","beans","noodles","meals","oatmeal"],
  calculator:["calculator","calculators"]
};
export const objectTypes = Object.keys(groups);
export function validAttributes(value:any):Attributes|null {
  if(!value || typeof value!=="object" || Array.isArray(value))return null;
  const result:any={};
  for(const key of ["objectType","size","color","material","condition"]){
    if(typeof value[key]!=="string" || value[key].length>40 || !/^[\p{L}\p{N} -]*$/u.test(value[key]))return null;
    result[key]=normalize(value[key]);
  }
  if(result.objectType && !objectTypes.includes(result.objectType))return null;
  return result;
}
function attributes(row:MatchRecord):Attributes|null {
  try{return validAttributes(typeof row.attributes==="string"?JSON.parse(row.attributes):row.attributes)}catch{return null}
}
function inferred(row:MatchRecord){
  const words=new Set(normalize(row.title+" "+row.description).split(" "));
  const typeIn=(text:string)=>{const tokens=new Set(normalize(text).split(" "));return Object.entries(groups).find(([,aliases])=>aliases.some(alias=>tokens.has(alias)))?.[0]||"";};
  // Identify the item named in the title before reading incidental details such
  // as "call my phone" or "use it beside my desk" in the description.
  const type=typeIn(String(row.title||""))||typeIn(String(row.description||""));
  return {objectType:type,size:words.has("small")||words.has("compact")?"small":words.has("large")||words.has("oversized")?"large":"",color:"",material:"",condition:""};
}
export function relevance(item:MatchRecord,need:MatchRecord){
  if(item.kind!=="offer"||item.status!=="available"||need.status!=="open"||item.owner_id===need.user_id)return null;
  // Same neighborhood always counts. Otherwise the requester's travel radius decides, for neighborhoods Ayllo can place.
  if(!normalize(item.area||"")||!normalize(need.area||""))return null;
  const sameArea=normalize(item.area)===normalize(need.area),miles=sameArea?0:milesBetween(item.area,need.area),radius=Number(need.radius)||0;
  if(miles===null||(miles>=0.05&&miles>radius))return null;
  const where=miles<0.05?(cunyCampuses.includes(placeKey(need.area))?"same campus":"same neighborhood"):"about "+Math.max(1,Math.round(miles))+" mi away, within "+radius+" mi";
  const offered={...inferred(item)},wanted={...inferred(need)};
  for(const [record,target] of [[item,offered],[need,wanted]] as const){const details=attributes(record);if(details)for(const key of Object.keys(details) as (keyof Attributes)[])if(details[key])target[key]=details[key]}
  // Never alert for a different known object, or a stated size conflict.
  if(offered.objectType&&wanted.objectType&&offered.objectType!==wanted.objectType)return null;
  if(offered.size&&wanted.size&&offered.size!==wanted.size)return null;
  const stop=new Set(["the","and","for","with","need","one","looking","good","free","item","some","please","wanted"]);
  const tokens=(s:string)=>normalize(s).split(" ").filter(t=>t.length>2&&!stop.has(t));
  const common=[...new Set(tokens(need.title+" "+need.description))].filter(t=>tokens(item.title+" "+item.description).includes(t));
  const sameType=!!wanted.objectType&&wanted.objectType===offered.objectType;
  if(!sameType&&!common.length)return null;
  let score=50+(sameType?25:0)+Math.min(10,common.length*2);
  const reasons=[sameType?"Matching "+wanted.objectType:"Shared item details", where];
  for(const key of ["size","color","material","condition"] as const){
    if(wanted[key]&&offered[key]===wanted[key]){score+=3;reasons.push("matching "+key+": "+wanted[key])}
  }
  if(item.condition&&item.condition!=="Not applicable")reasons.push("giver describes condition as "+item.condition.toLowerCase());
  return {score:Math.min(score,97),label:score>=75?"Strong match":"Possible match",reason:reasons.join(" · ")};
}
