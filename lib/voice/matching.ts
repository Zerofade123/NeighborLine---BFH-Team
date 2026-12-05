import { normalize, relevance } from "../community/matching.ts";

export type MatchItem={id:string;owner_id:string;kind:string;title:string;description:string;category:string;area:string;status:string;call_opt_in:number;created_at:number};
export type MatchNeed={id:string;user_id:string;title:string;description:string;category:string;area:string;status:string;call_opt_in:number;created_at:number};

/** Phone introductions share the in-app item/type checks, with the additional
 * conservative requirement of the same neighborhood and explicit opt-in. */
export function scoreMatch(item:MatchItem,need:MatchNeed):{score:number;reason:string}|null {
 if(!item.call_opt_in||!need.call_opt_in||item.category!==need.category||!normalize(item.area||"")||normalize(item.area)!==normalize(need.area||""))return null;
 const match=relevance(item,{...need,radius:0});
 return match?{score:match.score,reason:match.reason}:null;
}

export function rankedMatches(items:MatchItem[],needs:MatchNeed[]){
 return items.flatMap(item=>needs.flatMap(need=>{const match=scoreMatch(item,need);return match?[{item,need,...match}]:[]})).sort((a,b)=>b.score-a.score||a.need.created_at-b.need.created_at||a.item.created_at-b.item.created_at);
}
