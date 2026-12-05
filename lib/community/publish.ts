import type { Db } from "../platform/db.ts";
import { createMatches } from "./service.ts";

/** Validated, uploaded post data. HTTP validation and photo storage stay in the route. */
export interface PublishedPost {
  ownerId: string; name: string; title: string; description: string; category: string;
  kind: "offer" | "request"; condition: string; area: string; pickup: string;
  photos: string[]; callOptIn: boolean; attributes: Record<string, unknown>;
}

/** Keep the public request and the matchable need in one transaction, including its explicit opt-in. */
export async function publishListing(db: Db, post: PublishedPost) {
  const id = crypto.randomUUID(), now = Date.now();
  const needId = post.kind === "request" ? crypto.randomUUID() : null;
  const writes = [db.prepare("INSERT INTO listings(id,owner_id,name,title,description,category,kind,condition,area,pickup,photos,status,call_opt_in,created_at,updated_at,attributes) VALUES(?,?,?,?,?,?,?,?,?,?,?,'available',?,?,?,?)")
    .bind(id, post.ownerId, post.name, post.title, post.description, post.category, post.kind, post.condition, post.area, post.pickup, JSON.stringify(post.photos), Number(post.callOptIn), now, now, JSON.stringify(post.attributes))];
  if (needId) writes.push(db.prepare("INSERT INTO needs(id,user_id,title,category,area,description,call_opt_in,source_listing_id,status,created_at,updated_at,attributes) VALUES(?,?,?,?,?,?,?,?,'open',?,?,?)")
    .bind(needId, post.ownerId, post.title, post.category, post.area, post.description, Number(post.callOptIn), id, now, now, JSON.stringify(post.attributes)));
  await db.batch(writes);
  try { await createMatches(db, needId ? { needId } : { listingId: id }); }
  catch { console.error("Ayllo matching could not complete after publishing"); }
  return { id, now, needId };
}
