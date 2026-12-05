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
 attributes: text("attributes").notNull().default("{}"),
 callOptIn: integer("call_opt_in").notNull().default(0),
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
 area:text("area").notNull().default(""),
 description:text("description").notNull().default(""),
 attributes:text("attributes").notNull().default("{}"),
 callOptIn:integer("call_opt_in").notNull().default(0),
 sourceListingId:text("source_listing_id"),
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

export const phoneProfiles = sqliteTable("phone_profiles", {
 userId:text("user_id").primaryKey(),
 firstName:text("first_name").notNull(),
 phoneCipher:text("phone_cipher"),
 verifiedAt:integer("verified_at"),
 lastCalledAt:integer("last_called_at"),
 pendingCipher:text("pending_cipher"),
 verificationStartedAt:integer("verification_started_at"),
 verificationCount:integer("verification_count").notNull().default(0),
 verificationDay:integer("verification_day").notNull().default(0),
 codeAttempts:integer("code_attempts").notNull().default(0),
 recipientConsent:integer("recipient_consent").notNull().default(0),
 giverConsent:integer("giver_consent").notNull().default(0),
 paused:integer("paused").notNull().default(1),
 consentAt:integer("consent_at"),
 updatedAt:integer("updated_at").notNull()
});

export const callJobs = sqliteTable("call_jobs", {
 id:text("id").primaryKey(),
 listingId:text("listing_id").notNull().references(()=>listings.id),
 needId:text("need_id").notNull().references(()=>needs.id),
 giverId:text("giver_id").notNull(),
 recipientId:text("recipient_id").notNull(),
 score:integer("score").notNull(),
 matchReason:text("match_reason").notNull(),
 status:text("status").notNull().default("queued"),
 providerCallId:text("provider_call_id"),
 controlCipher:text("control_cipher"),
 attempts:integer("attempts").notNull().default(0),
 holdUntil:integer("hold_until"),
 decision:text("decision"),
 outcome:text("outcome"),
 transferStartedAt:integer("transfer_started_at"),
 endedAt:integer("ended_at"),
 createdAt:integer("created_at").notNull(),
 updatedAt:integer("updated_at").notNull()
},t=>[
 uniqueIndex("call_jobs_pair").on(t.listingId,t.needId),
 uniqueIndex("call_jobs_provider").on(t.providerCallId),
 index("call_jobs_dispatch").on(t.status,t.score,t.createdAt),
 index("call_jobs_recipient").on(t.recipientId,t.createdAt)
]);

export const needMatches=sqliteTable('need_matches',{id:text('id').primaryKey(),listingId:text('listing_id').notNull().references(()=>listings.id),needId:text('need_id').notNull().references(()=>needs.id),recipientId:text('recipient_id').notNull(),score:integer('score').notNull(),reason:text('reason').notNull(),readAt:integer('read_at'),dismissedAt:integer('dismissed_at'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull()},t=>[uniqueIndex('need_matches_pair').on(t.listingId,t.needId),index('need_matches_recipient').on(t.recipientId,t.createdAt)]);
export const userBlocks=sqliteTable('user_blocks',{id:text('id').primaryKey(),blockerId:text('blocker_id').notNull(),blockedId:text('blocked_id').notNull(),label:text('label').notNull(),createdAt:integer('created_at').notNull()},t=>[uniqueIndex('user_blocks_pair').on(t.blockerId,t.blockedId),index('user_blocks_reverse').on(t.blockedId,t.blockerId)]);
export const reports=sqliteTable('reports',{id:text('id').primaryKey(),reporterId:text('reporter_id').notNull(),targetType:text('target_type').notNull(),targetId:text('target_id').notNull(),reason:text('reason').notNull(),details:text('details').notNull(),createdAt:integer('created_at').notNull()},t=>[uniqueIndex('reports_duplicate').on(t.reporterId,t.targetType,t.targetId,t.reason)]);
export const aiUsage=sqliteTable('ai_usage',{id:text('id').primaryKey(),userId:text('user_id').notNull(),day:integer('day').notNull(),count:integer('count').notNull()});
export const profiles=sqliteTable('profiles',{userId:text('user_id').primaryKey(),area:text('area').notNull(),radiusMiles:integer('radius_miles').notNull().default(0),updatedAt:integer('updated_at').notNull()});
