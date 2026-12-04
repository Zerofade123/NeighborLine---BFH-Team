import { sqliteTable, text, integer, index, uniqueIndex, check } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
export const listings = sqliteTable("listings", {
 id: text("id").primaryKey(),
 ownerId: text("owner_id").notNull(),
 name: text("name").notNull(),
 title: text("title").notNull(),
 description: text("description").notNull(),
 category: text("category").notNull(),
 kind: text("kind").notNull(),
 condition: text("condition").notNull(),
 area: text("area").notNull(),
 pickup: text("pickup").notNull(),
 photos: text("photos").notNull().default("[]"),
 status: text("status").notNull().default("available"),
 recipientId: text("recipient_id"),
 recipientNeedId: text("recipient_need_id"),
 handoffNotes: text("handoff_notes"),
 createdAt: integer("created_at").notNull(),
 updatedAt: integer("updated_at").notNull()
}, t => [
 index("listings_public_status").on(t.status,t.createdAt),
 index("listings_owner").on(t.ownerId),
 check("listing_status_valid",sql`${t.status} in ('available','reserved','given')`),
 check("listing_kind_valid",sql`${t.kind} in ('offer','request','time')`)
]);
export const needs = sqliteTable("needs", {
 id:text("id").primaryKey(),
 userId:text("user_id").notNull(),
 title:text("title").notNull(),
 category:text("category").notNull(),
 status:text("status").notNull().default("open"),
 reservedListingId:text("reserved_listing_id"),
 createdAt:integer("created_at").notNull(),
 updatedAt:integer("updated_at").notNull()
},t=>[index("needs_user").on(t.userId),check("need_status_valid",sql`${t.status} in ('open','reserved','fulfilled','cancelled')`)]);
export const requests = sqliteTable("requests", {
 id:text("id").primaryKey(),
 listingId:text("listing_id").notNull().references(()=>listings.id),
 requesterId:text("requester_id").notNull(),
 needId:text("need_id").references(()=>needs.id),
 expiresAt:integer("expires_at").notNull().default(0),
 withdrawn:integer("withdrawn").notNull().default(0),
 name:text("name").notNull(),
 message:text("message").notNull(),
 createdAt:integer("created_at").notNull()
},t=>[uniqueIndex("one_request_per_person").on(t.listingId,t.requesterId)]);
export const pledges = sqliteTable("pledges", {
 id:text("id").primaryKey(),
 userId:text("user_id").notNull(),
 target:text("target").notNull(),
 amountCents:integer("amount_cents").notNull(),
 createdAt:integer("created_at").notNull()
});
