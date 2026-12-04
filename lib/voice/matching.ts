
export type MatchItem={id:string;owner_id:string;kind:string;title:string;description:string;category:string;area:string;status:string;call_opt_in:number;created_at:number};
export type MatchNeed={id:string;user_id:string;title:string;description:string;category:string;area:string;status:string;call_opt_in:number;created_at:number};
const stop=new Set(["the","a","an","one","some","for","my","our","i","need","needed","looking","want","wanted","please","and","with","to","of","in","item","free","good","give","away"]);
const norm=(s:string)=>s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N} ]/gu," ").replace(/\s+/g," ").trim();
function tokens(s:string){return new Set(norm(s).split(" ").filter(t=>t.length>2&&!stop.has(t)))}
function objectType(s:string){
 const title=norm(s);
 if(/\b(chair|chairs|seat|seats)\b/.test(title))return "chair";
 if(/\b(sofa|sofas|couch|couches|loveseat)\b/.test(title))return "sofa";
 if(/\b(desk|desks)\b/.test(title))return "desk";
 if(/\b(table|tables)\b/.test(title))return "table";
 if(/\b(bed|beds|mattress)\b/.test(title))return "bed";
 if(/\b(coat|coats|jacket|jackets)\b/.test(title))return "coat";
 if(/\b(backpack|backpacks|schoolbag)\b/.test(title))return "backpack";
 return "";
}
export function scoreMatch(item:MatchItem,need:MatchNeed):{score:number;reason:string}|null {
 if(item.kind!=="offer"||item.status!=="available"||need.status!=="open"||!item.call_opt_in||!need.call_opt_in||item.owner_id===need.user_id||item.category!==need.category)return null;
 if(!norm(item.area)||norm(item.area)!==norm(need.area))return null;
 const type=objectType(need.title);
 if(type && objectType(item.title)!==type)return null;
 const wanted=tokens(need.title+" "+need.description),offered=tokens(item.title+" "+item.description);
 const common=[...wanted].filter(t=>offered.has(t));
 if(!type&&wanted.size>0&&common.length===0)return null;
 if(/\b(small|compact)\b/.test(norm(need.title+" "+need.description))&&/\b(large|oversized)\b/.test(norm(item.title+" "+item.description)))return null;
 const score=50+(type?25:0)+Math.min(25,common.length*5);
 return {score,reason:"Same neighborhood and category"+(type?"; matching "+type:"")+(common.length?"; shared details: "+common.slice(0,4).join(", "):"")};
}
export function rankedMatches(items:MatchItem[],needs:MatchNeed[]){
 return items.flatMap(item=>needs.flatMap(need=>{const m=scoreMatch(item,need);return m?[{item,need,...m}]:[]})).sort((a,b)=>b.score-a.score||a.need.created_at-b.need.created_at||a.item.created_at-b.item.created_at);
}
