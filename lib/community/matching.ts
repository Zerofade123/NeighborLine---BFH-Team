// These are relevance scores, not probabilities. Phones never affect relevance.
export type Attributes = {objectType:string;size:string;color:string;material:string;condition:string};
export type MatchRecord = Record<string, any>;
export const normalize = (value:string) => value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N} ]/gu," ").replace(/\s+/g," ").trim();
const groups:Record<string,string[]> = {
  chair:["chair","chairs","seat","seats"], sofa:["sofa","sofas","couch","couches","loveseat"],
  desk:["desk","desks"], table:["table","tables"], bed:["bed","beds","bedframe","mattress"],
  shelf:["shelf","shelves","bookcase","bookshelf"], dresser:["dresser","drawers"],
  lamp:["lamp","lamps"], rug:["rug","rugs","carpet"], mirror:["mirror","mirrors"],
  cabinet:["cabinet","cupboard"], cookware:["cookware","pan","pans","pot","pots"],
  dishes:["dishes","plates","bowls"], vacuum:["vacuum","hoover"], fan:["fan","fans"]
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
  const type=Object.entries(groups).find(([,aliases])=>aliases.some(x=>words.has(x)))?.[0]||"";
  return {objectType:type,size:words.has("small")||words.has("compact")?"small":words.has("large")||words.has("oversized")?"large":"",color:"",material:"",condition:""};
}
export function relevance(item:MatchRecord,need:MatchRecord){
  if(item.kind!=="offer"||item.status!=="available"||need.status!=="open"||item.category!=="furniture"||need.category!=="furniture"||item.owner_id===need.user_id)return null;
  if(!normalize(item.area||"")||normalize(item.area)!==normalize(need.area||""))return null;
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
  const reasons=[sameType?"Matching "+wanted.objectType:"Shared item details", "same neighborhood"];
  for(const key of ["size","color","material","condition"] as const){
    if(wanted[key]&&offered[key]===wanted[key]){score+=3;reasons.push("matching "+key+": "+wanted[key])}
  }
  if(item.condition&&item.condition!=="Not applicable")reasons.push("giver describes condition as "+item.condition.toLowerCase());
  return {score:Math.min(score,97),label:score>=75?"Strong match":"Possible match",reason:reasons.join(" · ")};
}
